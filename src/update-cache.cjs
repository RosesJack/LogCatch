const L = require('./i18n.cjs').t;
// 安装更新包缓存、校验及新版启动后的安全清理。
const fs = require('node:fs'),
  path = require('node:path');
const { hashFile, newer } = require('./updater.cjs');
function destination(dataDir, name) {
  if (!/^LogCatch-Setup-\d+\.\d+\.\d+\.exe$/.test(name)) throw Error(L('text0461'));
  const root = path.join(dataDir, 'updates');
  fs.mkdirSync(root, { recursive: true });
  return path.join(root, name);
}
function pending(dataDir, download) {
  const file = destination(dataDir, path.basename(download.file));
  if (path.resolve(file) !== path.resolve(download.file)) throw Error(L('text0462'));
  fs.writeFileSync(
    path.join(dataDir, 'updates', 'pending-install.json'),
    JSON.stringify({
      file: path.basename(file),
      version: download.version,
      sha256: download.sha256,
    }),
  );
}
async function cleanup(dataDir, version) {
  const ticket = path.join(dataDir, 'updates', 'pending-install.json');
  let data;
  try {
    data = JSON.parse(await fs.promises.readFile(ticket, 'utf8'));
  } catch {
    return false;
  }
  if (newer(data.version, version)) return false;
  const file = destination(dataDir, data.file);
  try {
    if ((await fs.promises.lstat(file)).isSymbolicLink()) return false;
    if ((await hashFile(file)) !== data.sha256) return false;
    await fs.promises.unlink(file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  await fs.promises.rm(ticket, { force: true });
  return true;
}
module.exports = { destination, pending, cleanup };
