$ErrorActionPreference = 'Stop'

Add-Type -Namespace OdisignerTest -Name FileAssociations -MemberDefinition @'
  [System.Runtime.InteropServices.DllImport("shlwapi.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode, ExactSpelling = true)]
  public static extern int AssocQueryStringW(uint flags, uint str, string extension, string extra, System.Text.StringBuilder value, ref uint length);
  [System.Runtime.InteropServices.DllImport("shell32.dll")]
  public static extern void SHChangeNotify(int eventId, uint flags, System.IntPtr item1, System.IntPtr item2);
'@

function Get-DefaultPdfReader {
  $value = [System.Text.StringBuilder]::new(1024)
  [uint32]$length = $value.Capacity
  # ASSOCSTR_PROGID asks the shell which registered application handles the extension.
  $result = [OdisignerTest.FileAssociations]::AssocQueryStringW(0, 20, '.pdf', $null, $value, [ref]$length)
  if ($result -eq 0) { return $value.ToString() }
}

if ($env:GITHUB_ACTIONS -ne 'true') { throw 'Run this installation test on a disposable Actions runner.' }
$before = Get-DefaultPdfReader
if (!$before) {
  # A clean Server image can have no PDF handler yet. Give the test user a fallback to preserve.
  $classes = 'HKEY_CURRENT_USER\Software\Classes'
  [Microsoft.Win32.Registry]::SetValue("$classes\OdisignerTest.ExistingReader\shell\open\command", '', ('"{0}\System32\notepad.exe" "%1"' -f $env:SystemRoot))
  [Microsoft.Win32.Registry]::SetValue("$classes\.pdf", '', 'OdisignerTest.ExistingReader')
  # SHCNE_ASSOCCHANGED | SHCNF_FLUSH: wait for the Shell to process the new association.
  [OdisignerTest.FileAssociations]::SHChangeNotify(0x08000000, 0x1000, [IntPtr]::Zero, [IntPtr]::Zero)
  $before = Get-DefaultPdfReader
}
if (!$before -or $before -eq 'OdisignerPDF.PDFDocument') { throw 'The test needs a different registered PDF handler.' }
$installDir = Join-Path $env:RUNNER_TEMP 'Installed Odisigner PDF'
if (Test-Path -LiteralPath $installDir) { throw "Installation directory already exists: $installDir" }
$setup = Get-Item -LiteralPath 'release/Odisigner-PDF-Setup.exe'
# NSIS takes the rest of the command line after /D= as the installation directory.
$process = Start-Process -FilePath $setup.FullName -ArgumentList "/S /currentuser /D=$installDir" -Wait -PassThru
if ($process.ExitCode -ne 0) { throw "Setup exited with code $($process.ExitCode)" }
if ((Get-DefaultPdfReader) -ne $before) { throw "Setup changed the default PDF reader from $before." }

$exe = Join-Path $installDir 'Odisigner PDF.exe'
$openCommand = [Microsoft.Win32.Registry]::GetValue('HKEY_CURRENT_USER\Software\Classes\OdisignerPDF.PDFDocument\shell\open\command', '', $null)
if ($openCommand -ne ('"{0}" "%1"' -f $exe)) { throw "Unexpected Open with command: $openCommand" }
node scripts/build-certificate-signer.mjs --check (Join-Path $installDir 'resources/certsign/odisigner-certsign.exe')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node scripts/smoke-installed-pdf.mjs $installDir
exit $LASTEXITCODE
