. "$PSScriptRoot\Compare.ps1"
function New-FictionalRow($id,$parent,$name,$at=1){
    [pscustomobject]@{ProcessId=$id;ParentProcessId=$parent;Name=$name;CreationDate=$at;PrivatePageCount=1MB}
}
$empty=Measure-DeckSnapshot -Rows @()
if($empty.Count -ne 3 -or ($empty.Processes -join '') -ne '000'){throw 'empty'}
$rows=@(
 New-FictionalRow 1 0 'deebuff-deck.exe'
 New-FictionalRow 2 1 'Freebuff.exe'
 New-FictionalRow 3 2 'Freebuff.exe'
 New-FictionalRow 4 3 'child.exe'
 New-FictionalRow 5 2 'cli.exe'
 New-FictionalRow 6 5 'worker.exe'
 New-FictionalRow 7 6 'child.exe'
 New-FictionalRow 8 1 'child.exe' 0
 New-FictionalRow 9 10 'cycle.exe'
 New-FictionalRow 10 9 'cycle.exe'
)
$r=Measure-DeckSnapshot -Rows $rows -Roots 5,5,6
if(($r.Processes -join '') -ne '331' -or ($r.PrivateMiB -join '') -ne '331'){throw 'overlap'}
try{Measure-DeckSnapshot -Rows $rows -Roots 88;throw 'missing'}catch{if($_.Exception.Message -notlike 'PID 88*'){throw}}
'PASS fictional empty, nested groups, duplicate roots, reused PID, cycle, missing PID'
$auto=@(
 New-FictionalRow 21 0 'freebuff.exe'
 New-FictionalRow 22 21 'aux.exe'
 New-FictionalRow 23 0 'Freebuff.exe'
)
$auto[0]|Add-Member NoteProperty ExecutablePath "$env:LOCALAPPDATA\Deebuff\CLI\node_modules\pkg\bin\freebuff.exe"
$auto[2]|Add-Member NoteProperty ExecutablePath "$env:LOCALAPPDATA\Deebuff\cli\node_modules_other\freebuff.exe"
if(((Measure-DeckSnapshot -Rows $auto).Processes -join '') -ne '120'){throw 'auto'}
if((("1 2,3" -split '[,\s]+') -join '') -ne '123'){throw 'split'}
'PASS fictional CLI executable attribution, boundary and delimiters'
