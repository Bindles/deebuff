. "$PSScriptRoot\Projects.ps1"

function Assert-Fails([string]$Label,[scriptblock]$Action,[string]$Message) {
    try { & $Action; throw "Expected failure: $Label" }
    catch {
        if ($_.Exception.Message -notlike $Message) { throw "$Label threw the wrong message: $($_.Exception.Message)" }
    }
}

$temp = Join-Path ([IO.Path]::GetTempPath()) ('deebuff-picker-' + [Guid]::NewGuid().ToString('N'))
$root = Join-Path $temp 'local'
$target = Join-Path $temp 'outside'
try {
    [void][IO.Directory]::CreateDirectory($root)
    [void][IO.Directory]::CreateDirectory($target)
    foreach ($name in 'Alpha','beta','Gamma') { [void][IO.Directory]::CreateDirectory((Join-Path $root $name)) }
    [IO.Directory]::SetLastWriteTime((Join-Path $root 'Alpha'), [datetime]'2026-01-01')
    [IO.Directory]::SetLastWriteTime((Join-Path $root 'beta'), [datetime]'2026-01-03')
    [IO.Directory]::SetLastWriteTime((Join-Path $root 'Gamma'), [datetime]'2026-01-02')
    [IO.File]::WriteAllText((Join-Path $root 'notes.txt'), 'not a folder')
    [IO.File]::WriteAllText((Join-Path $target 'inside.txt'), 'outside')

    # Names: recent first, mapped to real names, unique, then newest first.
    $names = @(Get-ProjectNames $root @('BETA','Alpha','Beta','Missing','','  Gamma  '))
    if (($names -join ',') -ne 'beta,Alpha,Gamma') { throw "recent order: $($names -join ',')" }
    $names = @(Get-ProjectNames $root @())
    if (($names -join ',') -ne 'beta,Gamma,Alpha') { throw "newest order: $($names -join ',')" }
    $names = @(Get-ProjectNames ($root + '\') @())
    if (($names -join ',') -ne 'beta,Gamma,Alpha') { throw "trailing slash order: $($names -join ',')" }

    # Links are skipped in the list, rejected by path lookup, and rejected as a root.
    New-Item -ItemType Junction -Path (Join-Path $root 'linked') -Target $target | Out-Null
    $names = @(Get-ProjectNames $root @())
    if ($names -contains 'linked') { throw 'link listed' }
    Assert-Fails 'junction entry' { Get-ProjectPath $root 'linked' } '*Only local project directories*'
    $linkedRoot = Join-Path $temp 'linked-root'
    New-Item -ItemType Junction -Path $linkedRoot -Target $root | Out-Null
    Assert-Fails 'junction root list' { Get-ProjectNames $linkedRoot @() } '*without links*'
    Assert-Fails 'junction root path' { Get-ProjectPath $linkedRoot 'Alpha' } '*without links*'

    # Containment and names.
    $alpha = Get-ProjectPath $root 'Alpha'
    if ($alpha -ne (Join-Path $root 'Alpha')) { throw "wrong path: $alpha" }
    if ([IO.Path]::GetDirectoryName($alpha) -ne $root) { throw 'outside root' }
    foreach ($bad in '','.', '..','a/b','a\b','bad:name','End.','End ','CON','nul.txt','lpt1','COM9') {
        Assert-Fails "name [$bad]" { Get-ProjectPath $root $bad -Create } '*'
    }
    Assert-Fails 'not a folder' { Get-ProjectPath $root 'notes.txt' } '*Only local project directories*'
    Assert-Fails 'deeper path' { Get-ProjectPath $root 'sub\Alpha' } '*'
    Assert-Fails 'missing folder' { Get-ProjectPath $root 'missing' } '*'

    # Create and collision.
    $created = Get-ProjectPath $root 'New Project_1.2' -Create
    if ($created -ne (Join-Path $root 'New Project_1.2') -or !(Test-Path -LiteralPath $created -PathType Container)) { throw 'create failed' }
    Assert-Fails 'same name' { Get-ProjectPath $root 'New Project_1.2' -Create } '*Already exists*'
    Assert-Fails 'case collision' { Get-ProjectPath $root 'new project_1.2' -Create } '*Already exists*'
    Assert-Fails 'existing folder create' { Get-ProjectPath $root 'Alpha' -Create } '*Already exists*'
    $long = 'a' * 65
    Assert-Fails 'too long' { Get-ProjectPath $root $long -Create } '*Use 1-64*'
    $okay = 'b' * 64
    if ((Get-ProjectPath $root $okay -Create) -ne (Join-Path $root $okay)) { throw '64 name failed' }

    # Launch keeps the environment change in the child only.
    $before = $env:DEEBUFF_PROJECT_ROOT
    $launch = New-DeckLaunch $alpha
    if ($launch.WorkingDirectory -ne [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))) { throw 'wrong working directory' }
    if (!(Test-Path -LiteralPath (Join-Path $launch.WorkingDirectory 'Deebuff CLI.cmd'))) { throw 'missing launcher' }
    if ($launch.FileName -ne (Join-Path $env:SystemRoot 'System32\cmd.exe')) { throw 'wrong command shell' }
    if ($launch.Arguments -ne '/d /c ""Deebuff CLI.cmd""') { throw "wrong arguments: $($launch.Arguments)" }
    if ($launch.EnvironmentVariables['DEEBUFF_PROJECT_ROOT'] -ne $alpha) { throw 'child root not set' }
    if ($env:DEEBUFF_PROJECT_ROOT -ne $before) { throw 'parent environment changed' }

    'PASS fictional picker names, links, containment, creation, collisions and child environment'
} finally {
    foreach ($link in (Join-Path $root 'linked'), (Join-Path $temp 'linked-root')) {
        if (Test-Path -LiteralPath $link) { & cmd.exe /d /c rmdir "`"$link`"" | Out-Null }
    }
    if (Test-Path -LiteralPath $temp) { [IO.Directory]::Delete($temp, $true) }
}
