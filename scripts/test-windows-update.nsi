; Run the same handoff as a silent update, using a disposable executable in NSIS's temp folder.
Unicode true
RequestExecutionLevel user
SilentInstall silent
Name "Odisigner PDF update test"
OutFile "${OUTFILE}"
!include LogicLib.nsh
!include "..\build\installer.nsh"
!define APP_EXECUTABLE_FILENAME "Test Reader.exe"
!define TEST_CLASSES "Software\OdisignerPDF.Tests\FileAssociations\$9"

Section
  InitPluginsDir
  StrCpy $INSTDIR "$PLUGINSDIR\Installed Reader"
  CreateDirectory "$INSTDIR"
  StrCpy $R0 "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  ; Exercise the install and uninstall macros against an isolated classes registry with an existing PDF reader.
  SetShellVarContext current
  System::Call 'kernel32::GetCurrentProcessId() i.r9'
  WriteRegStr HKCU "${TEST_CLASSES}\.pdf" "" "AnotherReader.PDF"
  WriteRegStr HKCU "${TEST_CLASSES}\.pdf\OpenWithProgids" "AnotherReader.PDF" "keep"
  !insertmacro registerDocumentTypes "${TEST_CLASSES}" "$R0"
  ReadRegStr $R1 HKCU "${TEST_CLASSES}\.pdf" ""
  ReadRegStr $R2 HKCU "${TEST_CLASSES}\OdisignerPDF.PDFDocument\shell\open\command" ""
  EnumRegValue $R3 HKCU "${TEST_CLASSES}\.docx\OpenWithProgids" 0
  ${If} $R1 != "AnotherReader.PDF"
  ${OrIf} $R2 != '"$R0" "%1"'
  ${OrIf} $R3 != "OdisignerPDF.WordDocument"
    SetErrorLevel 5
    Quit
  ${EndIf}
  !insertmacro unregisterDocumentTypes "${TEST_CLASSES}"
  ReadRegStr $R1 HKCU "${TEST_CLASSES}\.pdf\OpenWithProgids" "AnotherReader.PDF"
  ReadRegStr $R2 HKCU "${TEST_CLASSES}\.pdf" ""
  ReadRegStr $R3 HKCU "${TEST_CLASSES}\OdisignerPDF.PDFDocument" ""
  ${If} $R1 != "keep"
  ${OrIf} $R2 != "AnotherReader.PDF"
  ${OrIf} $R3 != ""
    SetErrorLevel 6
    Quit
  ${EndIf}
  DeleteRegKey HKCU "${TEST_CLASSES}"
  CopyFiles /SILENT "$SYSDIR\cmd.exe" "$R0"
  nsExec::Exec '"$R0" /d /c exit 11'
  Pop $R1
  ${If} $R1 != 11
    SetErrorLevel 1
    Quit
  ${EndIf}

  !insertmacro holdPreviousExecutable
  nsExec::Exec '"$R0" /d /c exit 11'
  Pop $R1
  ${If} $R1 != "error"
    SetErrorLevel 2
    Quit
  ${EndIf}

  ; electron-builder renames the old file before extracting its replacement at the same path.
  ClearErrors
  Rename "$R0" "$PLUGINSDIR\old.exe"
  IfErrors 0 +3
    SetErrorLevel 3
    Quit
  CopyFiles /SILENT "$SYSDIR\cmd.exe" "$R0"
  nsExec::Exec '"$R0" /d /c exit 12'
  Pop $R1
  ${If} $R1 != 12
    SetErrorLevel 4
    Quit
  ${EndIf}
  System::Call 'kernel32::CloseHandle(p $previousExeHandle)'
  SetErrorLevel 0
SectionEnd
