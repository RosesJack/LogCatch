# 在独立临时目录验证完整多选集合，不安装或覆盖正在使用的应用。
$ErrorActionPreference = 'Stop'
$testRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('lc-shell-test-' + [guid]::NewGuid())
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
New-Item -ItemType Directory -Path (Join-Path $testRoot 'resources') | Out-Null
$testClsid = [guid]::NewGuid().ToString()
$shellSource = (Get-Content -LiteralPath 'scripts/shell-launcher.cpp' -Raw -Encoding UTF8).Replace('A64D44D9-426A-4F59-86A1-94C57BF905EF', $testClsid)
Set-Content -LiteralPath (Join-Path $testRoot 'Shell.cpp') -Value $shellSource -Encoding UTF8
node scripts/build-shell.cjs (Join-Path $testRoot 'Shell.cpp') (Join-Path $testRoot 'resources/LogCatch.Shell.exe')
$mockSource = @'
using System; using System.IO;
public class Mock { public static void Main(string[] args) { string manifest = args[0].Substring("--files-list=".Length).Trim('"'); File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"result.json"),File.ReadAllText(manifest)); File.Delete(manifest); } }
'@
Set-Content -LiteralPath (Join-Path $testRoot 'Mock.cs') -Value $mockSource -Encoding UTF8
try {
    & $compiler /nologo /target:winexe ("/out:" + (Join-Path $testRoot 'LogCatch.exe')) (Join-Path $testRoot 'Mock.cs')
    if ($LASTEXITCODE -ne 0) { throw 'Mock compilation failed' }
    & $compiler /nologo /target:exe /reference:System.Windows.Forms.dll /main:ShellSelectionTest ("/out:" + (Join-Path $testRoot 'Test.exe')) (Join-Path $PWD 'test\shell-interfaces.cs') (Join-Path $PWD 'test\shell-selection.cs')
    if ($LASTEXITCODE -ne 0) { throw 'Shell test compilation failed' }
    & (Join-Path $testRoot 'Test.exe') (Join-Path $testRoot 'resources/LogCatch.Shell.exe') $testRoot $testClsid
    if ($LASTEXITCODE -ne 0) { throw 'COM selection test failed' }
    $result = Join-Path $testRoot 'result.json'
    $deadline = [DateTime]::UtcNow.AddSeconds(10)
    while (!(Test-Path -LiteralPath $result) -and [DateTime]::UtcNow -lt $deadline) { Start-Sleep -Milliseconds 100 }
    $paths = Get-Content -LiteralPath $result -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($paths.Count -ne 350) { throw "Expected 350 paths, received $($paths.Count)" }
    Write-Output 'PASS real out-of-process COM shell selection: 350 Unicode paths in one manifest'
} finally {
    # 只清理本测试创建的绝对临时目录。
    $resolved = [System.IO.Path]::GetFullPath($testRoot)
    if (!$resolved.StartsWith([System.IO.Path]::GetTempPath(), [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Unexpected test cleanup path' }
    Start-Sleep -Milliseconds 500
    if ($LASTEXITCODE -eq 0) { Remove-Item -LiteralPath $resolved -Recurse -Force } else { Write-Output $resolved }
}

