const L = require('./i18n.cjs').t;
// Electron 主进程：窗口、设备命令、项目生命周期与 IPC 协调；用工作线程代际隔离旧任务回调。
// Electron main: device processes, project lifecycle and IPC.
// workerEpoch prevents obsolete worker callbacks from mutating a restarted project.
const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  clipboard,
  shell,
  net,
  nativeTheme,
} = require('electron');
const { Worker } = require('node:worker_threads');
const { spawn, execFile } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { LineDecoder } = require('./core.cjs');
let projectCache,
  annotationService,
  win,
  worker,
  source = null,
  demo = null,
  queue = [],
  busy = false,
  stopping = false,
  lastError = '',
  sourceLabel = L('text0164'),
  requestId = 0;
const pending = new Map();
// 会改变日志源的操作串行执行，清理期间的播放/查询不会与旧源交叉启动。
let projectTask = Promise.resolve();
function inProject(task) {
  const result = projectTask.then(task, task);
  projectTask = result.catch(() => {});
  return result;
}

const settingsPath = () => path.join(app.getPath('userData'), 'settings.json');
let settings = {
  pageSizes: { all: 200, hit: 200 },
  adb: 'adb',
  hdc: 'hdc',
  rules: [
    { text: 'error', color: '#fb7185' },
    { text: 'Network', color: '#60a5fa' },
    { text: 'Activity', color: '#c4b5fd' },
  ],
  mode: 'any',
  sensitive: false,
};
let resetBarrier = null,
  workerAvailable = false;
function rpc(type, args = {}) {
  if (resetBarrier) return resetBarrier.then(() => rpc(type, args));
  if (!workerAvailable) return Promise.reject(Error(L('text0246')));
  return new Promise((resolve, reject) => {
    const id = ++requestId;
    pending.set(id, { resolve, reject });
    try {
      worker.postMessage({ id, type, ...args });
    } catch (error) {
      pending.delete(id);
      reject(error);
    }
  });
}
function save() {
  fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2));
}
function send(event, data) {
  if (win && !win.isDestroyed()) win.webContents.send(event, data);
}
let workerEpoch = 0;
let flushScheduled = false,
  changeTimer = null;
function notifyChanged() {
  if (changeTimer) return;
  changeTimer = setTimeout(() => {
    changeTimer = null;
    send('changed');
  }, 16);
}
function flush() {
  if (busy || !queue.length) return;
  busy = true;
  const epoch = workerEpoch;
  const lines = queue.splice(0, 500);
  rpc('ingest', { lines })
    .then((r) => {
      notifyChanged();
    })
    .catch((e) => {
      if (epoch === workerEpoch) {
        lastError = e.message;
        stop();
      }
    })
    .finally(() => {
      busy = false;
      if (queue.length < 2000 && source && !stopping) source.stdout.resume();
      if (queue.length) setImmediate(flush);
    });
}
let captureStarted = 0,
  captureBaseElapsed = 0,
  captureReason = '';
function append(line) {
  queue.push(line);
  if (queue.length >= 4000 && source) source.stdout.pause();
  if (!flushScheduled) {
    flushScheduled = true;
    setImmediate(() => {
      flushScheduled = false;
      flush();
    });
  }
}
async function stop() {
  if (captureStarted && projectCache) {
    projectCache.meta.captureElapsed = captureBaseElapsed + Date.now() - captureStarted;
    captureStarted = 0;
    projectCache.save();
  }
  if (demo) {
    clearInterval(demo);
    demo = null;
  }
  const child = source;
  source = null;
  stopping = true;
  if (child) {
    child.stdout.pause();
    child.kill();
  }
  sourceLabel = L('text0165');
  stopping = false;
}
function runTool(exe, args) {
  return new Promise((resolve, reject) =>
    execFile(
      exe,
      args,
      { windowsHide: true, timeout: 8000, maxBuffer: 1024 * 1024 },
      (e, out, err) => (e ? reject(Error(`${exe}: ${err || e.message}`)) : resolve(out)),
    ),
  );
}
const manifestArg = process.argv.find((v) => v.startsWith('--files-list='));
let manifestPaths = [];
if (manifestArg) {
  const file = manifestArg.slice('--files-list='.length);
  try {
    manifestPaths = JSON.parse(fs.readFileSync(file, 'utf8'));
  } finally {
    try {
      fs.unlinkSync(file);
    } catch {}
  }
}
const externalPaths = (args) =>
  args.filter(
    (value) =>
      path.isAbsolute(value) &&
      fs.existsSync(value) &&
      fs.statSync(value).isFile() &&
      !/\.(exe|cjs|js)$/i.test(value),
  );
let queuedExternal = externalPaths([
    ...process.argv.slice(app.isPackaged ? 1 : 2),
    ...manifestPaths,
  ]),
  externalTimer = null,
  externalReady = false;
function scheduleExternal(paths = []) {
  queuedExternal.push(...paths);
  if (!externalReady) return;
  clearTimeout(externalTimer);
  externalTimer = setTimeout(() => {
    const batch = [...new Set(queuedExternal.map((p) => path.resolve(p)))];
    queuedExternal = [];
    openExternal(batch).catch((e) => {
      lastError = L('text0166') + e.message;
      send('project-load', { error: lastError });
      notifyChanged();
    });
  }, 450);
}
async function openExternal(paths) {
  if (!paths.length) return;
  send('project-load', { loading: true });
  for (const file of paths) await fs.promises.access(file, fs.constants.R_OK);
  await stop();
  while (busy || queue.length) await new Promise((r) => setTimeout(r, 20));
  projectCache.update(paths, L('text0167'));
  const opened = await rpc('files', { paths });
  send('external-files-opened', opened);
  sourceLabel = L('text0168') + paths.length + L('text0169');
  notifyChanged();
  win.restore();
  win.focus();
}
let newWindowFiles = [],
  newWindowTimer = null;
function writeFilesManifest(paths) {
  const file = path.join(
    app.getPath('temp'),
    'logcatch-files-' + require('node:crypto').randomUUID() + '.json',
  );
  fs.writeFileSync(file, JSON.stringify(paths), { mode: 0o600 });
  return '--files-list=' + file;
}
function launchProject(paths = [], reopenId = null) {
  const executable = process.env.PORTABLE_EXECUTABLE_FILE || app.getPath('exe');
  const args = [
    ...(app.isPackaged ? [] : [app.getAppPath()]),
    ...(paths.length ? [writeFilesManifest(paths)] : []),
    ...(reopenId ? ['--open-project=' + reopenId] : []),
    ...process.argv.filter((v) => v.startsWith('--user-data-dir=')),
    '--new-project=' + require('node:crypto').randomUUID(),
  ];
  // 这是用户主动打开的可见应用窗口，不能按后台工具方式隐藏启动。
  const child = spawn(executable, args, { detached: true, stdio: 'ignore', windowsHide: false });
  child.unref();
  return new Promise((resolve, reject) => {
    child.once('spawn', () => resolve(child.pid));
    child.once('error', reject);
  });
}
function queueNewWindow(paths) {
  newWindowFiles.push(...paths);
  clearTimeout(newWindowTimer);
  newWindowTimer = setTimeout(() => {
    const paths = [...new Set(newWindowFiles)];
    newWindowFiles = [];
    launchProject(paths);
  }, 450);
}
const newProject = process.argv.some((v) => v.startsWith('--new-project='));
if (!newProject && !app.requestSingleInstanceLock()) {
  app.quit();
} else
  app.on('second-instance', (_event, args) => {
    const paths = externalPaths(args.slice(1));
    if (!paths.length) {
      launchProject();
      return;
    }
    if (queuedExternal.length || !externalReady) {
      scheduleExternal(paths);
      return;
    }
    queueNewWindow(paths);
  });
app.whenReady().then(async () => {
  try {
    settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsPath(), 'utf8')) };
  } catch {}
  require('./i18n.cjs').setLanguage(settings.language);
  sourceLabel = L('text0164');

  if (!newProject && !app.hasSingleInstanceLock()) return;
  const { ProjectCache, lastProject } = require('./project-cache.cjs');
  const explicitId = process.argv
    .find((v) => v.startsWith('--open-project='))
    ?.slice('--open-project='.length);
  let reopenId =
    explicitId ||
    (!newProject && !queuedExternal.length ? lastProject(app.getPath('userData')) : null);
  try {
    projectCache = new ProjectCache(app.getPath('userData'), reopenId);
    if (projectCache.meta.cleared) throw Error(L('text0170'));
  } catch (error) {
    if (explicitId) throw error;
    reopenId = null;
    lastError = L('text0171') + error.message;
    projectCache = new ProjectCache(app.getPath('userData'));
  }
  if (reopenId && !queuedExternal.length) queuedExternal = [...projectCache.meta.files];
  settings = {
    ...settings,
    ...(reopenId
      ? projectCache.meta.query || { rules: [], level: '', pid: '' }
      : { rules: [], level: '', pid: '' }),
  };
  require('./i18n.cjs').setLanguage(settings.language);
  settings.pageSizes = {
    all: require('./core.cjs').pageSize(settings.pageSizes?.all),
    hit: require('./core.cjs').pageSize(settings.pageSizes?.hit),
  };
  function startProjectWorker() {
    const epoch = ++workerEpoch;
    worker = new Worker(path.join(__dirname, 'store.cjs'), {
      workerData: { path: path.join(projectCache.dir, 'logs.sqlite'), language: settings.language },
    });
    workerAvailable = true;
    worker.on('exit', () => {
      if (epoch !== workerEpoch) return;
      workerAvailable = false;
      const error = Error(L('text0246'));
      for (const task of pending.values()) task.reject(error);
      pending.clear();
      lastError = error.message;
      stop();
      notifyChanged();
    });
    worker.on('message', (m) => {
      if (epoch !== workerEpoch) return;
      if (m.event === 'query-state') {
        send('query-state', m);
        notifyChanged();
        return;
      }
      if (m.event === 'export-progress') {
        send('export-progress', m);
        return;
      }
      if (m.event === 'error') {
        lastError = m.message;
        return;
      }
      const p = pending.get(m.id);
      if (p) {
        pending.delete(m.id);
        m.error ? p.reject(Error(m.error)) : p.resolve(m.result);
      }
    });
    worker.on('error', (e) => {
      if (epoch !== workerEpoch) return;
      workerAvailable = false;
      lastError = e.message;
      for (const p of pending.values()) p.reject(e);
      pending.clear();
      stop();
    });
  }
  startProjectWorker();
  // Warm the store in parallel: painting the toolbar never waits for SQLite recovery or indexing.
  const storageReady = (async () => {
    await rpc('rules', settings);
    const stats = await rpc('stats');
    const limit = require('./memory.cjs').pageLimits(stats.bytes / Math.max(1, stats.total));
    for (const name of ['all', 'hit'])
      settings.pageSizes[name] = Math.min(settings.pageSizes[name], limit.max);
  })().catch((error) => {
    lastError = error.message;
  });
  const bootstrapTheme = require('./theme.cjs').normalizeTheme(settings.theme);
  const bootstrapPalette = require('./theme.cjs').palette(bootstrapTheme);
  nativeTheme.themeSource = bootstrapPalette.scheme;
  ipcMain.on('theme-bootstrap', (event) => {
    const theme = require('./theme.cjs').normalizeTheme(settings.theme);
    event.returnValue = {
      ...theme,
      language: settings.language || 'zh-CN',
      loadingFiles: queuedExternal.length > 0,
      messages: require('./i18n.cjs').messages(settings.language),
      palette: require('./theme.cjs').palette(theme),
    };
  });
  app.setAppUserModelId('dev.logcatch.desktop');
  win = new BrowserWindow({
    icon: path.join(__dirname, 'assets', 'logcatch.ico'),
    show: false,
    width: 1480,
    height: 950,
    minWidth: 1050,
    minHeight: 700,
    backgroundColor: bootstrapPalette.surface,
    title: L('text0172'),
    webPreferences: {
      partition: 'project-' + projectCache.id,
      preload: path.join(__dirname, 'preload.cjs'),
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  ipcMain.on('ui-ready', (event) => {
    if (!win.isDestroyed() && event.sender === win.webContents && !win.isVisible()) {
      win.show();
      projectCache.meta.readyAt = Date.now();
      projectCache.save();
      externalReady = true;
      if (queuedExternal.length) scheduleExternal();
    }
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, settings.language === 'en' ? 'index.en.html' : 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  settings.display = require('./display.cjs').normalizeDisplay(settings.display);
  const installed =
    app.isPackaged &&
    !process.env.PORTABLE_EXECUTABLE_FILE &&
    fs.existsSync(path.join(path.dirname(app.getPath('exe')), 'Uninstall LogCatch.exe'));
  const { Updater } = require('./updater.cjs');
  const updater = new Updater({
    channel: installed ? 'installer' : 'portable',
    version: app.getVersion(),
    dataDir: app.getPath('userData'),
    fetch: (...args) => net.fetch(...args),
    onState: (data) => send('update-state', data),
  });
  ipcMain.handle('update-cancel', () => {
    updater.cancel();
    return true;
  });
  ipcMain.handle('update-info', () => updater.state);
  ipcMain.handle('update-check', () => updater.check(false));
  ipcMain.handle('update-release', async () => {
    if (!updater.state.releaseUrl) throw Error(L('text0173'));
    await shell.openExternal(updater.state.releaseUrl);
  });
  ipcMain.handle('update-download', async () => {
    if (updater.downloading) throw Error(L('text0174'));
    if (installed) {
      const target = require('./update-cache.cjs').destination(
        app.getPath('userData'),
        updater.state.fileName,
      );
      updater.emit({ downloadPath: target });
      return updater.download(target);
    }
    const result = await dialog.showSaveDialog(win, {
      title: installed ? L('text0175') : L('text0176'),
      defaultPath: path.join(
        app.getPath('downloads'),
        updater.state.fileName || 'LogCatch-update.exe',
      ),
      filters: [{ name: L('text0177'), extensions: ['exe'] }],
    });
    if (result.canceled) return false;
    if (
      path.resolve(result.filePath).toLowerCase() ===
      path.resolve(process.env.PORTABLE_EXECUTABLE_FILE || app.getPath('exe')).toLowerCase()
    )
      throw Error(L('text0178'));
    return updater.download(result.filePath);
  });
  let switching = false;
  ipcMain.handle('update-run', async () => {
    if (switching) throw Error(L('text0179'));
    switching = true;
    try {
      const oldFile = app.isPackaged ? process.env.PORTABLE_EXECUTABLE_FILE : null;
      const result = await dialog.showMessageBox(win, {
        type: 'question',
        buttons: [L('text0055'), installed ? L('text0180') : L('text0181')],
        defaultId: 0,
        cancelId: 0,
        message: installed ? L('text0182') : L('text0183'),
        detail: installed ? L('text0184') : oldFile ? L('text0185') : L('text0186'),
      });
      if (result.response !== 1) return false;
      const file = await updater.verifiedDownload();
      if (installed)
        require('./update-cache.cjs').pending(app.getPath('userData'), updater.downloaded);
      await stop();
      while (busy || queue.length) await new Promise((resolve) => setTimeout(resolve, 20));
      if (oldFile) {
        const handoff = require('./handoff.cjs');
        const ticket = await handoff.createTicket({
          dataDir: app.getPath('userData'),
          oldFile,
          newFile: file,
          version: updater.downloaded.version,
          sha256: updater.downloaded.sha256,
        });
        const child = spawn(file, ['--logcatch-handoff=' + ticket], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
        await new Promise((resolve, reject) => {
          child.once('spawn', resolve);
          child.once('error', reject);
        });
        child.unref();
        await handoff.waitReady(ticket);
      } else {
        const error = await shell.openPath(file);
        if (error) throw Error(error);
      }
      app.quit();
      return true;
    } finally {
      switching = false;
    }
  });
  win.webContents.once('did-finish-load', () => {
    if (installed) {
      const cleanup = async (attempt = 0) => {
        try {
          if (
            await require('./update-cache.cjs').cleanup(app.getPath('userData'), app.getVersion())
          )
            updater.emit({ cleanupMessage: L('text0187') });
        } catch (error) {
          if (attempt < 12) {
            const timer = setTimeout(() => cleanup(attempt + 1), 1500);
            timer.unref();
          } else
            updater.emit({
              cleanupMessage: L('text0188'),
            });
        }
      };
      cleanup();
    }
    const argument = process.argv.find((value) => value.startsWith('--logcatch-handoff='));
    if (argument && app.isPackaged && process.env.PORTABLE_EXECUTABLE_FILE) {
      const handoff = require('./handoff.cjs'),
        file = argument.slice('--logcatch-handoff='.length);
      handoff
        .acknowledge({
          dataDir: app.getPath('userData'),
          file,
          currentFile: process.env.PORTABLE_EXECUTABLE_FILE,
          version: app.getVersion(),
        })
        .then((ticket) => {
          updater.emit({
            cleanupStatus: 'pending',
            cleanupMessage: L('text0189'),
          });
          return handoff.cleanOld(ticket);
        })
        .then((result) => {
          updater.emit(result);
          for (const suffix of ['', '.ready'])
            fs.promises.rm(file + suffix, { force: true }).catch(() => {});
        })
        .catch((error) =>
          updater.emit({ cleanupStatus: 'kept', cleanupMessage: L('text0190') + error.message }),
        );
    }
    const timer = setTimeout(() => {
      if (win.isDestroyed()) return;
      updater
        .check(true)
        .then((result) => {
          if (result.notify) send('update-reminder', result);
        })
        .catch(() => {});
    }, 1200);
    timer.unref();
  });
  app.on('before-quit', () => {
    stop();
    projectCache?.close();
    updater.cancel();
  });
  ipcMain.handle('search-history', (_, data) => {
    if (data?.clear) settings.searchHistory = [];
    else if (typeof data?.text === 'string') {
      const text = data.text.trim().slice(0, 200);
      if (text)
        settings.searchHistory = [
          text,
          ...(settings.searchHistory || []).filter((v) => v !== text),
        ].slice(0, 50);
    }
    if (data) save();
    return settings.searchHistory || [];
  });
  ipcMain.handle('settings', () => ({
    ...settings,
    theme: {
      ...require('./theme.cjs').normalizeTheme(settings.theme),
      palette: require('./theme.cjs').palette(settings.theme || {}),
    },
  }));
  ipcMain.handle('page-limits', async () => {
    const stats = await rpc('stats');
    return require('./memory.cjs').pageLimits(stats.bytes / Math.max(1, stats.total));
  });
  ipcMain.handle('theme', (_, data) => {
    settings.theme = require('./theme.cjs').normalizeTheme(data);
    const colors = require('./theme.cjs').palette(settings.theme);
    nativeTheme.themeSource = colors.scheme;
    win.setBackgroundColor(colors.surface);
    save();
    return { ...settings.theme, palette: require('./theme.cjs').palette(settings.theme) };
  });
  ipcMain.handle('find-page', (_, data) => rpc('find-page', data));
  ipcMain.handle('find-global', (_, data) => rpc('find-global', data));
  ipcMain.handle('find-cancel', (_, data) => rpc('find-cancel', data));
  ipcMain.handle('display', (_, data) => {
    if (
      !['split', 'stacked', 'all', 'hit'].includes(data?.layout) ||
      typeof data.wrap !== 'boolean'
    )
      throw Error(L('text0191'));
    settings.display = require('./display.cjs').normalizeDisplay({ ...settings.display, ...data });
    save();
    return settings.display;
  });
  ipcMain.handle('page-size', async (_, data) => {
    const stats = await rpc('stats');
    const limits = require('./memory.cjs').pageLimits(stats.bytes / Math.max(1, stats.total));
    if (
      !['all', 'hit'].includes(data?.panel) ||
      !Number.isInteger(Number(data.size)) ||
      Number(data.size) < limits.min ||
      Number(data.size) > limits.max
    )
      throw Error(L('text0192') + limits.min + '–' + limits.max + L('text0193'));
    settings.pageSizes[data.panel] = Number(data.size);
    save();
    return settings.pageSizes;
  });
  const { Favorites } = require('./favorites.cjs');
  const favorites = new Favorites(path.join(app.getPath('userData'), 'favorites.json'));
  ipcMain.handle('favorites', (_, data) => favorites.action(data));
  ipcMain.handle('favorites-share', async (_, data) => {
    if (data?.type === 'export') {
      const result = await dialog.showSaveDialog(win, { defaultPath: 'logcatch-favorites.json' });
      if (result.canceled) return null;
      if (
        path.resolve(result.filePath).toLowerCase() === path.resolve(favorites.file).toLowerCase()
      )
        throw Error(L('text0194'));
      await fs.promises.writeFile(
        result.filePath,
        JSON.stringify(
          {
            format: 'LogCatchFavorites',
            version: 1,
            items: favorites.items.map(({ id, ...item }) => item),
          },
          null,
          2,
        ),
        'utf8',
      );
      return { count: favorites.items.length };
    }
    if (data?.type === 'import') {
      const result = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: L('text0195'), extensions: ['json'] }],
      });
      if (result.canceled) return null;
      if ((await fs.promises.stat(result.filePaths[0])).size > 1048576) throw Error(L('text0196'));
      const file = JSON.parse(
        (await fs.promises.readFile(result.filePaths[0], 'utf8')).replace(/^\uFEFF/, ''),
      );
      if (file.format !== 'LogCatchFavorites' || file.version !== 1) throw Error(L('text0197'));
      return {
        items: favorites.action({ type: 'import', items: file.items }),
        count: file.items.length,
      };
    }
    throw Error(L('text0198'));
  });
  ipcMain.handle('clear-range', async (_, data) => {
    if ((await rpc('stats')).fileMode) throw Error(L('text0199'));
    const result = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: [L('text0055'), L('text0200')],
      defaultId: 0,
      cancelId: 0,
      message: L('text0201'),
      detail:
        L('text0202') +
        (data.filtered ? L('text0203') : L('text0204')) +
        L('text0205') +
        (data.scope === 'range'
          ? L('text0206') + data.from + '–' + data.to + L('text0207')
          : data.scope === 'current'
            ? L('text0208')
            : L('text0209')) +
        L('text0210'),
    });
    if (result.response !== 1) return null;
    const cleared = await rpc('clear-range', {
      ...data,
      size: settings.pageSizes[data.filtered ? 'hit' : 'all'],
    });
    await annotationService.prune(true);
    return cleared;
  });
  ipcMain.handle('copy-text', (_, text) => {
    if (typeof text !== 'string' || text.length > 32 * 1024 * 1024) throw Error(L('text0211'));
    clipboard.writeText(text);
    return true;
  });
  annotationService = require('./reading-services.cjs').register({
    dataDir: projectCache.dir,
    ipcMain,
    dialog,
    win,
    app,
    settings,
    save,
    rpc,
    openNote: async (file) => {
      await stop();
      while (busy || queue.length) await new Promise((r) => setTimeout(r, 20));
      projectCache.update([file], L('text0167'));
      const result = await rpc('files', { paths: [file] });
      sourceLabel = L('text0212');
      return result;
    },
  });
  ipcMain.handle(
    'fullscreen',
    () =>
      new Promise((resolve) => {
        const enabled = !win.isFullScreen();
        win.once(enabled ? 'enter-full-screen' : 'leave-full-screen', () => resolve(enabled));
        win.setFullScreen(enabled);
      }),
  );
  win.on('leave-full-screen', () => send('fullscreen', false));
  ipcMain.handle('open-files', async (_, data) =>
    inProject(async () => {
      const result = await dialog.showOpenDialog(win, {
        title: L('text0213'),
        properties: ['openFile', 'multiSelections'],
        filters: [
          { name: L('text0214'), extensions: ['log', 'txt', 'out', 'trace'] },
          { name: L('text0215'), extensions: ['*'] },
        ],
      });
      if (result.canceled) return null;
      if (!result.filePaths.length) throw Error(L('text0216'));
      if (result.filePaths.length > 1000) throw Error(L('text0217'));
      send('project-load', { loading: true });
      await stop();
      while (busy || queue.length) await new Promise((r) => setTimeout(r, 20));
      lastError = '';
      projectCache.update(result.filePaths, L('text0167'));
      const r = await rpc('files', { paths: result.filePaths });
      sourceLabel = `${L('text0168')}${result.filePaths.length}${L('text0169')}`;
      return r;
    }).catch((error) => {
      send('project-load', { error: error.message });
      throw error;
    }),
  );
  ipcMain.handle('tool-path', async (_, kind) => {
    if (!['adb', 'hdc'].includes(kind)) throw Error(L('text0218'));
    const r = await dialog.showOpenDialog(win, {
      title: `${L('text0219')}${kind}.exe`,
      properties: ['openFile'],
      filters: [{ name: L('text0220'), extensions: ['exe'] }],
    });
    if (!r.canceled) {
      settings[kind] = r.filePaths[0];
      save();
    }
    return settings;
  });
  let discovery;
  async function findTools(force = false) {
    if (discovery && !force) return discovery;
    discovery = require('./tools.cjs')
      .discoverTools(settings)
      .then((found) => {
        for (const kind of ['adb', 'hdc']) if (found[kind]) settings[kind] = found[kind];
        save();
        return found;
      });
    return discovery;
  }
  ipcMain.handle('discover-tools', () => findTools(true));
  findTools().catch(() => {});
  ipcMain.handle('feedback', () =>
    shell.openExternal('https://github.com/RosesJack/LogCatch/issues/new'),
  );
  ipcMain.handle('processes', async (_, device) => {
    if (
      !device ||
      !['adb', 'hdc'].includes(device.kind) ||
      typeof device.id !== 'string' ||
      device.id.startsWith('-')
    )
      throw Error(L('text0221'));
    const output = await runTool(settings[device.kind], [
      device.kind === 'adb' ? '-s' : '-t',
      device.id,
      'shell',
      'ps',
      '-A',
      '-o',
      'PID,NAME',
    ]);
    return require('./processes.cjs').parseProcesses(output);
  });
  ipcMain.handle('devices', async () => {
    await findTools();
    const results = await Promise.allSettled([
      runTool(settings.adb, ['devices', '-l']),
      runTool(settings.hdc, ['list', 'targets']),
    ]);
    const devices = [],
      errors = [];
    results.forEach((r, i) => {
      const kind = i ? 'hdc' : 'adb';
      if (r.status === 'rejected') {
        errors.push(r.reason.message);
        return;
      }
      for (const raw of r.value.split(/\r?\n/)) {
        const line = raw.trim();
        if (i) {
          if (line && !line.startsWith('[') && !line.includes('Empty'))
            devices.push({ kind, id: line, label: `HarmonyOS NEXT · ${line}` });
        } else {
          const m = line.match(/^(\S+)\s+device(?:\s+(.*))?$/);
          if (m) devices.push({ kind, id: m[1], label: `Android · ${m[1]} ${m[2] || ''}` });
        }
      }
    });
    return { devices, errors };
  });
  ipcMain.handle('start', async (_, device) =>
    inProject(async () => {
      projectCache.update(
        [],
        device?.kind === 'demo'
          ? L('text0222')
          : L('text0223') + (device?.label || device?.id || L('text0224')),
      );
      await findTools();
      await stop();
      await rpc('live');
      captureReason = '';
      captureBaseElapsed = projectCache.meta.captureElapsed || 0;
      const limits = require('./capture-limits.cjs').normalizeLimits(settings.captureLimits);
      const initialReason = require('./capture-limits.cjs').stopReason({
        elapsed: captureBaseElapsed,
        diskBytes: projectDiskBytes(),
        limits,
      });
      if (initialReason) throw Error(initialReason + L('text0225'));
      lastError = '';
      if (device?.kind === 'demo') {
        captureStarted = Date.now();
        sourceLabel = L('text0226');
        let n = 0;
        demo = setInterval(() => {
          if (queue.length > 4000) return;
          for (let i = 0; i < 100; i++) {
            n++;
            const tags = [
              'ActivityManager: activity resumed',
              'Network: request completed in 28ms',
              'RenderThread: frame rendered',
              'error: connection timeout',
              'System: background service running',
            ];
            append(
              `${new Date().toISOString().slice(11, 23)}  ${1200 + (n % 8)}  ${n % 5 === 3 ? 'E' : 'I'}  ${tags[n % 5]}  trace=${n}`,
            );
          }
        }, 100);
        return;
      }
      if (
        !device ||
        !['adb', 'hdc'].includes(device.kind) ||
        typeof device.id !== 'string' ||
        device.id.startsWith('-')
      )
        throw Error(L('text0227'));
      captureStarted = Date.now();
      const child = spawn(
        settings[device.kind],
        device.kind === 'adb'
          ? ['-s', device.id, 'logcat', '-v', 'threadtime']
          : ['-t', device.id, 'hilog'],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
      );
      source = child;
      sourceLabel = device.label;
      const decoder = new LineDecoder((line) => {
        if (source === child) append(line);
      });
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (s) => decoder.push(s));
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (s) => {
        if (source !== child) return;
        lastError = s.slice(-1500);
      });
      child.on('error', (e) => {
        lastError = e.message;
      });
      child.on('close', (code) => {
        decoder.flush();
        if (source === child) {
          source = null;
          sourceLabel = `${L('text0228')}${code})`;
        }
      });
    }),
  );
  ipcMain.handle('stop', () =>
    inProject(async () => {
      await stop();
      await rpc('cancel-files');
    }),
  );
  ipcMain.handle('shortcuts', (_, data) => {
    if (data) {
      if (!data.bindings || typeof data.bindings !== 'object' || Array.isArray(data.bindings))
        throw Error(L('text0229'));
      const values = Object.entries(data.bindings);
      if (
        values.length > 200 ||
        values.some(
          ([key, value]) =>
            !/^[a-z0-9-]+$/.test(key) || typeof value !== 'string' || value.length > 80,
        )
      )
        throw Error(L('text0229'));
      const keys = values.map(([, value]) => value).filter(Boolean);
      if (new Set(keys).size !== keys.length) throw Error(L('text0230'));
      settings.shortcuts = Object.fromEntries(values);
      save();
    }
    return settings.shortcuts || {};
  });
  ipcMain.handle('rule-state', (_, data) => {
    const rules = require('./core.cjs').normalizeRules(data.rules);
    const active = (items) => JSON.stringify(items.filter((r) => !r.disabled));
    if (active(rules) !== active(require('./core.cjs').normalizeRules(settings.rules)))
      throw Error(L('text0231'));
    settings.rules = rules;
    projectCache.meta.query = { ...(projectCache.meta.query || {}), rules };
    projectCache.save();
    save();
    return true;
  });
  ipcMain.handle('rules', async (_, data) =>
    inProject(async () => {
      const { normalizeRules } = require('./core.cjs');
      const rules = normalizeRules(data.rules);
      const options = require('./query.cjs').queryOptions(data);
      require('./query.cjs').validateQuery(rules, !!data.sensitive, options);
      Object.assign(settings, {
        rules,
        mode: data.mode === 'all' ? 'all' : 'any',
        sensitive: !!data.sensitive,
        ...options,
      });
      projectCache.meta.query = {
        rules,
        mode: settings.mode,
        sensitive: settings.sensitive,
        ...options,
      };
      projectCache.save();
      const result = await rpc('rules', settings);
      save();
      return result;
    }),
  );
  ipcMain.handle('cancel-query', () => rpc('cancel-query'));
  // 进程存活不等于窗口可见，通过短时请求/应答确认目标窗口真正显示。
  const windowRequests = new Map();
  const readJson = (file) => {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return null;
    }
  };
  let lastWindowRequest = '';
  const windowTimer = setInterval(() => {
    if (!externalReady || win.isDestroyed()) return;
    const request = readJson(path.join(projectCache.dir, 'window-request.json'));
    if (!request || request.id === lastWindowRequest || Date.now() - request.time > 30000) return;
    lastWindowRequest = request.id;
    try {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      app.focus({ steal: true });
      fs.writeFileSync(
        path.join(projectCache.dir, 'window-response.json'),
        JSON.stringify({ id: request.id, visible: win.isVisible(), pid: process.pid }),
      );
    } catch (error) {
      fs.writeFileSync(
        path.join(projectCache.dir, 'window-response.json'),
        JSON.stringify({ id: request.id, error: error.message }),
      );
    }
  }, 120);
  windowTimer.unref();
  ipcMain.handle('project-open', async (_, data) => {
    const row = (await projectCache.list()).find((row) => row.id === data?.id);
    if (!row || row.id === 'legacy') throw Error(L('text0232'));
    if (row.current) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      return { state: 'current' };
    }
    const request = { id: require('node:crypto').randomUUID(), time: Date.now() };
    const dir = projectCache.directory(row.id);
    fs.writeFileSync(path.join(dir, 'window-request.json'), JSON.stringify(request));
    try {
      if (!row.active) await launchProject([], row.id);
    } catch (error) {
      throw Error(L('text0233') + error.message);
    }
    windowRequests.set(request.id, { project: row.id, time: request.time });
    return { state: 'opening', requestId: request.id };
  });
  ipcMain.handle('project-window-state', (_, data) => {
    const request = windowRequests.get(data?.requestId);
    if (!request) throw Error(L('text0234'));
    const response = readJson(
      path.join(projectCache.directory(request.project), 'window-response.json'),
    );
    if (response?.id === data.requestId) {
      windowRequests.delete(data.requestId);
      return response.visible
        ? { state: 'ready' }
        : { state: 'failed', message: response.error || L('text0235') };
    }
    if (Date.now() - request.time > 15000) {
      windowRequests.delete(data.requestId);
      return {
        state: 'failed',
        message: L('text0236'),
      };
    }
    return { state: 'opening' };
  });
  ipcMain.handle('project-caches', () => projectCache.list());
  function clearProjectCaches(data) {
    return inProject(() => performProjectClear(data));
  }
  async function performProjectClear(data) {
    if (!data?.confirmed) throw Error(L('text0237'));
    const ids = data.ids || [];
    for (const id of ids) {
      if (id === projectCache.id) {
        await stop();
        queue = [];
        while (busy) await new Promise((r) => setTimeout(r, 20));
        let releaseReset;
        resetBarrier = new Promise((resolve) => {
          releaseReset = resolve;
        });
        workerEpoch++;
        for (const task of pending.values()) task.reject(Error(L('text0238')));
        pending.clear();
        try {
          await worker.terminate();
          workerAvailable = false;
          annotationService.clearAll();
          await projectCache.clear(id);
          Object.assign(settings, {
            rules: [],
            mode: 'any',
            sensitive: false,
            regex: false,
            wholeWord: false,
            pid: '',
            level: '',
          });
          projectCache.meta.query = {
            rules: [],
            mode: 'any',
            sensitive: false,
            regex: false,
            wholeWord: false,
            level: '',
          };
          projectCache.save();
          save();
          sourceLabel = L('text0164');
          lastError = '';
          captureReason = '';
          projectCache.meta.captureElapsed = 0;
          startProjectWorker();
        } catch (error) {
          if (!workerAvailable) startProjectWorker();
          throw error;
        } finally {
          resetBarrier = null;
          releaseReset();
        }
        const result = await rpc('rules', settings);
        send('external-files-opened', { ...result, cleared: true });
        notifyChanged();
      } else await projectCache.clear(id);
    }
    return projectCache.list();
  }
  ipcMain.handle('project-cache-clear', (_, data) => clearProjectCaches(data));
  ipcMain.handle('locate', (_, data) =>
    rpc('locate', { ...data, size: settings.pageSizes[data?.filtered ? 'hit' : 'all'] }),
  );
  ipcMain.handle('page', (_, data) =>
    rpc('page', { ...data, size: settings.pageSizes[data?.filtered ? 'hit' : 'all'] }),
  );
  function projectDiskBytes() {
    let bytes = 0;
    for (const entry of fs.readdirSync(projectCache.dir, { withFileTypes: true })) {
      if (entry.isFile()) {
        try {
          bytes += fs.statSync(path.join(projectCache.dir, entry.name)).size;
        } catch {}
      }
    }
    return bytes;
  }
  let lastCaptureCheckpoint = 0;
  const captureTimer = setInterval(() => {
    if (!captureStarted || !(source || demo)) return;
    if (Date.now() - lastCaptureCheckpoint >= 5000) {
      projectCache.meta.captureElapsed = captureBaseElapsed + Date.now() - captureStarted;
      projectCache.save();
      lastCaptureCheckpoint = Date.now();
    }
    const reason = require('./capture-limits.cjs').stopReason({
      elapsed: captureBaseElapsed + Date.now() - captureStarted,
      diskBytes: projectDiskBytes(),
      limits: settings.captureLimits,
    });
    if (reason) {
      captureReason = reason;
      lastError = reason;
      stop();
      notifyChanged();
    }
  }, 500);
  captureTimer.unref();
  ipcMain.handle('capture-limits', (_, value) => {
    if (value) {
      settings.captureLimits = require('./capture-limits.cjs').normalizeLimits(value);
      save();
    }
    return require('./capture-limits.cjs').normalizeLimits(settings.captureLimits);
  });
  ipcMain.handle('preferences', (_, value) => {
    if (value?.language) {
      const language = value.language === 'en' ? 'en' : 'zh-CN';
      if (language !== (settings.language || 'zh-CN')) {
        settings.language = language;
        require('./i18n.cjs').setLanguage(language);
        rpc('language', { language }).catch(() => {});
        save();
        setTimeout(
          () =>
            win.loadFile(path.join(__dirname, language === 'en' ? 'index.en.html' : 'index.html')),
          100,
        );
      }
    }
    if (typeof value?.manualSearch === 'boolean') {
      settings.manualSearch = value.manualSearch;
      save();
    }
    if (value?.queryColor && /^#[0-9a-f]{6}$/i.test(value.queryColor)) {
      settings.queryColor = value.queryColor;
      save();
    }
    return {
      manualSearch: !!settings.manualSearch,
      language: settings.language || 'zh-CN',
      queryColor: settings.queryColor || '#ff0000',
    };
  });
  ipcMain.handle('stats', async () => {
    await storageReady;
    const stats = await rpc('stats');
    return {
      ...stats,
      queued: queue.length + (busy ? 500 : 0),
      running: !!(source || demo),
      source: sourceLabel,
      captureReason,
      captureLimits: require('./capture-limits.cjs').normalizeLimits(settings.captureLimits),
      projectBytes: projectDiskBytes(),
      error: stats.error || lastError,
      memory: Math.round(process.memoryUsage().rss / 1024 / 1024),
    };
  });
  ipcMain.handle('clear', async (_, data) => {
    if (data?.confirmed !== true) throw Error(L('text0239'));
    return clearProjectCaches({ ids: [projectCache.id], confirmed: true });
  });
  let exporting = false;
  ipcMain.handle('export-all', async (_, data) => {
    if (exporting) throw Error(L('text0240'));
    exporting = true;
    try {
      const r = await dialog.showSaveDialog(win, {
        defaultPath: data?.filtered ? 'logcatch-matches-all.log' : 'logcatch-all.log',
      });
      if (r.canceled) return null;
      return await rpc('export-all', { destination: r.filePath, filtered: !!data?.filtered });
    } finally {
      exporting = false;
    }
  });
  ipcMain.handle('export', async (_, rows) => {
    if (!Array.isArray(rows) || rows.length > 20000) throw Error(L('text0241'));
    const r = await dialog.showSaveDialog(win, {
      defaultPath: 'logcatch-page.log',
      filters: [{ name: L('text0242'), extensions: ['log'] }],
    });
    if (!r.canceled)
      await fs.promises.writeFile(r.filePath, rows.map((r) => String(r.text)).join('\r\n'), 'utf8');
    return !r.canceled;
  });
});
app.on('window-all-closed', () => {
  stop();
  projectCache?.close();
  worker?.terminate();
  app.quit();
});
