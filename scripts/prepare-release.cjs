// 中文说明：汇总正式构建产物、SHA-256、版本清单和发布说明基础信息。
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  cp = require('node:child_process');
async function prepare() {
  const root = path.resolve(__dirname, '..'),
    version = require('../package.json').version,
    tag = 'v' + version;
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const dir = path.join(root, 'releases', tag);
  fs.mkdirSync(dir, { recursive: true });
  const base = 'https://github.com/RosesJack/LogCatch/releases/download/' + tag + '/';
  async function artifact(source, name) {
    const target = path.join(dir, name);
    fs.copyFileSync(path.join(root, 'dist', source), target);
    const hash = crypto.createHash('sha256');
    for await (const chunk of fs.createReadStream(target)) hash.update(chunk);
    return { file: name, sizeBytes: fs.statSync(target).size, sha256: hash.digest('hex') };
  }
  const runtime = await artifact(
    'LogCatch-' + version + '.exe',
    'LogCatch-' + version + '-win-x64.exe',
  );
  const installer = await artifact(
    'LogCatch-Setup-' + version + '.exe',
    'LogCatch-Setup-' + version + '.exe',
  );
  const manifest = {
    version,
    releaseDate: date,
    timezone: 'Asia/Shanghai',
    platform: 'Windows',
    architecture: 'x64',
    ...runtime,
    commit: cp.execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    downloadUrl: base + runtime.file,
    installer,
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  fs.writeFileSync(
    path.join(dir, 'SHA256SUMS.txt'),
    [runtime, installer].map((a) => a.sha256 + '  ' + a.file).join('\n') + '\n',
  );
  const notes = [
    '# LogCatch ' + tag,
    '',
    '- 发布日期：' + date + '（北京时间）',
    '- 平台：Windows x64',
    '- 更新方式：下载安装包后运行安装向导',
    '- 安装包大小：' + (installer.sizeBytes / 1048576).toFixed(2) + ' MiB',
    '',
    '[下载安装包](' + base + installer.file + ')',
    '',
    '在线更新会下载到应用更新缓存，校验后启动安装。新版启动成功后自动清理安装包；取消安装时保留。',
    '',
    '[SHA-256 校验值](' + base + 'SHA256SUMS.txt) · [版本清单](manifest.json)',
    '',
    '安装包 SHA-256：' + installer.sha256,
    '',
  ];
  fs.writeFileSync(path.join(dir, 'README.md'), notes.join('\n'));
  console.log(JSON.stringify(manifest));
}
prepare().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
