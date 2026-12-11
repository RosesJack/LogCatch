const L = require('./i18n.cjs').t;
// 多文件并行查询协调器：限制工作线程数，汇总进度并统一写入命中索引。
const { Worker } = require('node:worker_threads'),
  os = require('node:os');
async function scan(index, options, generation) {
  index.db.exec('UPDATE lines SET matched=0 WHERE matched=1');
  index.matchedTotal = 0;
  index.queryProcessed = 0;
  const tasks = index.files.map((file, n) => ({
    file,
    base: Number(
      index.db.prepare('SELECT id FROM lines WHERE file=? ORDER BY offset LIMIT 1').get(n)?.id || 0,
    ),
  }));
  const workers = new Set();
  index.queryWorkers = workers;
  let cursor = 0;
  const progress = new Map();
  async function run() {
    while (cursor < tasks.length && generation === index.generation) {
      const task = tasks[cursor++];
      await new Promise((resolve, reject) => {
        const native = require('./native-query.cjs');
        const worker = native.supported(options)
          ? native.create({ ...task, options })
          : new Worker(require.resolve('./file-query-worker.cjs'), {
              workerData: { ...task, options, language: require('./i18n.cjs').language() },
            });
        workers.add(worker);
        let done = false;
        worker.on('message', (message) => {
          if (generation !== index.generation) {
            worker.terminate();
            return;
          }
          if (message.error) {
            reject(Error(message.error));
            worker.terminate();
            return;
          }
          if (message.done) {
            done = true;
            worker.terminate();
            resolve();
            return;
          }
          try {
            const ids = message.ids;
            index.db.exec('BEGIN');
            try {
              for (let at = 0; at < ids.length; at += 512) {
                const batch = Array.from(ids.subarray(at, at + 512));
                index.db
                  .prepare(
                    'UPDATE lines SET matched=1 WHERE id IN (' +
                      batch.map(() => '?').join(',') +
                      ')',
                  )
                  .run(...batch);
              }
              index.db.exec('COMMIT');
            } catch (error) {
              index.db.exec('ROLLBACK');
              throw error;
            }
            index.matchedTotal += ids.length;
            progress.set(task.file, message.count);
            index.queryProcessed = [...progress.values()].reduce((a, b) => a + b, 0);
            worker.postMessage('next');
          } catch (error) {
            reject(error);
            worker.terminate();
          }
        });
        worker.on('error', reject);
        worker.on('exit', (code) => {
          workers.delete(worker);
          if (!done) {
            if (generation !== index.generation) resolve();
            else reject(Error(L('text0146') + code));
          }
        });
      });
    }
  }
  try {
    await Promise.all(
      Array.from({ length: Math.min(2, tasks.length, os.availableParallelism?.() || 2) }, run),
    );
    if (generation !== index.generation) return;
    if (index.queryProcessed !== index.total) throw Error(L('text0147'));
    index.indexing = false;
    await require('./file-cache.cjs').save(index, generation);
    index.onStateChange?.();
  } finally {
    for (const worker of workers) await worker.terminate();
    if (index.queryWorkers === workers) index.queryWorkers = null;
  }
}
module.exports = { scan };
