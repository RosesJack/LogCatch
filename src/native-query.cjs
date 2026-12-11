// 原生扫描进程适配为现有 Worker 消息协议；批次背压、取消及进程退出统一管理。
const fs = require('node:fs'),
  path = require('node:path'),
  { spawn } = require('node:child_process'),
  { EventEmitter } = require('node:events'),
  readline = require('node:readline');
const { compileMatcher, MAX_LINE } = require('./core.cjs');
function executable() {
  // Worker 不保证提供 Electron 的 resourcesPath；ASAR 内路径仍可定位同级原生资源。
  if (__dirname.includes('app.asar')) return path.resolve(__dirname, '../../LogCatch.Query.exe');
  return process.resourcesPath && !process.defaultApp
    ? path.join(process.resourcesPath, 'LogCatch.Query.exe')
    : path.resolve(__dirname, '../dist/native/LogCatch.Query.exe');
}
function supported(options) {
  return (
    process.platform === 'win32' &&
    process.env.LOGCATCH_NATIVE_QUERY !== '0' &&
    !options.regex &&
    !options.wholeWord &&
    !options.level &&
    !options.pid &&
    options.rules?.some((r) => !r.disabled) &&
    options.rules
      .filter((r) => !r.disabled)
      .every((r) => r.text && /^[\x00-\x7f]+$/.test(r.text)) &&
    fs.existsSync(executable())
  );
}
function create(task) {
  const { options } = task,
    rules = options.rules.filter((r) => !r.disabled),
    emitter = new EventEmitter();
  const args = [
    task.file,
    options.sensitive ? '1' : '0',
    ...rules.map(
      (r) =>
        ((r.join || options.mode) === 'all' ? 'A' : 'O') +
        (r.negate ? '!' : '+') +
        Buffer.from(options.sensitive ? r.text : r.text.toLowerCase()).toString('hex'),
    ),
  ];
  const child = spawn(executable(), args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let ids = [],
    finished = false,
    stopped = false;
  const matcher = compileMatcher(options.rules, options.mode, options.sensitive, options);
  const stream = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  stream.on('line', (line) => {
    if (stopped) return;
    const [kind, number, bytes, raw] = line.split('\t');
    const count = Number(number);
    if (kind === 'H') {
      for (const id of number.split(',')) if (id) ids.push(task.base + Number(id) - 1);
    } else if (kind === 'V') {
      let text = Buffer.from(raw, 'hex')
        .toString('utf8')
        .replace(/^\uFEFF/, '')
        .replace(/\r$/, '');
      if (text.length > MAX_LINE || Number(bytes) > MAX_LINE * 4)
        text = text.slice(0, MAX_LINE) + require('./i18n.cjs').t('text0124');
      if (matcher(text)) ids.push(task.base + count - 1);
    } else if (kind === 'P') {
      const buffer = Float64Array.from(ids.sort((a, b) => a - b));
      ids = [];
      emitter.emit('message', { count, ids: buffer });
    } else if (kind === 'D') {
      finished = true;
      emitter.emit('message', { done: true, count });
    }
  });
  // stderr 必须消费，避免子进程意外输出阻塞；错误不携带用户日志内容。
  child.stderr.resume();
  child.stdin.on('error', (error) => {
    if (!stopped) emitter.emit('error', error);
  });
  child.on('error', (error) => emitter.emit('error', error));
  child.on('exit', (code) => {
    stream.close();
    emitter.emit('exit', finished ? 0 : code || 1);
  });
  emitter.postMessage = () => {
    if (!stopped && !child.stdin.destroyed) child.stdin.write('next\n');
  };
  emitter.terminate = () => {
    stopped = true;
    stream.close();
    child.stdin.destroy();
    child.kill();
    return Promise.resolve();
  };
  return emitter;
}
module.exports = { supported, create, executable };
