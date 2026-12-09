// 中文说明：对指定文件列表测量首次索引、查询耗时及进程峰值内存。
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  { FileIndex } = require('../src/files.cjs');
(async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-perf-')),
    i = new FileIndex(path.join(d, 'index.sqlite'));
  let peak = 0;
  const sample = setInterval(() => {
    peak = Math.max(peak, process.memoryUsage().rss);
  }, 50);
  try {
    const files = process.argv.slice(2);
    let t = performance.now();
    i.start(files, { rules: [], mode: 'any' }, 1);
    while (i.indexing) await new Promise((r) => setTimeout(r, 20));
    if (i.error) throw Error(i.error);
    console.log('LOAD', Math.round(performance.now() - t), 'ms', i.total, 'rows');
    t = performance.now();
    i.configure({ rules: [{ text: 'error' }], mode: 'any' }, 2);
    while (i.indexing) await new Promise((r) => setTimeout(r, 20));
    if (i.error) throw Error(i.error);
    console.log('QUERY', Math.round(performance.now() - t), 'ms', i.matchedTotal, 'hits');
    console.log('PEAK_RSS_MIB', Math.round(peak / 1048576));
  } finally {
    clearInterval(sample);
    i.cancel();
    i.db.close();
    fs.rmSync(d, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
