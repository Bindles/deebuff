param([ValidatePattern('^[a-f0-9]{24}$')][string]$Ticket,[ValidatePattern('^[a-f0-9]{16}$')][string]$Digest,[switch]$SelfTest)
$ErrorActionPreference='Stop'
$local='10.0.0.184'
$peer='10.0.0.168'
$port=47832
if($SelfTest){$local=$peer='127.0.0.1'; $port=0}
$listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Parse($local),$port)
$listener.ExclusiveAddressUse=$true
$listener.Start(3)
try {
 if(!$SelfTest){
  $helper=Join-Path $PSScriptRoot 'permission.ps1'
  $arguments=@('-NoProfile','-NonInteractive','-File',('"'+$helper+'"'),'-ReceiverPid',$PID)
  $guard=Start-Process -FilePath "$PSHOME\powershell.exe" -WindowStyle Hidden -Verb RunAs -ArgumentList $arguments -PassThru
 }
 Write-Output ('READY '+$listener.LocalEndpoint.Port)
 $timer=[Diagnostics.Stopwatch]::StartNew()
 while($timer.Elapsed.TotalSeconds -lt 540){
  if(!$SelfTest -and $guard.HasExited){throw 'Private firewall permission unavailable'}
  if(!$listener.Pending()){Start-Sleep -Milliseconds 150;continue}
  $client=$listener.AcceptTcpClient()
  try {
   if($client.Client.RemoteEndPoint.Address.ToString() -ne $peer){continue}
   $stream=$client.GetStream()
   $stream.ReadTimeout=1500
   $stream.WriteTimeout=1500
   $line=''
   $deadline=$timer.Elapsed.TotalSeconds+3
   while($line.Length -lt 180 -and $timer.Elapsed.TotalSeconds -lt $deadline){
    $byte=$stream.ReadByte()
    if($byte -lt 32 -or $byte -gt 126){break}
    $line+=[char]$byte
   }
   $ok=$line -cmatch "^GET /$Ticket/$Digest/([1-9][0-9]{0,2})/([01])/([01]) HTTP/1[.][01]$"
   $body='Invalid receipt'
   $status='400 Bad Request'
   if($ok){
    $receipt=$Matches[1]+' '+$Matches[2]+' '+$Matches[3]
    $status='200 OK'
    $body='Deebuff test complete'
   }
   $response=@("HTTP/1.1 $status",'Connection: close','Cache-Control: no-store','Content-Type: text/plain',('Content-Length: '+$body.Length),'',$body) -join [Environment]::NewLine
   $bytes=[Text.Encoding]::ASCII.GetBytes($response)
   $stream.Write($bytes,0,$bytes.Length)
   if($ok){Write-Output ('RECEIPT '+$receipt);break}
  }catch [IO.IOException]{continue}
  finally{$client.Dispose()}
 }
}finally{$listener.Stop()}
