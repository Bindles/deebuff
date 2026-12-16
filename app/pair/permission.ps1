param([ValidateSet('legion','alienware','duo')][string]$Device='legion',[int]$ReceiverPid,[switch]$Extended)
$ErrorActionPreference='Stop'
$program="$PSHOME\powershell.exe"
$proc=Get-Process -Id $ReceiverPid
if($proc.Path -ne $program){throw 'Unexpected listener'}
$nic=Get-NetIPAddress -IPAddress 10.0.0.184 -AddressFamily IPv4
if((Get-NetConnectionProfile -InterfaceIndex $nic.InterfaceIndex).NetworkCategory -ne 'Private'){throw 'Private network required'}
$peer=if($Device -eq 'duo'){@('10.0.0.157','10.0.0.168')}elseif($Device -eq 'alienware'){'10.0.0.157'}else{'10.0.0.168'}
$name='Deebuff-'+$Device+'-Receipt'
New-NetFirewallRule -Name $name -DisplayName 'Deebuff temporary device transfer' -Direction Inbound -Profile Private -Action Allow -Protocol TCP -LocalAddress 10.0.0.184 -RemoteAddress $peer -LocalPort 47832 -Program $program -PolicyStore ActiveStore
$limit=if($Extended){21600000}else{600000}
try { $null=$proc.WaitForExit($limit) }
finally { Remove-NetFirewallRule -Name $name -PolicyStore ActiveStore }
