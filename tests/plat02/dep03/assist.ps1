$ErrorActionPreference='Stop'
if((Get-Location).Path -ne 'F:\oeste-dep03-f0c736'){throw 'pasta'}
$mark="$env:LOCALAPPDATA\org.oestelab.dep03f0c736\update-expected.txt"
$test=Get-Content logs/interruption.json -Raw|ConvertFrom-Json
if(!$test.blocked -or (Get-FileHash $mark).Hash -ne $test.receipt){throw 'recibo'}
while(([datetime]::UtcNow-(Get-Item $mark).LastWriteTimeUtc).TotalSeconds -lt 93){Start-Sleep 2}
if(Get-Process 'OesteDEP03*-installer' -ErrorAction SilentlyContinue){throw 'instalador'}
if(!(Get-Process OesteDEP03f0c736 -ErrorAction SilentlyContinue)){& .\install.ps1 launch candidate|Out-Null}
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$pr=Get-Process OesteDEP03f0c736
if($pr.Count -ne 1 -or $pr.Path -ne "$env:LOCALAPPDATA\OesteDEP03f0c736\OesteDEP03f0c736.exe"){throw 'aplicativo'}
$el=[System.Windows.Automation.AutomationElement]
$dialog=$el::FromHandle($pr.MainWindowHandle)
if($dialog.Current.ProcessId -ne $pr.Id -or $dialog.Current.Name -ne 'Atualização pendente'){throw 'diálogo'}
$yes=$dialog.FindFirst([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.PropertyCondition]::new($el::AutomationIdProperty,'6'))
if(!$yes -or $yes.Current.Name -notmatch 'Sim|Yes'){throw 'botão'}
Add-Type -Namespace Lab03 -Name Confirm -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool PostMessage(System.IntPtr hWnd, uint msg, System.IntPtr wParam, System.IntPtr lParam); [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetDlgItem(System.IntPtr hDlg,int id);'
$button=[Lab03.Confirm]::GetDlgItem($pr.MainWindowHandle,6)
if(!$button -or ![Lab03.Confirm]::PostMessage($button,245,0,0)){throw 'clique'}
Start-Sleep 10
node client.cjs inspect candidate
Copy-Item logs/inspect-candidate.json logs/assisted.json
node client.cjs verify candidate
Copy-Item logs/verify-candidate.json logs/recovery.json
