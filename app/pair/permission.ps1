param([ValidateSet('legion','alienware')][string]$Device='legion',[int]$ReceiverPid)
$ErrorActionPreference='Stop'
$program="$PSHOME\powershell.exe"
$proc=Get-Process -Id $ReceiverPid
if($proc.Path -ne $program){throw 'Unexpected listener'}
$nic=Get-NetIPAddress -IPAddress 10.0.0.184 -AddressFamily IPv4
if((Get-NetConnectionProfile -InterfaceIndex $nic.InterfaceIndex).NetworkCategory -ne 'Private'){throw 'Private network required'}
$peer=if($Device -eq 'alienware'){'10.0.0.157'}else{'10.0.0.168'}
$name='Deebuff-'+$Device+'-Receipt'
New-NetFirewallRule -Name $name -DisplayName 'Deebuff device one-time test' -Direction Inbound -Profile Private -Action Allow -Protocol TCP -LocalAddress 10.0.0.184 -RemoteAddress $peer -LocalPort 47832 -Program $program -PolicyStore ActiveStore
try { $null=$proc.WaitForExit(600000) }
finally { Remove-NetFirewallRule -Name $name -PolicyStore ActiveStore }
