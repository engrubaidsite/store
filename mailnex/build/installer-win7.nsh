; MailNex for Windows 7, 8 and 8.1 (older engine that still runs there)
!include "WinVer.nsh"

; The first MailNex for Windows was a Python + Inno Setup program in the same folder.
; Stop it and uninstall it so only the new app runs. Accounts in %APPDATA%\MailNex stay.
; Progress notes for troubleshooting: %TEMP%\MailNex-setup.log
!macro mailnexLog text
  Push $9
  FileOpen $9 "$TEMP\MailNex-setup.log" a
  FileSeek $9 0 END
  FileWrite $9 "${text}$\r$\n"
  FileClose $9
  Pop $9
!macroend

!macro mailnexRemoveOldVersion
  !insertmacro mailnexLog "start: $INSTDIR"
  ; Stop the old app (Python engine, or the first MailNex.exe) if it is running from the old install folder
  nsExec::Exec `powershell -NoProfile -NonInteractive -Command "$$o=Join-Path $$env:LOCALAPPDATA 'Programs\MailNex'; $$old=Test-Path (Join-Path $$o 'unins000.exe'); Get-Process MailNex,python,pythonw -ErrorAction SilentlyContinue | Where-Object { $$_.Path -and ($$_.Path -like '*\Programs\MailNex\runtime\*' -or ($$old -and $$_.Path.StartsWith($$o + '\', [StringComparison]::OrdinalIgnoreCase))) } | Stop-Process -Force -ErrorAction SilentlyContinue"`
  Pop $0
  !insertmacro mailnexLog "stopped old app: $0"
  Sleep 800
  IfFileExists "$LOCALAPPDATA\Programs\MailNex\unins000.exe" 0 mailnex_old_done
    !insertmacro mailnexLog "uninstalling the old version"
    ExecWait '"$LOCALAPPDATA\Programs\MailNex\unins000.exe" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART'
    ; the uninstaller finishes in the background: wait for it (up to 20 s)
    StrCpy $1 0
    mailnex_old_wait:
      IfFileExists "$LOCALAPPDATA\Programs\MailNex\mailnex.py" 0 mailnex_old_gone
      IntOp $1 $1 + 1
      IntCmp $1 40 mailnex_old_gone
      Sleep 500
      Goto mailnex_old_wait
    mailnex_old_gone:
    Sleep 1500
    !insertmacro mailnexLog "old version removed"
  mailnex_old_done:
  Delete "$SMSTARTUP\MailNex.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\MailNex\runtime"
  ; Old shortcuts that open MailNex in Edge (or another browser, or the old Python engine):
  ; Start menu, desktop, startup, taskbar pins and Edge "app" shortcuts. The new app's own shortcuts are made afterwards.
  nsExec::Exec `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$$s=New-Object -ComObject WScript.Shell; $$dirs=@([Environment]::GetFolderPath('Programs'),[Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Startup'),(Join-Path $$env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'),(Join-Path $$env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\StartMenu'),(Join-Path $$env:APPDATA 'Microsoft\Internet Explorer\Quick Launch')); foreach($$d in $$dirs){ if($$d -and (Test-Path -LiteralPath $$d)){ Get-ChildItem -LiteralPath $$d -Filter '*MailNex*.lnk' -Recurse -ErrorAction SilentlyContinue | ForEach-Object { $$t=''; try { $$l=$$s.CreateShortcut($$_.FullName); $$t=$$l.TargetPath + ' ' + $$l.Arguments } catch {}; if($$t -match '(?i)msedge|chrome|brave|firefox|python|127\.0\.0\.1'){ Remove-Item -LiteralPath $$_.FullName -Force -ErrorAction SilentlyContinue } } } }"`
  Pop $0
  !insertmacro mailnexLog "old shortcuts cleaned: $0"
!macroend


!macro customInit
  ${IfNot} ${AtLeastWin7}
    MessageBox MB_ICONSTOP|MB_OK "MailNex needs Windows 7 or newer." /SD IDOK
    Quit
  ${EndIf}
  ${If} ${AtLeastWin10}
  ${AndIfNot} ${Silent}
    MessageBox MB_ICONINFORMATION|MB_YESNO "This is the MailNex setup for Windows 7, 8 and 8.1.$\r$\nOn Windows 10 and 11, MailNex-Setup.exe is newer and safer.$\r$\n$\r$\nInstall this one anyway?" IDYES mailnex_win7_anyway
    Quit
    mailnex_win7_anyway:
  ${EndIf}
  !insertmacro mailnexRemoveOldVersion
!macroend


!macro customInstall
  !insertmacro mailnexLog "installed: $INSTDIR"
!macroend
