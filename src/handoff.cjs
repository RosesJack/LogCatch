const L = require('./i18n.cjs').t;
// 旧版到新版程序的启动交接，校验确认文件后再安全清理旧程序。
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { hashFile } = require('./updater.cjs');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function ticketDir(dataDir) {
  return path.join(dataDir, 'update-handoffs');
}
async function createTicket({ dataDir, oldFile, newFile, version, sha256, oldPid = process.pid }) {
  if (
    !path.isAbsolute(oldFile) ||
    !path.isAbsolute(newFile) ||
    path.resolve(oldFile).toLowerCase() === path.resolve(newFile).toLowerCase() ||
    !oldFile.toLowerCase().endsWith('.exe')
  )
    throw Error(L('text0154'));
  const dir = ticketDir(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, crypto.randomUUID() + '.json');
  const ticket = {
    oldFile: path.resolve(oldFile),
    newFile: path.resolve(newFile),
    oldHash: await hashFile(oldFile),
    newHash: sha256,
    oldPid,
    version,
    created: Date.now(),
  };
  fs.writeFileSync(file, JSON.stringify(ticket), { flag: 'wx' });
  return file;
}
async function loadTicket({ dataDir, file, currentFile, version }) {
  const dir = path.resolve(ticketDir(dataDir));
  if (path.dirname(path.resolve(file)) !== dir || !/^[-a-f0-9]+\.json$/.test(path.basename(file)))
    throw Error(L('text0155'));
  const ticket = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (
    Date.now() - ticket.created > 10 * 60 * 1000 ||
    ticket.version !== version ||
    !Number.isSafeInteger(ticket.oldPid) ||
    ticket.oldPid <= 0 ||
    path.resolve(ticket.newFile).toLowerCase() !== path.resolve(currentFile).toLowerCase() ||
    path.resolve(ticket.oldFile).toLowerCase() === path.resolve(currentFile).toLowerCase() ||
    !ticket.oldFile.toLowerCase().endsWith('.exe')
  )
    throw Error(L('text0156'));
  if ((await hashFile(currentFile)) !== ticket.newHash) throw Error(L('text0157'));
  return ticket;
}
async function acknowledge(options) {
  const ticket = await loadTicket(options);
  fs.writeFileSync(
    options.file + '.ready',
    JSON.stringify({ version: ticket.version, newHash: ticket.newHash }),
  );
  return ticket;
}
async function cleanOld(
  ticket,
  {
    isAlive = (pid) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    },
    sleep = wait,
    attempts = 60,
  } = {},
) {
  let verifiedStat = null;
  for (let i = 0; i < attempts; i++) {
    if (isAlive(ticket.oldPid)) {
      await sleep(1000);
      continue;
    }
    try {
      const stat = await fs.promises.stat(ticket.oldFile);
      if (
        !verifiedStat ||
        stat.size !== verifiedStat.size ||
        stat.mtimeMs !== verifiedStat.mtimeMs
      ) {
        if ((await hashFile(ticket.oldFile)) !== ticket.oldHash) throw Error(L('text0158'));
        verifiedStat = stat;
      }
      await fs.promises.unlink(ticket.oldFile);
      return { cleanupStatus: 'removed', cleanupMessage: L('text0159') };
    } catch (error) {
      if (error.code === 'ENOENT')
        return { cleanupStatus: 'removed', cleanupMessage: L('text0160') };
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code))
        return { cleanupStatus: 'kept', cleanupMessage: L('text0161') + error.message };
      await sleep(1000);
    }
  }
  return {
    cleanupStatus: 'kept',
    cleanupMessage: L('text0162') + ticket.oldFile,
  };
}
async function waitReady(file, { timeout = 90000, sleep = wait } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const ticket = JSON.parse(fs.readFileSync(file, 'utf8')),
        ready = JSON.parse(fs.readFileSync(file + '.ready', 'utf8'));
      if (ready.version === ticket.version && ready.newHash === ticket.newHash) return;
    } catch {}
    await sleep(300);
  }
  throw Error(L('text0163'));
}
module.exports = { createTicket, loadTicket, acknowledge, cleanOld, waitReady };
