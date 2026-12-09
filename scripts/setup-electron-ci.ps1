# 中文说明：CI 显式下载并校验 Electron，避免首次启动界面测试时隐式下载且长时间无输出。
$ErrorActionPreference = 'Stop'
$runtimeDir = Join-Path $PSScriptRoot '../node_modules/electron/dist'
$pathFile = Join-Path $PSScriptRoot '../node_modules/electron/path.txt'
if ((Test-Path (Join-Path $runtimeDir 'electron.exe')) -and (Test-Path $pathFile)) {
  Write-Host 'Using cached Electron runtime'
  exit 0
}
$version = node -p "require('./node_modules/electron/package.json').version"
if ($LASTEXITCODE -ne 0 -or $version -notmatch '^\d+\.\d+\.\d+') { throw 'Invalid Electron version' }
$name = "electron-v$version-win32-x64.zip"
$base = "https://github.com/electron/electron/releases/download/v$version"
$zip = Join-Path $env:RUNNER_TEMP $name
$checksums = Join-Path $env:RUNNER_TEMP "electron-$version-SHASUMS256.txt"
Write-Host "Downloading Electron $version with bounded timeouts"
$ProgressPreference = 'SilentlyContinue'
Invoke-WebRequest "$base/$name" -OutFile $zip -TimeoutSec 180 -MaximumRetryCount 1
Invoke-WebRequest "$base/SHASUMS256.txt" -OutFile $checksums -TimeoutSec 60 -MaximumRetryCount 1
$line = Get-Content $checksums | Where-Object { ($_ -split '\s+')[-1].TrimStart('*') -eq $name } | Select-Object -First 1
if (!$line) { throw 'Electron checksum entry missing' }
$expected = ($line -split '\s+')[0]
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected.ToLowerInvariant()) { throw 'Electron checksum mismatch' }
New-Item -ItemType Directory -Force $runtimeDir | Out-Null
Expand-Archive -LiteralPath $zip -DestinationPath $runtimeDir -Force
[System.IO.File]::WriteAllText([System.IO.Path]::GetFullPath($pathFile), 'electron.exe', [System.Text.UTF8Encoding]::new($false))
Write-Host 'Electron runtime is ready'

