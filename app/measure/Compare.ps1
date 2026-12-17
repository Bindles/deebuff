param([int[]]$CliRoots=@(),[switch]$Window)
$ErrorActionPreference='Stop'

function Measure-DeckSnapshot {
    param([object[]]$Rows,[int[]]$Roots=@())
    $index=@{}
    $owners=@{}
    $prefix=Join-Path $env:LOCALAPPDATA "Deebuff\cli\node_modules\"
    $counts=[ordered]@{Desktop=0;CLI=0;Deck=0}
    $bytes=@{Desktop=0L;CLI=0L;Deck=0L}
    foreach($row in $Rows){
        $id=[int]$row.ProcessId
        if($id -gt 0){$index[$id]=$row}
    }
    foreach($id in $index.Keys){
        if($index[$id].ExecutablePath -eq "$HOME\.config\manicode\freebuff.exe" -or ([string]$index[$id].ExecutablePath).StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase)){
            $owners[$id]="CLI"
            continue
        }
        switch($index[$id].Name){
            'Freebuff.exe' {$owners[$id]='Desktop'}
            'deebuff-deck.exe' {$owners[$id]='Deck'}
        }
    }
    foreach($id in $Roots){
        if(!$index.ContainsKey($id)){throw "PID $id is no longer running. Update CLI roots."}
        $owners[$id]='CLI'
    }
    foreach($id in $index.Keys){
        $seen=@{}
        $cursor=$id
        while($index.ContainsKey($cursor) -and !$seen.ContainsKey($cursor)){
            $seen[$cursor]=$true
            if($owners.ContainsKey($cursor)){
                $group=$owners[$cursor]
                if($null -eq $index[$id].PrivatePageCount){throw "Private memory unavailable for PID $id."}
                $counts[$group]++
                $bytes[$group]+=[long]$index[$id].PrivatePageCount
                break
            }
            $parent=[int]$index[$cursor].ParentProcessId
            if(!$index.ContainsKey($parent) -or $index[$parent].CreationDate -gt $index[$cursor].CreationDate){break}
            $cursor=$parent
        }
    }
    foreach($group in $counts.Keys){
        [pscustomobject]@{Group=$group; Processes=$counts[$group]; PrivateMiB=[math]::Round($bytes[$group]/1MB,2)}
    }
}

function Get-DeckSnapshot {
    param([int[]]$Roots)
    $rows=Get-CimInstance -Query 'SELECT ProcessId,ParentProcessId,CreationDate,Name,ExecutablePath,PrivatePageCount FROM Win32_Process'
    Measure-DeckSnapshot -Rows $rows -Roots $Roots
}

if($MyInvocation.InvocationName -eq '.'){return}
if(!$Window){Get-DeckSnapshot -Roots $CliRoots;return}
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.Application]::EnableVisualStyles()
$form=New-Object Windows.Forms.Form
$form.Text='Deebuff   /   Memory comparison'
$form.ClientSize=New-Object Drawing.Size(530,320)
$form.StartPosition='CenterScreen'
$form.FormBorderStyle='FixedDialog'
$form.MaximizeBox=$false
$form.BackColor=[Drawing.Color]::FromArgb(20,22,34)
$form.ForeColor=[Drawing.Color]::White
$form.Font=New-Object Drawing.Font('Segoe UI',11)
function Add-MeterControl($control,$x,$y,$width,$height,$caption){
    $control.SetBounds($x,$y,$width,$height)
    $control.Text=$caption
    $form.Controls.Add($control)
    return $control
}
$caption=Add-MeterControl (New-Object Windows.Forms.Label) 24 20 490 26 'CLI auto-detected   /   Additional process IDs (optional)'
$field=Add-MeterControl (New-Object Windows.Forms.TextBox) 24 52 348 32 ($CliRoots -join ' ')
$refresh=Add-MeterControl (New-Object Windows.Forms.Button) 380 49 126 34 'Measure'
$refresh.BackColor=[Drawing.Color]::Aquamarine
$refresh.ForeColor=[Drawing.Color]::Black
$form.AcceptButton=$refresh
$result=Add-MeterControl (New-Object Windows.Forms.Label) 24 106 482 136 ''
$result.Font=New-Object Drawing.Font('Consolas',12)
$note=Add-MeterControl (New-Object Windows.Forms.Label) 24 247 482 68 'Private committed memory, including child processes. Shared pages and GPU memory are excluded.'
$measure={
    try{
        $ids=@()
        foreach($part in ($field.Text -split '[,\s]+')){
            if(!$part){continue}
            if($part -notmatch '^[1-9][0-9]{0,8}$'){throw 'Enter positive process IDs only.'}
            $ids+=[int]$part
        }
        $lines=@('GROUP        PROCESSES     PRIVATE MiB','')
        foreach($item in (Get-DeckSnapshot -Roots $ids)){
            $value=if($item.Group -eq 'CLI' -and !$ids -and !$item.Processes){'not detected'}else{'{0:N2}' -f $item.PrivateMiB}
            $lines+=('{0,-12}{1,10}{2,16}' -f $item.Group,$item.Processes,$value)
        }
        $result.Text=($lines -join [Environment]::NewLine)
        $form.Text='Deebuff   /   Snapshot at '+(Get-Date -Format 'HH:mm:ss')
    }catch{$result.Text=$_.Exception.Message}
}
$refresh.Add_Click($measure)
$form.Add_Shown($measure)
[void]$form.ShowDialog()
$form.Dispose()
