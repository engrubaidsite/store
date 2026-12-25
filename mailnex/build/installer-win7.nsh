; MailNex for Windows 7, 8 and 8.1 (older engine that still runs there)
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
  ${IfNot} ${AtLeastWin7}
    MessageBox MB_ICONSTOP|MB_OK "MailNex needs Windows 7 or newer." /SD IDOK
    Quit
  ${EndIf}
  ${If} ${AtLeastWin10}
    MessageBox MB_ICONINFORMATION|MB_YESNO "This is the MailNex setup for Windows 7, 8 and 8.1.$\r$\nOn Windows 10 and 11, MailNex-Setup.exe is newer and safer.$\r$\n$\r$\nInstall this one anyway?" /SD IDYES IDYES +2
    Quit
  ${EndIf}
  !insertmacro mailnexRemoveOldVersion
!macroend

