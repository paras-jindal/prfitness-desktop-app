!macro customHeader
  !ifndef BUILD_UNINSTALLER
    !include "nsDialogs.nsh"
    Var CreateDesktopShortcutCheckbox
    Var CreateDesktopShortcutState

    Function DesktopShortcutPageCreate
      !insertmacro MUI_HEADER_TEXT "Additional Tasks" "Choose optional shortcuts for PR Fitness Gym."
      nsDialogs::Create 1018
      Pop $0
      ${If} $0 == error
        Abort
      ${EndIf}

      ${NSD_CreateLabel} 0 10u 100% 24u "Select any additional shortcuts you would like the installer to create:"
      Pop $0

      ${NSD_CreateCheckbox} 12u 40u 100% 14u "Create a &Desktop shortcut for PR Fitness Gym"
      Pop $CreateDesktopShortcutCheckbox
      ${NSD_SetState} $CreateDesktopShortcutCheckbox $CreateDesktopShortcutState

      nsDialogs::Show
    FunctionEnd

    Function DesktopShortcutPageLeave
      ${NSD_GetState} $CreateDesktopShortcutCheckbox $CreateDesktopShortcutState
    FunctionEnd
  !endif
!macroend

!macro customInit
  StrCpy $CreateDesktopShortcutState ${BST_CHECKED}
!macroend

; Optional wizard page explicitly allowing the user to opt in/out of creating a Desktop Shortcut
!macro customPageAfterChangeDir
  Page custom DesktopShortcutPageCreate DesktopShortcutPageLeave
!macroend

!macro customInstall
  ${If} $CreateDesktopShortcutState == ${BST_UNCHECKED}
    Delete "$newDesktopLink"
    Delete "$DESKTOP\PR Fitness Gym.lnk"
  ${EndIf}
!macroend

; Ensure uninstall removes binaries ONLY and preserves user database & backups in %APPDATA%
!macro customUnInstall
  DetailPrint "Preserving PR Fitness Gym local database and backups in $APPDATA."
!macroend
