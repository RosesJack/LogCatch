const L = require('./i18n.cjs').t;
// 主进程阅读服务：标注持久化、主题分享、页内查找及标注定位 IPC。
const fs = require('node:fs');
const path = require('node:path');
function register({ dataDir, ipcMain, dialog, win, app, settings, save, rpc, openNote }) {
  const file = path.join(dataDir || app.getPath('userData'), 'annotations.json');
  let notes = {};
  try {
    notes = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {}
  const contextFile = path.join(dataDir || app.getPath('userData'), 'annotation-contexts.json');
  let contexts = {};
  try {
    contexts = JSON.parse(fs.readFileSync(contextFile, 'utf8'));
  } catch {}
  ipcMain.handle('annotation-list', () => ({ notes, contexts }));
  let jumpGeneration = 0;
  ipcMain.handle('annotation-jump', async (_, data) => {
    const generation = ++jumpGeneration;
    await rpc('note-resolve-cancel');
    const check = () => {
      if (generation !== jumpGeneration) throw Error(L('text0247'));
    };
    check();
    if (!notes[data?.key]) throw Error(L('text0262'));
    const context = contexts[data.key];
    const stats = await rpc('stats');
    check();
    if (context?.file && !stats.files?.includes(context.file)) {
      await fs.promises.access(context.file);
      check();
      const result = await openNote(context.file);
      check();
      return { opened: true, ...result };
    }
    const row = await rpc('note-resolve', { key: data.key, context });
    check();
    if (row.pending) return { pending: true };
    contexts[data.key] = row;
    fs.writeFileSync(contextFile, JSON.stringify(contexts));
    return { row };
  });
  const styleFile = path.join(dataDir || app.getPath('userData'), 'annotation-styles.json');
  let styles = {};
  try {
    styles = JSON.parse(fs.readFileSync(styleFile, 'utf8'));
  } catch {}
  ipcMain.handle('annotation-style', (_, data) => {
    if (!data)
      return {
        __default: settings.annotationDefault || {
          dotColor: '#ff0000',
          lineColor: '#ff0000',
          bubbleBorderColor: '#ff0000',
        },
        ...styles,
      };
    if (!/^[a-f0-9]{64}$/.test(data.key)) throw Error(L('text0263'));
    if (data.reset) delete styles[data.key];
    else {
      if (!styles[data.key] && Object.keys(styles).length >= 10000) throw Error(L('text0264'));
      styles[data.key] = require('./annotation-style.cjs').normalizeStyle(data.value);
      const { dx, dy, pointDx, ...appearance } = styles[data.key];
      settings.annotationDefault = appearance;
      save();
    }
    fs.writeFileSync(styleFile, JSON.stringify(styles));
    return styles;
  });
  function persist() {
    fs.writeFileSync(file, JSON.stringify(notes));
    fs.writeFileSync(contextFile, JSON.stringify(contexts));
    fs.writeFileSync(styleFile, JSON.stringify(styles));
  }
  function removed(keys) {
    let changed = false;
    for (const key of keys) {
      if (key in notes || key in contexts || key in styles) changed = true;
      delete notes[key];
      delete contexts[key];
      delete styles[key];
    }
    if (changed) {
      persist();
      if (!win.isDestroyed()) win.webContents.send('annotations-changed');
    }
    return changed;
  }
  let checking = null;
  function prune(includeUnknown = false) {
    if (checking) return checking.then(() => (includeUnknown ? prune(true) : undefined));
    if (!Object.keys(notes).length) return Promise.resolve();
    checking = (async () => {
      const snapshot = Object.keys(notes),
        result = await rpc('note-check', {
          entries: snapshot.map((key) => [key, contexts[key] || null]),
          includeUnknown,
        });
      if (result.deferred) return;
      for (const [key, row] of Object.entries(result.resolved || {}))
        if (notes[key]) contexts[key] = row;
      removed(result.missing || []);
      if (Object.keys(result.resolved || {}).length) persist();
    })().finally(() => {
      checking = null;
    });
    return checking;
  }
  const timer = setInterval(() => prune().catch(() => {}), 2000);
  timer.unref();
  ipcMain.handle('annotations', (_, data) => {
    if (!data) return notes;
    if (
      !/^[a-f0-9]{64}$/.test(data.key) ||
      typeof data.text !== 'string' ||
      data.text.length > 2000
    )
      throw Error(L('text0265'));
    if (data.text.trim()) {
      if (!notes[data.key] && Object.keys(notes).length >= 10000) throw Error(L('text0266'));
      if (!notes[data.key])
        styles[data.key] = require('./annotation-style.cjs').normalizeStyle({
          line: 'straight',
          dx: null,
          dy: null,
          ...(settings.annotationDefault || {
            dotColor: '#ff0000',
            lineColor: '#ff0000',
            bubbleBorderColor: '#ff0000',
          }),
        });
      notes[data.key] = data.text.trim();
      if (
        data.row &&
        typeof data.row.text === 'string' &&
        data.row.text.length <= 20000 &&
        require('./row-key.cjs')(data.row) === data.key
      ) {
        contexts[data.key] = {
          id: data.row.id,
          file: data.row.file,
          offset: data.row.offset,
          text: data.row.text,
        };
        fs.writeFileSync(contextFile, JSON.stringify(contexts));
      }
    } else removed([data.key]);
    fs.writeFileSync(file, JSON.stringify(notes));
    return notes;
  });
  ipcMain.handle('theme-share', async (_, data) => {
    if (data?.type === 'export') {
      const r = await dialog.showSaveDialog(win, { defaultPath: 'logcatch-theme.json' });
      if (r.canceled) return null;
      const target = path.resolve(r.filePath).toLowerCase();
      if (
        [file, path.join(app.getPath('userData'), 'settings.json')].some(
          (p) => path.resolve(p).toLowerCase() === target,
        )
      )
        throw Error(L('text0267'));
      await fs.promises.writeFile(
        r.filePath,
        JSON.stringify(
          {
            format: 'LogCatchTheme',
            version: 1,
            theme: require('./theme.cjs').normalizeTheme(settings.theme),
          },
          null,
          2,
        ),
      );
      return true;
    }
    if (data?.type !== 'import') throw Error(L('text0198'));
    const r = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: L('text0268'), extensions: ['json'] }],
    });
    if (r.canceled) return null;
    if ((await fs.promises.stat(r.filePaths[0])).size > 1048576) throw Error(L('text0269'));
    const parsed = JSON.parse(
      (await fs.promises.readFile(r.filePaths[0], 'utf8')).replace(/^\uFEFF/, ''),
    );
    if (
      parsed.format !== 'LogCatchTheme' ||
      parsed.version !== 1 ||
      !parsed.theme ||
      typeof parsed.theme !== 'object' ||
      Array.isArray(parsed.theme)
    )
      throw Error(L('text0270'));
    settings.theme = require('./theme.cjs').normalizeTheme(parsed.theme);
    save();
    return { ...settings.theme, palette: require('./theme.cjs').palette(settings.theme) };
  });
  return {
    prune,
    clearAll: () => {
      notes = {};
      styles = {};
      contexts = {};
      persist();
      if (!win.isDestroyed()) win.webContents.send('annotations-changed');
      return true;
    },
  };
}
module.exports = { register };
