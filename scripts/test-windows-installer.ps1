$ErrorActionPreference = 'Stop'
$tool = node -e "require('app-builder-lib/out/toolsets/windows').getMakeNsisPath().then(x => console.log(JSON.stringify(x)))"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$nsis = $tool | Select-Object -Last 1 | ConvertFrom-Json
if ($nsis.env.NSISDIR) { $env:NSISDIR = $nsis.env.NSISDIR }
$fixture = Join-Path ([System.IO.Path]::GetTempPath()) "odisigner-pdf-installer-test-$PID.exe"
& $nsis.path /V2 "/DOUTFILE=$fixture" scripts/test-windows-update.nsi
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$test = Start-Process -FilePath $fixture -ArgumentList /S -WindowStyle Hidden -Wait -PassThru
exit $test.ExitCode
