const L = require('./i18n.cjs').t;
// 单线程流式分批查询；每代固定匹配器，批次之间让出执行权以便取消。
// Capture immutable matcher options for each generation; batches bound cancellation latency.
const fs = require('node:fs');
const { MAX_LINE } = require('./core.cjs');
const EMPTY = Buffer.alloc(0);
async function* batches(file) {
  let rows = [];
  let carry = EMPTY,
    length = 0;
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1024 * 1024 })) {
    let start = 0;
    for (let end = chunk.indexOf(10); end !== -1; end = chunk.indexOf(10, start)) {
      const piece = chunk.subarray(start, end),
        bytes = length + piece.length;
      const buffer = length
        ? Buffer.concat([carry, piece.subarray(0, Math.max(0, MAX_LINE * 4 - carry.length))])
        : piece.subarray(0, MAX_LINE * 4);
      let text = buffer
        .toString('utf8')
        .replace(/^\uFEFF/, '')
        .replace(/\r$/, '');
      if (text.length > MAX_LINE || bytes > MAX_LINE * 4)
        text = text.slice(0, MAX_LINE) + L('text0124');
      rows.push(text);
      if (rows.length >= 4000) {
        yield rows;
        rows = [];
      }
      carry = EMPTY;
      length = 0;
      start = end + 1;
    }
    const tail = chunk.subarray(start);
    if (tail.length) {
      carry = Buffer.concat([carry, tail.subarray(0, Math.max(0, MAX_LINE * 4 - carry.length))]);
      length += tail.length;
    }
  }
  if (length) {
    let text = carry
      .toString('utf8')
      .replace(/^\uFEFF/, '')
      .replace(/\r$/, '');
    if (text.length > MAX_LINE || length > MAX_LINE * 4)
      text = text.slice(0, MAX_LINE) + L('text0124');
    rows.push(text);
  }
  if (rows.length) yield rows;
}
async function* lines(file) {
  for await (const batch of batches(file)) for (const text of batch) yield text;
}
async function scan(index, options, generation) {
  index.db.exec('UPDATE lines SET matched=0 WHERE matched=1');
  index.matchedTotal = 0;
  const matcher = require('./core.cjs').compileMatcher(
    options.rules,
    options.mode,
    options.sensitive,
    options,
  );
  let id = 0,
    batch = [];
  const flush = () => {
    if (!batch.length) return;
    index.db
      .prepare('UPDATE lines SET matched=1 WHERE id IN (' + batch.map(() => '?').join(',') + ')')
      .run(...batch);
    index.matchedTotal += batch.length;
    batch = [];
  };
  for (const file of index.files) {
    for await (const texts of batches(file)) {
      if (generation !== index.generation) return;
      for (const text of texts) {
        if (matcher(text)) batch.push(id + 1);
        id++;
        if (batch.length >= 512) flush();
      }
      flush();
      index.queryProcessed = id;
      await new Promise(setImmediate);
    }
  }
  if (generation !== index.generation) return;
  flush();
  if (id !== index.total) throw Error(L('text0147'));
  index.queryProcessed = id;
  index.indexing = false;
  await require('./file-cache.cjs').save(index, generation);
  index.onStateChange?.();
}
module.exports = { lines, batches, scan };
