# Take one user-requested snapshot of the visible sidebar labels only.
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$element=[Windows.Automation.AutomationElement]
$scope=[Windows.Automation.TreeScope]
$walker=[Windows.Automation.TreeWalker]::ControlViewWalker
function Find-Label($parent,$name){
 $condition=[Windows.Automation.PropertyCondition]::new($element::NameProperty,$name)
 $parent.FindFirst($scope::Descendants,$condition)
}
function Get-Sidebar($window){
 $nav=Find-Label $window 'Projects and chats'
 if(!$nav){return}
 foreach($lane in 'Active chats','Working','Settled'){
  $region=Find-Label $nav $lane
  if(!$region){continue}
  $project=$walker.GetFirstChild($region)
  while($project){
   if($project.Current.ControlType -eq [Windows.Automation.ControlType]::Group -and $project.Current.Name){
    $child=$walker.GetFirstChild($project)
    while($child){
     if($child.Current.ControlType -eq [Windows.Automation.ControlType]::Button -and $child.Current.Name -and $child.Current.Name -notmatch '^(Settle |Unsettle |Show more|Expand |Collapse )'){
      [pscustomobject]@{project=$project.Current.Name;title=$child.Current.Name;lane=$lane}
     }
     $child=$walker.GetNextSibling($child)
    }
   }
   $project=$walker.GetNextSibling($project)
  }
 }
}
$hosted=@{}
foreach($deck in (Get-Process -Name 'deebuff-deck' -ErrorAction SilentlyContinue)){
 if($deck.MainWindowHandle -eq 0){continue}
 $shell=$element::FromHandle($deck.MainWindowHandle)
 $raw=[Windows.Automation.TreeWalker]::RawViewWalker
 $frame=$raw.GetFirstChild($shell)
 while($frame){
  if($frame.Current.ClassName -eq 'Static'){
   $child=$raw.GetFirstChild($frame)
   if($child){$hosted[[int]$child.Current.ProcessId]=$child}
  }
  $frame=$raw.GetNextSibling($frame)
 }
}
$profiles=@(Get-CimInstance Win32_Process -Filter "Name='Freebuff.exe'" | Where-Object {$_.CommandLine -and $_.CommandLine -notmatch '--type='} | Sort-Object CreationDate | ForEach-Object {
 $item=$_
 $slot=if($item.CommandLine -match 'RemoteTrial\\([BC])\\userdata'){$Matches[1]}elseif($item.CommandLine -notmatch '--user-data-dir'){'A'}else{'D'}
 $rows=@()
 try {
  $p=Get-Process -Id $item.ProcessId
  if($hosted.ContainsKey($p.Id)){$rows=@(Get-Sidebar $hosted[$p.Id])}
  elseif($p.MainWindowHandle -ne 0){$rows=@(Get-Sidebar ($element::FromHandle($p.MainWindowHandle)))}
 }catch{$rows=@()}
 [pscustomobject]@{slot=$slot;rows=$rows}
})
ConvertTo-Json -InputObject $profiles -Depth 5 -Compress
