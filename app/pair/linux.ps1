param([string]$Store,[ValidateSet('alienware','legion','duo')][string]$Device='alienware',[switch]$Extended,[switch]$SelfTest)
$ErrorActionPreference='Stop'
$local='10.0.0.184'
$peer=if($Device -eq 'legion'){'10.0.0.168'}else{'10.0.0.157'}
$port=47832
if($SelfTest){$local=$peer='127.0.0.1'; $port=0}
$cert=[Security.Cryptography.X509Certificates.X509Certificate2]::new((Join-Path $Store 'server.pfx'),'', [Security.Cryptography.X509Certificates.X509KeyStorageFlags]::UserKeySet)
if($Device -eq 'duo'){
 $secondPeer=if($SelfTest){'127.0.0.2'}else{'10.0.0.168'}
 $second=[Security.Cryptography.X509Certificates.X509Certificate2]::new((Join-Path (Split-Path $Store -Parent) 'legion/server.pfx'),'', [Security.Cryptography.X509Certificates.X509KeyStorageFlags]::UserKeySet)
}
$seconds=if($Extended){21600}else{540}
$listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Parse($local),$port)
$listener.ExclusiveAddressUse=$true
$listener.Start(3)
try {
 if(!$SelfTest){
  $helper=Join-Path $PSScriptRoot 'permission.ps1'
  $arguments=@('-NoProfile','-NonInteractive','-File',('"'+$helper+'"'),'-ReceiverPid',$PID,'-Device',$Device)
  if($Extended){$arguments+="-Extended"}
  try {
   $guard=Start-Process -FilePath "$PSHOME\powershell.exe" -WindowStyle Hidden -Verb RunAs -ArgumentList $arguments -PassThru
  }catch{[Console]::Out.WriteLine('FAILED Windows administrator approval was not completed.');exit 1}
 }
 [Console]::WriteLine('READY '+$listener.LocalEndpoint.Port)
 $timer=[Diagnostics.Stopwatch]::StartNew()
 while($timer.Elapsed.TotalSeconds -lt $seconds){
  if(!$SelfTest -and $guard.HasExited){
   $reason=switch($guard.ExitCode){
    21 {'Windows could not verify the receiver process.'}
    22 {'Z760 needs its paired address on a private network.'}
    23 {'Windows could not open the temporary private firewall rule.'}
    default {'Windows transfer permission ended ('+$guard.ExitCode+').'}
   }
   [Console]::Out.WriteLine('FAILED '+$reason)
   exit 1
  }
  if(!$listener.Pending()){Start-Sleep -Milliseconds 100;continue}
  $client=$listener.AcceptTcpClient()
  $tls=$null
  try{
   $address=$client.Client.RemoteEndPoint.Address.ToString()
   $identity=$cert
   $prefix='REQUEST'
   if($Device -eq 'duo' -and $address -eq $secondPeer){
    $identity=$second
    $prefix='LEGION'
   }elseif($address -ne $peer){continue}
   $client.ReceiveTimeout=3000
   $client.SendTimeout=3000
   $tls=[Net.Security.SslStream]::new($client.GetStream(),$false)
   $tls.AuthenticateAsServer($identity,$false,[Security.Authentication.SslProtocols]::Tls12,$false)
   $deadline=$timer.Elapsed.TotalSeconds+4
   $text=''
   while($text.Length -lt 4096 -and $timer.Elapsed.TotalSeconds -lt $deadline){
    $b=$tls.ReadByte()
    if($b -lt 0){break}
    $text+=[char]$b
    if($text.EndsWith(([Environment]::NewLine*2))){break}
   }
   $lines=$text -split [Environment]::NewLine
   if(!$text.EndsWith(([Environment]::NewLine*2)) -or $lines[0] -cnotmatch '^(GET|POST) (/[a-z0-9/]{1,120}) HTTP/1[.][01]$'){continue}
   $method=$Matches[1]
   $route=$Matches[2]
   $key='-'
   foreach($h in $lines){if($h -match '^Authorization: Bearer ([0-9a-f]{64})$'){$key=$Matches[1]}}
   $payload='-'
   if($method -eq 'POST'){
    if($route -cnotmatch '^/result/[a-f0-9]{32}$' -or ($lines -match '^Transfer-Encoding:')){continue}
    $lengths=@($lines -match '^Content-Length:')
    if($lengths.Count -ne 1 -or $lengths[0] -notmatch '^Content-Length: ([0-9]{1,4})$'){continue}
    $size=[int]$Matches[1]
    if($size -lt 1 -or $size -gt 4096){continue}
    $buf=New-Object byte[] $size
    $count=0
    while($count -lt $size -and $timer.Elapsed.TotalSeconds -lt $deadline){
     $n=$tls.Read($buf,$count,$size-$count)
     if($n -lt 1){break}
     $count+=$n
    }
    if($count -ne $size){continue}
    $payload=[Convert]::ToBase64String($buf)
   }
   [Console]::WriteLine("$prefix $route $key $payload")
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
}finally{$listener.Stop();$cert.Dispose();if($second){$second.Dispose()}}
