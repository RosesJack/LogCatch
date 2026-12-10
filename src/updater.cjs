const L = require('./i18n.cjs').t;
// 检查 GitHub 版本、下载与取消、校验完整性及每日提醒节流。
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const REPO = 'https://github.com/RosesJack/LogCatch';
function versionParts(value) {
  const match = String(value).match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!match) throw Error(L('text0463'));
  const parts = match.slice(1).map(Number);
  if (parts.some((n) => !Number.isSafeInteger(n))) throw Error(L('text0464'));
  return parts;
}
function newer(a, b) {
  const x = versionParts(a),
    y = versionParts(b);
  for (let i = 0; i < 3; i++) {
    if (x[i] !== y[i]) return x[i] > y[i];
  }
  return false;
}
function localDay(now) {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
async function hashFile(file) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
class Updater {
  constructor({
    channel = 'portable',
    version,
    dataDir,
    fetch = globalThis.fetch,
    onState = () => {},
    now = () => new Date(),
  }) {
    this.channel = channel;
    this.version = version;
    this.dataDir = dataDir;
    this.fetch = fetch;
    this.onState = onState;
    this.now = now;
    this.state = { channel, currentVersion: version, status: 'idle', available: false };
    this.pending = null;
    this.downloading = false;
    this.downloaded = null;
  }
  emit(data) {
    Object.assign(this.state, data);
    this.onState({ ...this.state });
    return { ...this.state };
  }
  claimReminder() {
    const dir = path.join(this.dataDir, 'update-reminders');
    fs.mkdirSync(dir, { recursive: true });
    try {
      fs.writeFileSync(
        path.join(dir, localDay(this.now()) + '.json'),
        JSON.stringify({ version: this.state.latestVersion, time: this.now().toISOString() }),
        { flag: 'wx' },
      );
      return true;
    } catch (error) {
      if (error.code === 'EEXIST') return false;
      return false;
    }
  }
  async check(automatic = false) {
    if (!this.pending)
      this.pending = this.lookup().finally(() => {
        this.pending = null;
      });
    const state = await this.pending;
    return {
      ...state,
      notify: automatic && state.available && state.status === 'available' && this.claimReminder(),
    };
  }
  async lookup() {
    this.emit({ status: 'checking', error: '' });
    try {
      const response = await this.fetch(
        'https://api.github.com/repos/RosesJack/LogCatch/releases/latest',
        {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'LogCatch/' + this.version,
          },
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!response.ok) throw Error('HTTP ' + response.status);
      const release = await response.json();
      if (release.draft || release.prerelease) throw Error(L('text0465'));
      const latest = versionParts(release.tag_name).join('.');
      const name =
          this.channel === 'installer'
            ? 'LogCatch-Setup-' + latest + '.exe'
            : 'LogCatch-' + latest + '-win-x64.exe',
        asset = release.assets?.find((a) => a.name === name && a.state === 'uploaded');
      const digest = asset?.digest?.match(/^sha256:([a-f0-9]{64})$/i)?.[1];
      return this.emit({
        status: newer(latest, this.version) ? 'available' : 'current',
        available: newer(latest, this.version),
        latestVersion: latest,
        releaseUrl: REPO + '/releases/tag/v' + latest,
        downloadUrl: asset ? REPO + '/releases/download/v' + latest + '/' + name : null,
        fileName: name,
        size: asset?.size || 0,
        sha256: digest || null,
        notes: String(release.body || '').slice(0, 6000),
        checkedAt: this.now().toISOString(),
        error: '',
      });
    } catch (error) {
      return this.emit({
        status: 'error',
        error:
          L('text0466') + (error.message.startsWith('HTTP ') ? '（' + error.message + '）' : ''),
      });
    }
  }
  async download(destination) {
    if (this.downloading) throw Error(L('text0174'));
    const info = { ...this.state };
    if (!info.available || !info.downloadUrl || !info.sha256) throw Error(L('text0467'));
    this.downloading = true;
    const temp = destination + '.' + crypto.randomUUID() + '.partial';
    this.controller = new AbortController();
    let output;
    try {
      this.emit({
        downloadStatus: 'downloading',
        downloadProgress: 0,
        downloadedBytes: 0,
        downloadError: '',
      });
      const response = await this.fetch(info.downloadUrl, {
        signal: AbortSignal.any([this.controller.signal, AbortSignal.timeout(15 * 60 * 1000)]),
      });
      if (!response.ok) throw Error(L('text0468') + response.status);
      output = await fs.promises.open(temp, 'wx');
      const hash = crypto.createHash('sha256');
      let received = 0,
        last = 0;
      for await (const chunk of response.body) {
        received += chunk.length;
        if (received > info.size || received > 2 * 1024 * 1024 * 1024) throw Error(L('text0469'));
        hash.update(chunk);
        await output.writeFile(chunk);
        if (Date.now() - last > 150) {
          last = Date.now();
          this.emit({
            downloadProgress: Math.min(99, Math.floor((received / info.size) * 100)),
            downloadedBytes: received,
          });
        }
      }
      if (received !== info.size || hash.digest('hex').toLowerCase() !== info.sha256.toLowerCase())
        throw Error(L('text0470'));
      await output.close();
      output = null;
      await fs.promises.rename(temp, destination);
      this.downloaded = { file: destination, sha256: info.sha256, version: info.latestVersion };
      this.emit({ downloadStatus: 'ready', downloadProgress: 100, downloadedBytes: received });
      return true;
    } catch (error) {
      if (this.controller?.signal.aborted) {
        this.emit({
          downloadStatus: 'cancelled',
          downloadError: '',
          downloadProgress: 0,
          downloadedBytes: 0,
        });
        return false;
      }
      this.emit({ downloadStatus: 'error', downloadError: error.message });
      throw error;
    } finally {
      await output?.close();
      await fs.promises.rm(temp, { force: true });
      this.downloading = false;
      this.controller = null;
    }
  }
  async verifiedDownload() {
    if (!this.downloaded || (await hashFile(this.downloaded.file)) !== this.downloaded.sha256)
      throw Error(L('text0471'));
    return this.downloaded.file;
  }
  cancel() {
    this.controller?.abort();
  }
}
module.exports = { Updater, newer, localDay, hashFile };
