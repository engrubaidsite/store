; MailNex for Windows 10 and 11
!include "WinVer.nsh"

; The first MailNex for Windows was a Python + Inno Setup program in the same folder.
; Stop it and uninstall it so only the new app runs. Accounts in %APPDATA%\MailNex stay.
!macro mailnexRemoveOldVersion
  nsExec::Exec `powershell -NoProfile -NonInteractive -Command "Get-Process python,pythonw -ErrorAction SilentlyContinue | Where-Object { $$_.Path -like '*\Programs\MailNex\runtime\*' } | Stop-Process -Force"`
  Pop $0
  IfFileExists "$LOCALAPPDATA\Programs\MailNex\unins000.exe" 0 mailnex_old_done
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
  mailnex_old_done:
  Delete "$SMSTARTUP\MailNex.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\MailNex\runtime"
!macroend


!macro customInit
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_ICONEXCLAMATION|MB_OK "This MailNex setup is for Windows 10 and 11.$\r$\n$\r$\nFor Windows 7, 8 and 8.1 download MailNex-Setup-Windows7.exe from the same page." /SD IDOK
    Quit
  ${EndIf}
  !insertmacro mailnexRemoveOldVersion
!macroend

