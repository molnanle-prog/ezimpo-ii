!macro customInstall
  DetailPrint "Windows Defender 예외 목록에 추가 중..."
  nsExec::ExecToLog 'powershell.exe -WindowStyle Hidden -Command "Add-MpPreference -ExclusionPath \"$INSTDIR\""'
  nsExec::ExecToLog 'powershell.exe -WindowStyle Hidden -Command "Add-MpPreference -ExclusionProcess \"$INSTDIR\EzImpo Studio.exe\""'
  nsExec::ExecToLog 'powershell.exe -WindowStyle Hidden -Command "Add-MpPreference -ExclusionProcess \"$INSTDIR\resources\bin\EzImpoEngine.exe\""'
  nsExec::ExecToLog 'powershell.exe -WindowStyle Hidden -Command "Add-MpPreference -ExclusionProcess \"$INSTDIR\resources\bin\qpdf.exe\""'
!macroend
