$ErrorActionPreference='Stop'
function Assert-ProjectRoot([string]$Root) {
    if(!$Root){throw 'Choose a local project folder.'}
    $Root=[IO.Path]::GetFullPath($Root)
    if($Root.Length -gt 3){$Root=$Root.TrimEnd('\','/')}
    $cursor=[IO.DirectoryInfo]::new($Root)
    while ($cursor) {
        if ($cursor.Exists -and ($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Select a local folder without links.'
        }
        $cursor=$cursor.Parent
    }
    $Root
}
function Get-ProjectPath([string]$Root,[string]$Name,[switch]$Create) {
    $Root=Assert-ProjectRoot $Root
    if (!$Name -or $Name -in '.','..' -or $Name.IndexOfAny([IO.Path]::GetInvalidFileNameChars()) -ge 0 -or $Name.EndsWith('.') -or $Name.EndsWith(' ')) {
        throw 'Choose an immediate project folder.'
    }
    $path=Join-Path $Root $Name
    if ($Create) {
        if ($Name -notmatch '^[a-z0-9][a-z0-9 _.-]{0,63}\z' -or $Name -match '^(con|prn|aux|nul|com[0-9]|lpt[0-9]) *(\\.|$)') {
            throw 'Use 1-64 letters, numbers, spaces, dots, hyphens or underscores. Avoid reserved names.'
        }
        if (Test-Path -LiteralPath $path) {throw 'Already exists. Select it and click Open.'}
        New-Item -ItemType Directory -Path $path | Out-Null
    }
    $item=Get-Item -LiteralPath $path -Force
    if (!$item.PSIsContainer -or $item.Parent.FullName -ne $Root -or $item.Name -ne $Name -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Only local project directories are supported.'
    }
    $item.FullName
}
function Get-ProjectNames($Root,[string[]]$Recent) {
    $Root=Assert-ProjectRoot $Root
    $names=@(Get-ChildItem -LiteralPath $Root -Directory | Where-Object {
        !($_.Attributes -band [IO.FileAttributes]::ReparsePoint)
    } | Sort-Object LastWriteTime -Descending | Select-Object -ExpandProperty Name)
    $ordered=@()
    foreach($name in @($Recent)){
        if(!$name){continue}
        $name=$name.Trim()
        $match=$names | Where-Object {$_ -eq $name} | Select-Object -First 1
        if($match -and $match -notin $ordered){$ordered+=$match}
    }
    $ordered
    $names | Where-Object {$_ -notin $ordered}
}
function New-DeckLaunch($Path) {
    $info=[Diagnostics.ProcessStartInfo]::new()
    $info.WorkingDirectory=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
    $info.FileName=Join-Path $env:SystemRoot 'System32\cmd.exe'
    $info.Arguments='/d /c ""Deebuff CLI.cmd""'
    $info.UseShellExecute=$false
    $info.CreateNoWindow=$true
    $info.EnvironmentVariables['DEEBUFF_PROJECT_ROOT']=$Path
    $info
}
if ($MyInvocation.InvocationName -eq '.') {return}
Add-Type -AssemblyName System.Windows.Forms
[Windows.Forms.Application]::EnableVisualStyles()
$root='C:\project\freebuff\local'
$root=Assert-ProjectRoot $root
[IO.Directory]::CreateDirectory($root) | Out-Null
$historyFile=Join-Path $env:LOCALAPPDATA 'Deebuff\recent-projects.txt'
$recent=@(if(Test-Path -LiteralPath $historyFile){Get-Content -LiteralPath $historyFile -Encoding UTF8 -TotalCount 10})
$names=@(Get-ProjectNames $root $recent)
$form=[Windows.Forms.Form]::new()
$form.Text='Deebuff  /  Projects'
$form.ClientSize=[Drawing.Size]::new(520,475)
$form.StartPosition='CenterScreen'
$form.FormBorderStyle='FixedDialog'
$form.MaximizeBox=$false
$form.Font=[Drawing.Font]::new('Segoe UI',11)
$form.BackColor='#12141E'
function Add-PickerItem($Type,$Title,$X,$Y,$Width,$Height) {
    $control=New-Object "Windows.Forms.$Type"
    $control.SetBounds($X,$Y,$Width,$Height)
    $control.Text=$Title
    $control.ForeColor='#EFF1FA'
    $control.BackColor='#222637'
    $form.Controls.Add($control)
    $control
}
$header=Add-PickerItem Label 'Find a project or type a new name' 22 20 475 30
$header.BackColor=$form.BackColor
$inputBox=Add-PickerItem TextBox '' 22 56 475 30
$list=Add-PickerItem ListBox '' 22 100 475 240
$status=Add-PickerItem Label "Recent first   /   $root" 22 345 475 54
$status.BackColor=$form.BackColor
$status.ForeColor='#B6C1E0'
$create=Add-PickerItem Button 'Create and open' 22 407 220 45
$open=Add-PickerItem Button 'Open in CLI Deck' 255 407 242 45
$create.FlatStyle=$open.FlatStyle='Flat'
$open.BackColor='#91F0CF'
$open.ForeColor='#101A20'
$filter={
    $list.BeginUpdate()
    $list.Items.Clear()
    foreach($name in $names){
        if($name.IndexOf($inputBox.Text,[StringComparison]::OrdinalIgnoreCase) -ge 0){[void]$list.Items.Add($name)}
    }
    $open.Enabled=$list.Items.Count -gt 0
    if($open.Enabled){$list.SelectedIndex=0}
    $create.Enabled=$inputBox.Text.Length -gt 0
    $list.EndUpdate()
}
function Open-Choice($Name,$Make) {
    try {
        $path=Get-ProjectPath $root $Name -Create:$Make
        $launch=New-DeckLaunch $path
        if(!(Test-Path -LiteralPath (Join-Path $launch.WorkingDirectory 'Deebuff CLI.cmd'))){throw 'Missing CLI Deck launcher.'}
        [void][Diagnostics.Process]::Start($launch)
        try {
            [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($historyFile)) | Out-Null
            @($Name)+$recent | Select-Object -Unique -First 10 | Set-Content -LiteralPath $historyFile -Encoding UTF8
        }catch{}
        $form.Close()
    }catch{$status.Text=$_.Exception.Message}
}
$inputBox.add_TextChanged($filter)
$open.add_Click({Open-Choice $list.SelectedItem $false})
$list.add_DoubleClick({if($list.SelectedItem){$open.PerformClick()}})
$create.add_Click({Open-Choice $inputBox.Text $true})
$form.AcceptButton=$open
& $filter
[void]$form.ShowDialog()
$form.Dispose()
