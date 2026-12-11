// 编译独立原生关键词扫描器；依赖 Windows C++ Build Tools，安装包不依赖 .NET。
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
function build(
  source = path.join(__dirname, 'native-query.cpp'),
  output = path.resolve(__dirname, '../dist/native/LogCatch.Query.exe'),
) {
  if (process.platform !== 'win32') return;
  const locator = path.join(
    process.env['ProgramFiles(x86)'],
    'Microsoft Visual Studio/Installer/vswhere.exe',
  );
  const vs = execFileSync(
    locator,
    [
      '-latest',
      '-products',
      '*',
      '-requires',
      'Microsoft.VisualStudio.Component.VC.Tools.x86.x64',
      '-property',
      'installationPath',
    ],
    { encoding: 'utf8', windowsHide: true },
  ).trim();
  if (!vs) throw Error('Windows C++ Build Tools are required to build the native query scanner');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const script = path.join(path.dirname(output), 'compile.cmd');
  const object = path.join(path.dirname(output), 'query.obj');
  fs.writeFileSync(
    script,
    '@echo off\r\ncall "' +
      path.join(vs, 'Common7/Tools/VsDevCmd.bat') +
      '" -arch=x64 -host_arch=x64 >nul\r\ncl /nologo /std:c++17 /EHsc /O2 /MT /utf-8 /Fo"' +
      object +
      '" /Fe"' +
      output +
      '" "' +
      source +
      '" /link /SUBSYSTEM:CONSOLE ole32.lib shell32.lib user32.lib uuid.lib\r\n',
  );
  execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', script], {
    stdio: 'inherit',
    windowsHide: true,
  });
}
module.exports = build;
if (require.main === module) build(...process.argv.slice(2));
