!macro NSIS_HOOK_PREINSTALL
  ; Older KK Design installs use a different executable in the same directory.
  ${If} ${FileExists} "$INSTDIR\kk-studio.exe"
    !insertmacro RestartManager_StartSession $R0
    ${If} $R0 == ""
      StrCpy $0 1
    ${Else}
      !insertmacro RestartManager_RegisterFile $R0 "$INSTDIR\kk-studio.exe"
      ${If} $0 == 0
        System::Call 'RSTRTMGR::RmGetList(i R0, *i .r1, *i 0, p 0, *i .r3) i .r0'
      ${EndIf}
      StrCpy $R4 $0
      !insertmacro RestartManager_EndSession $R0
      StrCpy $0 $R4
    ${EndIf}
    ${If} $0 != 0
      MessageBox MB_OK|MB_ICONEXCLAMATION "Close the previous KK Design before continuing the upgrade." /SD IDOK
      SetErrorLevel 1
      Abort
    ${EndIf}
  ${EndIf}
!macroend
