; NSIS 安装/卸载扩展：注册文件右键入口、快捷方式及版本图标。
!include "${PROJECT_DIR}\src\locales\installer.nsh"
!macro customInstall
  File /oname=$INSTDIR\LogCatch-icon-${VERSION}.ico "${PROJECT_DIR}\src\assets\logcatch.ico"
  ${If} ${FileExists} "$newDesktopLink"
    CreateShortCut "$newDesktopLink" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\LogCatch-icon-${VERSION}.ico"
  ${EndIf}
  ${If} ${FileExists} "$newStartMenuLink"
    CreateShortCut "$newStartMenuLink" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\LogCatch-icon-${VERSION}.ico"
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  WriteRegStr HKCU "Software\Classes\*\shell\LogCatch" "MultiSelectModel" "Player"
  WriteRegStr HKCU "Software\Classes\*\shell\LogCatch" "" "$(LogCatchOpenWith)"
  WriteRegStr HKCU "Software\Classes\*\shell\LogCatch" "Icon" "$INSTDIR\LogCatch.exe"
  WriteRegStr HKCU "Software\Classes\CLSID\{A64D44D9-426A-4F59-86A1-94C57BF905EF}\LocalServer32" "" '$\"$INSTDIR\resources\LogCatch.Shell.exe$\"'
  WriteRegStr HKCU "Software\Classes\*\shell\LogCatch\command" "DelegateExecute" "{A64D44D9-426A-4F59-86A1-94C57BF905EF}"
  WriteRegStr HKCU "Software\Classes\*\shell\LogCatch\command" "" '$\"$INSTDIR\LogCatch.exe$\" $\"%1$\"'
!macroend

!macro customUnInstall
  Delete "$INSTDIR\LogCatch-icon-*.ico"
  DeleteRegKey HKCU "Software\Classes\*\shell\LogCatch"
  DeleteRegKey HKCU "Software\Classes\CLSID\{A64D44D9-426A-4F59-86A1-94C57BF905EF}"
!macroend
