// 安全预加载桥：向隔离渲染层暴露允许的 IPC 接口和只读事件订阅。
const { contextBridge, ipcRenderer } = require('electron');
const api = { initialTheme: ipcRenderer.sendSync('theme-bootstrap') };
for (const name of [
  'feedback',
  'processes',
  'shortcuts',
  'rule-state',
  'search-history',
  'project-window-state',
  'project-open',
  'cancel-query',
  'project-caches',
  'project-cache-clear',
  'annotation-list',
  'annotation-jump',
  'annotation-style',
  'theme-share',
  'annotations',
  'theme',
  'find-page',
  'find-global',
  'find-cancel',
  'capture-limits',
  'preferences',
  'update-cancel',
  'update-info',
  'update-check',
  'update-download',
  'update-release',
  'update-run',
  'favorites-share',
  'clear-range',
  'page-limits',
  'export-all',
  'discover-tools',
  'display',
  'locate',
  'page-size',
  'favorites',
  'copy-text',
  'settings',
  'tool-path',
  'devices',
  'start',
  'stop',
  'rules',
  'page',
  'stats',
  'clear',
  'export',
  'fullscreen',
  'open-files',
])
  api[name] = (data) => ipcRenderer.invoke(name, data);
api.uiReady = () => ipcRenderer.send('ui-ready');
api.onQueryState = (fn) => ipcRenderer.on('query-state', (_, data) => fn(data));
api.onExportProgress = (fn) => ipcRenderer.on('export-progress', (_, data) => fn(data));
api.onUpdateState = (fn) => ipcRenderer.on('update-state', (_, data) => fn(data));
api.onUpdateReminder = (fn) => ipcRenderer.on('update-reminder', (_, data) => fn(data));
api.onAnnotationsChanged = (fn) => ipcRenderer.on('annotations-changed', () => fn());
api.onExternalFiles = (fn) => ipcRenderer.on('external-files-opened', (_, data) => fn(data));
api.onChanged = (fn) => ipcRenderer.on('changed', () => fn());
api.onFullscreen = (fn) => ipcRenderer.on('fullscreen', (_, value) => fn(value));
api.onHits = (fn) => {
  const listener = (_, data) => fn(data);
  ipcRenderer.on('hits', listener);
  return () => ipcRenderer.removeListener('hits', listener);
};
api.onProjectLoad = (fn) => ipcRenderer.on('project-load', (_, data) => fn(data));
contextBridge.exposeInMainWorld('logcatch', api);
