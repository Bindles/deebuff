param([string]$Store,[switch]$SelfTest)
$ErrorActionPreference='Stop'
$local='10.0.0.184'
$peer='10.0.0.157'
$port=47832
if($SelfTest){$local=$peer='127.0.0.1'; $port=0}
$cert=[Security.Cryptography.X509Certificates.X509Certificate2]::new((Join-Path $Store 'server.pfx'),'', [Security.Cryptography.X509Certificates.X509KeyStorageFlags]::UserKeySet)
$listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Parse($local),$port)
$listener.ExclusiveAddressUse=$true
$listener.Start(3)
try {
 if(!$SelfTest){
  $helper=Join-Path $PSScriptRoot 'permission.ps1'
  $arguments=@('-NoProfile','-NonInteractive','-File',('"'+$helper+'"'),'-ReceiverPid',$PID,'-Device','alienware')
  $guard=Start-Process -FilePath "$PSHOME\powershell.exe" -WindowStyle Hidden -Verb RunAs -ArgumentList $arguments -PassThru
 }
 [Console]::WriteLine('READY '+$listener.LocalEndpoint.Port)
 $timer=[Diagnostics.Stopwatch]::StartNew()
 while($timer.Elapsed.TotalSeconds -lt 540){
  if(!$SelfTest -and $guard.HasExited){throw 'Private firewall permission unavailable'}
  if(!$listener.Pending()){Start-Sleep -Milliseconds 100;continue}
  $client=$listener.AcceptTcpClient()
  $tls=$null
  try{
   if($client.Client.RemoteEndPoint.Address.ToString() -ne $peer){continue}
   $client.ReceiveTimeout=3000
   $client.SendTimeout=3000
   $tls=[Net.Security.SslStream]::new($client.GetStream(),$false)
   $tls.AuthenticateAsServer($cert,$false,[Security.Authentication.SslProtocols]::Tls12,$false)
   $deadline=$timer.Elapsed.TotalSeconds+4
   $text=''
   while($text.Length -lt 4096 -and $timer.Elapsed.TotalSeconds -lt $deadline){
    $b=$tls.ReadByte()
    if($b -lt 0){break}
    $text+=[char]$b
    if($text.EndsWith(([Environment]::NewLine*2))){break}
   }
   $lines=$text -split [Environment]::NewLine
   if($lines[0] -cnotmatch '^GET (/[a-z0-9/]{1,120}) HTTP/1[.][01]$'){continue}
   $route=$Matches[1]
   $key='-'
   foreach($h in $lines){if($h -match '^Authorization: Bearer ([0-9a-f]{64})$'){$key=$Matches[1]}}
   [Console]::WriteLine("REQUEST $route $key")
   $reply=[Console]::ReadLine()
   if(!$reply){break}
   $status=if($reply.StartsWith('200 ')){'200 OK'}else{'403 Forbidden'}
   $body=[Convert]::FromBase64String($reply.Substring(4))
   $response=@("HTTP/1.1 $status",'Connection: close','Cache-Control: no-store','Content-Type: text/plain; charset=utf-8',('Content-Length: '+$body.Length),'',$null) -join [Environment]::NewLine
   $header=[Text.Encoding]::ASCII.GetBytes($response)
   $tls.Write($header,0,$header.Length)
   $tls.Write($body,0,$body.Length)
   $tls.Flush()
  }catch [IO.IOException]{continue}
  catch [Security.Authentication.AuthenticationException]{continue}
  finally{if($tls){$tls.Dispose()};$client.Dispose()}
 }
}finally{$listener.Stop();$cert.Dispose()}
