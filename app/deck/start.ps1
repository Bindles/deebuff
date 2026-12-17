param([switch]$Cli)
$ErrorActionPreference='Stop'
$exe=Join-Path $PSScriptRoot 'target\release\deebuff-deck.exe'
$manifest=Join-Path $PSScriptRoot 'Cargo.toml'
if(!(Test-Path $exe) -or (Get-ChildItem "$PSScriptRoot\src\*.rs",$manifest|Where-Object {$_.LastWriteTime -gt (Get-Item $exe).LastWriteTime})){
 cargo build --release --locked --manifest-path $manifest
 if($LASTEXITCODE){throw 'Could not build Deebuff'}
}
$profiles=@()
if($Cli){
 $base=Join-Path $env:LOCALAPPDATA 'Deebuff\cli'
 [void][IO.Directory]::CreateDirectory($base)
 $target=if($env:DEEBUFF_PROJECT_ROOT){$env:DEEBUFF_PROJECT_ROOT}else{'C:\project\freebuff\local'}
 [IO.File]::WriteAllText((Join-Path $base 'selected.txt'),$target)
 if(!(Test-Path "$HOME\.config\manicode\freebuff.exe")){
  $env:FREEBUFF_CONFIG_DIR="$env:LOCALAPPDATA\Deebuff\cli\profiles\A"
  node "$env:LOCALAPPDATA\Deebuff\cli\node_modules\freebuff\index.js" --version
  if($LASTEXITCODE){throw 'Install Freebuff CLI first'}
 }
 $profiles=@('--cli')
}else{
 $profiles=@(Get-CimInstance Win32_Process -Filter "Name='Freebuff.exe'" | Where-Object {$_.ExecutablePath -eq "$env:LOCALAPPDATA\Programs\@codebufffreebuff-desktop\Freebuff.exe" -and $_.CommandLine -and $_.CommandLine -notmatch '--type='} | Sort-Object CreationDate | ForEach-Object {
  $slot=if($_.CommandLine -match 'RemoteTrial\\([BCD])\\userdata'){$Matches[1]}elseif($_.CommandLine -notmatch '--user-data-dir'){'A'}else{$null}
  $handle=(Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).MainWindowHandle
  if($slot -and $handle){"$slot=$($_.ProcessId)=$handle"}
 })
}
if(!$profiles){$profiles=@('empty')}
Start-Process -FilePath $exe -ArgumentList $profiles -WorkingDirectory (Resolve-Path "$PSScriptRoot\..\..").Path
