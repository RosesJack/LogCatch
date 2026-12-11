// 在独立临时索引上对照 JS / 原生扫描；不修改源文件或用户项目缓存。
const fs = require('fs'),
  path = require('path'),
  os = require('os'),
  { FileIndex } = require('../src/files.cjs');
const files = fs
  .readdirSync(process.argv[2] || 'D:/xxxxx/xxxx')
  .filter((n) => fs.statSync(path.join(process.argv[2] || 'D:/xxxxx/xxxx', n)).isFile())
  .slice(0, Number(process.argv[3] || 64))
  .map((n) => path.join(process.argv[2] || 'D:/xxxxx/xxxx', n));
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-native-e2e-'));
  const index = new FileIndex(path.join(dir, 'i.sqlite'));
  try {
    index.start(files, { rules: [], mode: 'any' }, 1);
    while (index.indexing) await new Promise((r) => setTimeout(r, 10));
    if (index.error) throw Error(index.error);
    for (const enabled of ['0', '1', '1', '0']) {
      process.env.LOGCATCH_NATIVE_QUERY = enabled;
      const options = { rules: [{ text: 'Network' }], mode: 'any' };
      index.options = options;
      index.indexing = true;
      index.db.exec('UPDATE lines SET matched=0 WHERE matched=1');
      const t = performance.now();
      await require('../src/file-query-parallel.cjs').scan(index, options, index.generation);
      console.log(
        JSON.stringify({
          native: enabled === '1',
          ms: Math.round(performance.now() - t),
          rows: index.total,
          hits: index.matchedTotal,
        }),
      );
    }
  } finally {
    index.cancel();
    index.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
