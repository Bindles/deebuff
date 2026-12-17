$ErrorActionPreference='Stop'
$exe=Join-Path $PSScriptRoot 'target\release\deebuff-deck.exe'
$manifest=Join-Path $PSScriptRoot 'Cargo.toml'
if(!(Test-Path $exe) -or (Get-Item "$PSScriptRoot\src\main.rs").LastWriteTime -gt (Get-Item $exe).LastWriteTime){
 cargo build --release --locked --manifest-path $manifest
 if($LASTEXITCODE){throw 'Could not build Deebuff'}
}
$profiles=@(Get-CimInstance Win32_Process -Filter "Name='Freebuff.exe'" | Where-Object {$_.CommandLine -and $_.CommandLine -notmatch '--type='} | Sort-Object CreationDate | ForEach-Object {
 $slot=if($_.CommandLine -match 'RemoteTrial\\([BC])\\userdata'){$Matches[1]}elseif($_.CommandLine -notmatch '--user-data-dir'){'A'}else{'D'}
 $handle=(Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).MainWindowHandle
 if($handle){"$slot=$($_.ProcessId)=$handle"}
})
if(!$profiles){$profiles=@('empty')}
Start-Process -FilePath $exe -ArgumentList $profiles

