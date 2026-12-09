// 中文说明：自动查找 ADB/HDC 可执行文件并校验候选路径。
const fs = require('node:fs');
const path = require('node:path');
async function isFile(file) {
  try {
    return (await fs.promises.stat(file)).isFile();
  } catch {
    return false;
  }
}
async function discoverTools(settings, env = process.env) {
  const found = {};
  for (const kind of ['adb', 'hdc']) {
    const candidates = [
      settings[kind],
      ...(env.PATH || env.Path || '').split(';').map((dir) => path.join(dir, kind + '.exe')),
    ];
    for (const file of candidates)
      if (file && path.isAbsolute(file) && (await isFile(file))) {
        found[kind] = file;
        break;
      }
  }
  const home = env.USERPROFILE || '',
    local = env.LOCALAPPDATA || '',
    program = env.ProgramFiles || 'C:\\Program Files';
  const roots = [
    env.ANDROID_HOME,
    env.ANDROID_SDK_ROOT,
    env.HDC_HOME,
    env.DEVECO_SDK_HOME,
    env.OHOS_SDK_HOME,
    path.join(local, 'Android', 'Sdk'),
    path.join(local, 'Huawei', 'Sdk'),
    path.join(home, 'Huawei', 'Sdk'),
    path.join(program, 'Huawei'),
    path.join(program, 'DevEco Studio'),
    'D:\\androidSDK',
    'D:\\DevEco Studio',
    'D:\\Huawei',
    'C:\\HarmonyOS',
  ];
  const queue = [...new Set(roots.filter(Boolean))].map((dir) => ({ dir, depth: 0 }));
  let scanned = 0;
  while (queue.length && scanned < 20000 && (!found.adb || !found.hdc)) {
    const { dir, depth } = queue.shift();
    let entries;
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (++scanned > 20000) break;
      const file = path.join(dir, entry.name);
      if (entry.isFile())
        for (const kind of ['adb', 'hdc'])
          if (!found[kind] && entry.name.toLowerCase() === kind + '.exe') found[kind] = file;
      if (
        entry.isDirectory() &&
        depth < 6 &&
        !['node_modules', '.git', 'cache', 'logs'].includes(entry.name.toLowerCase())
      )
        queue.push({ dir: file, depth: depth + 1 });
    }
  }
  return { adb: found.adb || null, hdc: found.hdc || null };
}
module.exports = { discoverTools };
