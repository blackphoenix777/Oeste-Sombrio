$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Collections.Generic;
public class LabWindow{
 public delegate bool Enum(IntPtr h,IntPtr p);
 [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr h,Enum cb,IntPtr p);
 [DllImport("user32.dll")] public static extern bool EnumWindows(Enum cb,IntPtr p);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsChild(IntPtr h,IntPtr c);
 [DllImport("user32.dll")] public static extern IntPtr GetLastActivePopup(IntPtr h);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
 [DllImport("user32.dll")] static extern int GetClassName(IntPtr h,StringBuilder s,int n);
 [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h,int m,int w,int l);
 [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h,IntPtr z,int x,int y,int w,int height,uint flags);
 public static int Pid(IntPtr h){int p;GetWindowThreadProcessId(h,out p);return p;}
 public static string Class(IntPtr h){var s=new StringBuilder(256);GetClassName(h,s,256);return s.ToString();}
 public static IntPtr[] Children(IntPtr h){
  var a=new List<IntPtr>();EnumChildWindows(h,(c,p)=>{if(IsWindowVisible(c))a.Add(c);return true;},IntPtr.Zero);return a.ToArray();
 }
 public static IntPtr[] Top(int a,int b){
  var list=new List<IntPtr>();EnumWindows((c,p)=>{if((Pid(c)==a||Pid(c)==b)&&IsWindowVisible(c))list.Add(c);return true;},IntPtr.Zero);return list.ToArray();
 }
 public static bool Input(IntPtr h,int x,int y){
   if(y<0){int l=(x==13?28:1)<<16|1;return PostMessage(h,256,x,l)&&PostMessage(h,257,x,l|unchecked((int)0xc0000000));}
   int pos=x+(y<<16);
   return PostMessage(h,512,0,pos)&&PostMessage(h,513,1,pos)&&PostMessage(h,514,0,pos);
 }
}
"@
$app=Get-Process -Id ([int]$env:OS_QA_PID)
if($app.Path -ne $env:OS_QA_EXE -and $app.Path -ne $env:OS_QA_REAL){throw 'identity'}
$main=$app.MainWindowHandle
if(!$main){throw 'handle'}
$child=Get-CimInstance Win32_Process -Filter ("ParentProcessId="+$app.Id+" AND Name='msedgewebview2.exe'") -OperationTimeoutSec 5 |
 Where-Object { ($_.CommandLine.Contains($env:OS_QA_PROFILE) -or $_.CommandLine.Contains($env:OS_QA_LONG)) -and $_.CommandLine.Contains('proxy-server=http://127.0.0.1:1') }|Select-Object -First 1
if(!$child){throw 'runtime'}
$edge=$child.ProcessId
function Get-LabWindows{
 $tops=@([LabWindow]::Top($app.Id,$edge))
 foreach($h in $tops){
  [pscustomobject]@{id=$h.ToInt64();main=$h -eq $main;class=[LabWindow]::Class($h);enabled=[LabWindow]::IsWindowEnabled($h);children=@([LabWindow]::Children($h)|ForEach-Object {[LabWindow]::Class($_)})}
 }
}
function Send-LabResult($obj){[Console]::WriteLine((ConvertTo-Json -InputObject $obj -Compress -Depth 5))}
Send-LabResult @{edge=$edge;v=(Get-Item -LiteralPath $child.ExecutablePath).VersionInfo.FileVersion;dpi=[LabWindow]::GetDpiForWindow($main);tree=@(Get-LabWindows)}
while($null -ne ($line=[Console]::ReadLine())){
 if($app.HasExited){break}
 $c=$line|ConvertFrom-Json
 if($c.action -eq 'tryclose'){Send-LabResult $app.CloseMainWindow();continue}
 if($c.action -eq 'close'){Send-LabResult $app.CloseMainWindow();break}
 if($c.action -eq 'size'){
  $ratio=[LabWindow]::GetDpiForWindow($main)/96
  Send-LabResult ([LabWindow]::SetWindowPos($main,[IntPtr]::Zero,0,0,[int](816*$ratio),[int](640*$ratio),22))
  continue
 }
 if($c.action -eq 'tree'){Send-LabResult @(Get-LabWindows);continue}
 $h=$main
 if($c.action -eq 'dialog'){
  Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
  $element=[System.Windows.Automation.AutomationElement]::FromHandle($main)
  $find=[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
  $buttons=$element.FindAll([System.Windows.Automation.TreeScope]::Descendants,$find)
  $actionName=if($c.x -eq 13){'^(OK|Sim|Yes)$'}else{'^(Cancelar|Cancel|Não|No)$'}
  $chosen=@($buttons |Where-Object { $_.Current.Name -match $actionName -and $_.Current.IsEnabled -and !$_.Current.IsOffscreen })
  if($chosen.Count -eq 1){
    $chosen[0].GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
    Send-LabResult 'uia'
    continue
  }
  $pop=@([LabWindow]::Top($app.Id,$edge)|Where-Object {$_ -ne $main -and [LabWindow]::IsWindowEnabled($_) -and [LabWindow]::Class($_) -ne 'Tao Thread Event Target'})
  if($pop.Count -eq 1){$h=$pop[0]}
 }
 if($h -eq $main){
  $view=@([LabWindow]::Children($main)|Where-Object {[LabWindow]::Class($_) -eq 'Chrome_RenderWidgetHostHWND'})
  if($view.Count -ne 1){Send-LabResult $false;continue}
  $h=$view[0]
 }
 if([LabWindow]::Pid($h) -notin @($app.Id,$edge)){throw 'target'}
 Send-LabResult ([LabWindow]::Input($h,[int]$c.x,[int]$c.y))
}
