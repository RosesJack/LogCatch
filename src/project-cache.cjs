const L = require('./i18n.cjs').t;
// 各实例项目的元数据、磁盘占用、安全清理和上次关闭项目记录。
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const cacheFiles = [
  'window-request.json',
  'window-response.json',
  'logs.sqlite',
  'logs.sqlite-wal',
  'logs.sqlite-shm',
  'logs.sqlite.files',
  'logs.sqlite.files-wal',
  'logs.sqlite.files-shm',
  'annotations.json',
  'annotation-contexts.json',
  'annotation-styles.json',
];
class ProjectCache {
  constructor(root, reopenId) {
    this.root = root;
    this.projects = path.join(root, 'projects');
    fs.mkdirSync(this.projects, { recursive: true });
    if (reopenId) {
      if (reopenId === 'legacy') throw Error(L('text0253'));
      this.id = reopenId;
      this.dir = this.directory(reopenId);
      this.meta = JSON.parse(fs.readFileSync(path.join(this.dir, 'project.json'), 'utf8'));
      if (this.meta.cleared) throw Error(L('text0170'));
      if (this.alive(this.meta)) throw Error(L('text0254'));
      this.meta.pid = process.pid;
      this.meta.cleared = false;
      this.save();
      return;
    }
    this.id = crypto.randomUUID();
    this.dir = path.join(this.projects, this.id);
    fs.mkdirSync(this.dir);
    this.meta = {
      id: this.id,
      createdAt: new Date().toISOString(),
      files: [],
      source: L('text0050'),
      pid: process.pid,
    };
    this.save();
  }
  save() {
    fs.writeFileSync(path.join(this.dir, 'project.json'), JSON.stringify(this.meta, null, 2));
  }
  update(files = [], source = L('text0050')) {
    this.meta.cleared = false;
    this.meta.files = files;
    this.meta.source = source;
    this.save();
  }
  alive(meta) {
    if (!meta.pid) return false;
    try {
      process.kill(meta.pid, 0);
      return true;
    } catch (error) {
      return error.code === 'EPERM';
    }
  }
  directory(id) {
    if (id === 'legacy') return this.root;
    if (!/^[0-9a-f-]{36}$/.test(id)) throw Error(L('text0255'));
    const dir = path.join(this.projects, id);
    if (fs.lstatSync(dir).isSymbolicLink()) throw Error(L('text0256'));
    return dir;
  }
  async erase(dir) {
    for (const name of cacheFiles) {
      const file = path.join(dir, name);
      try {
        const stat = await fs.promises.lstat(file);
        if (stat.isSymbolicLink() || !stat.isFile()) throw Error(L('text0257'));
        await fs.promises.unlink(file);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
  }
  async forgetEmpty(id) {
    if (id === 'legacy') return;
    const dir = this.directory(id);
    const entries = await fs.promises.readdir(dir);
    if (entries.length === 1 && entries[0] === 'project.json') {
      await fs.promises.unlink(path.join(dir, 'project.json'));
      await fs.promises.rmdir(dir);
    }
  }
  async list() {
    const rows = [];
    for (const id of ['legacy', ...fs.readdirSync(this.projects)]) {
      let dir, meta;
      try {
        dir = this.directory(id);
        meta =
          id === 'legacy'
            ? { id, createdAt: null, files: [], source: L('text0258') }
            : JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
      } catch {
        continue;
      }
      if (id !== 'legacy' && meta.cleared) {
        if (!this.alive(meta)) {
          await this.erase(dir);
          await this.forgetEmpty(id);
        }
        continue;
      }
      const breakdown = [];
      for (const name of cacheFiles) {
        try {
          const stat = await fs.promises.lstat(path.join(dir, name));
          if (stat.isFile() && !stat.isSymbolicLink()) breakdown.push({ name, bytes: stat.size });
        } catch {}
      }
      if (id === 'legacy' && !breakdown.length) continue;
      if (
        id !== 'legacy' &&
        !this.alive(meta) &&
        breakdown.reduce((n, x) => n + x.bytes, 0) === 0
      ) {
        await this.forgetEmpty(id).catch(() => {});
        continue;
      }
      rows.push({
        ...meta,
        current: id === this.id,
        active: this.alive(meta),
        bytes: breakdown.reduce((n, x) => n + x.bytes, 0),
        breakdown,
      });
    }
    return rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }
  async clear(id) {
    const row = (await this.list()).find((r) => r.id === id);
    if (!row) throw Error(L('text0259'));
    if (row.active && id !== this.id) throw Error(L('text0260'));
    const dir = this.directory(id);
    await this.erase(dir);
    if (id === this.id) {
      this.meta.cleared = true;
      this.save();
    }
    if (id !== this.id) await this.forgetEmpty(id);
  }
  close() {
    this.meta.pid = null;
    if (fs.existsSync(this.dir)) {
      this.save();
      if (!this.meta.cleared) {
        const target = path.join(this.root, 'last-project.json'),
          temp = target + '.' + process.pid + '.tmp';
        fs.writeFileSync(temp, JSON.stringify({ id: this.id, closedAt: Date.now() }));
        fs.renameSync(temp, target);
      }
    }
  }
}
function lastProject(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, 'last-project.json'), 'utf8')).id;
  } catch {}
  try {
    return fs
      .readdirSync(path.join(root, 'projects'))
      .map((id) => {
        try {
          const file = path.join(root, 'projects', id, 'project.json'),
            meta = JSON.parse(fs.readFileSync(file, 'utf8'));
          return !meta.cleared && !meta.pid ? { id, time: fs.statSync(file).mtimeMs } : null;
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.time - a.time)[0]?.id;
  } catch {
    return null;
  }
}
module.exports = { ProjectCache, cacheFiles, lastProject };
