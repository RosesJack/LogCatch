!macro customInstall
  WriteRegStr HKCU "Software\Classes\*\shell\LogCatch" "MultiSelectModel" "Document"
  WriteRegStr HKCU "Software\Classes\*\shell\LogCatch" "" "使用 LogCatch 打开"
  WriteRegStr HKCU "Software\Classes\*\shell\LogCatch" "Icon" "$INSTDIR\LogCatch.exe"
  WriteRegStr HKCU "Software\Classes\*\shell\LogCatch\command" "" '$\"$INSTDIR\LogCatch.exe$\" $\"%1$\"'
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Classes\*\shell\LogCatch"
!macroend
