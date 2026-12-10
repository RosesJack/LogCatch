// 扫描工作线程：按固定条件匹配文件，以确认机制限制在途命中结果内存。
const { parentPort, workerData } = require('node:worker_threads'),
  { compileMatcher } = require('./core.cjs');
require('./i18n.cjs').setLanguage(workerData.language);
(async () => {
  const matcher = compileMatcher(
    workerData.options.rules,
    workerData.options.mode,
    workerData.options.sensitive,
    workerData.options,
  );
  let count = 0,
    hits = [],
    last = 0;
  async function flush() {
    const buffer = Float64Array.from(hits);
    hits = [];
    const ready = new Promise((resolve) => parentPort.once('message', resolve));
    parentPort.postMessage({ count, ids: buffer }, [buffer.buffer]);
    await ready;
    last = count;
  }
  for await (const texts of require('./file-query.cjs').batches(workerData.file)) {
    for (const text of texts) {
      count++;
      if (matcher(text)) hits.push(workerData.base + count - 1);
    }
    if (count - last >= 20000) await flush();
  }
  await flush();
  parentPort.postMessage({ done: true, count });
})().catch((error) => {
  parentPort.postMessage({ error: error.message });
});
