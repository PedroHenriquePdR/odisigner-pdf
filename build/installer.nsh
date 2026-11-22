; Included by electron-builder's Windows installer (build/installer.nsh is its default include).
;
; Register PDF and Word files in "Open with". Windows keeps the user's existing default for each extension.
!define ODISIGNER_PDF_PROGID "OdisignerPDF.PDFDocument"
!define ODISIGNER_WORD_PROGID "OdisignerPDF.WordDocument"

!macro registerViewerClass classes progId description exe
  WriteRegStr SHELL_CONTEXT "${classes}\${progId}" "" "${description}"
  WriteRegStr SHELL_CONTEXT "${classes}\${progId}\DefaultIcon" "" '"${exe}",0'
  WriteRegStr SHELL_CONTEXT "${classes}\${progId}\shell\open\command" "" '"${exe}" "%1"'
!macroend

!macro registerDocumentTypes classes exe
  !insertmacro registerViewerClass "${classes}" "${ODISIGNER_PDF_PROGID}" "PDF Document" "${exe}"
  !insertmacro registerViewerClass "${classes}" "${ODISIGNER_WORD_PROGID}" "Word Document" "${exe}"
  WriteRegNone SHELL_CONTEXT "${classes}\.pdf\OpenWithProgids" "${ODISIGNER_PDF_PROGID}"
  WriteRegNone SHELL_CONTEXT "${classes}\.doc\OpenWithProgids" "${ODISIGNER_WORD_PROGID}"
  WriteRegNone SHELL_CONTEXT "${classes}\.docx\OpenWithProgids" "${ODISIGNER_WORD_PROGID}"
!macroend

!macro unregisterDocumentTypes classes
  DeleteRegValue SHELL_CONTEXT "${classes}\.pdf\OpenWithProgids" "${ODISIGNER_PDF_PROGID}"
  DeleteRegValue SHELL_CONTEXT "${classes}\.doc\OpenWithProgids" "${ODISIGNER_WORD_PROGID}"
  DeleteRegValue SHELL_CONTEXT "${classes}\.docx\OpenWithProgids" "${ODISIGNER_WORD_PROGID}"
  DeleteRegKey SHELL_CONTEXT "${classes}\${ODISIGNER_PDF_PROGID}"
  DeleteRegKey SHELL_CONTEXT "${classes}\${ODISIGNER_WORD_PROGID}"
!macroend

; Restart uses --updated /S --force-run. Keep the old image from starting again while the
; uninstaller moves it aside. A write handle prevents execution, and sharing delete lets the
; uninstaller rename it. Windows releases the handle even if setup is interrupted.
!macro holdPreviousExecutable
  Var /GLOBAL previousExeHandle
  StrCpy $0 30
  ${Do}
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\${APP_EXECUTABLE_FILENAME}", i 0x40000000, i 7, p 0, i 3, i 0, p 0) p.r1 ?e'
    Pop $2
    StrCpy $previousExeHandle $1
    ${If} $1 != -1
    ${OrIf} $2 != 32 ; ERROR_SHARING_VIOLATION while Odisigner PDF is exiting
      ${ExitDo}
    ${EndIf}
    Sleep 100
    IntOp $0 $0 - 1
  ${LoopUntil} $0 == 0
!macroend

!macro customInit
  ${If} ${Silent}
  ${AndIf} ${isUpdated}
  ${AndIf} ${isForceRun}
    ${IfNot} ${UAC_IsInnerInstance}
      Banner::show /NOUNLOAD /set 1030 "Odisigner PDF will reopen when the update finishes." "Updating Odisigner PDF"
    ${EndIf}
    !insertmacro holdPreviousExecutable
  ${EndIf}
!macroend

!macro customInstall
  !insertmacro registerDocumentTypes "Software\Classes" "$appExe"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ${If} ${Silent}
  ${AndIf} ${isUpdated}
  ${AndIf} ${isForceRun}
    ${If} $previousExeHandle != -1
      System::Call 'kernel32::CloseHandle(p $previousExeHandle)'
    ${EndIf}
    ; A kept Start menu shortcut can still point at a different copy.
    StrCpy $launchLink "$appExe"
    ${IfNot} ${UAC_IsInnerInstance}
      Banner::destroy
    ${EndIf}
  ${EndIf}
!macroend

!macro customUnInstall
  !insertmacro unregisterDocumentTypes "Software\Classes"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
