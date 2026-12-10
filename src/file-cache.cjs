const L = require('./i18n.cjs').t;
// 验证源文件与完成状态，保存和恢复索引元数据，处理追加、替换和失效缓存。
const fs = require('node:fs'),
  crypto = require('node:crypto');
const key = (options) =>
  JSON.stringify({
    rules: options.rules,
    mode: options.mode,
    sensitive: !!options.sensitive,
    ...require('./query.cjs').queryOptions(options),
  });
async function signature(file, size) {
  const handle = await fs.promises.open(file, 'r');
  try {
    const hash = crypto.createHash('sha256');
    for (const offset of [0, Math.max(0, size - 4096)]) {
      const buffer = Buffer.alloc(Math.min(4096, size - offset));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, offset);
      hash.update(buffer.subarray(0, bytesRead));
    }
    return hash.digest('hex');
  } finally {
    await handle.close();
  }
}
function read(index) {
  try {
    return JSON.parse(
      index.db.prepare('SELECT value FROM cache_state WHERE id=1').get()?.value || 'null',
    );
  } catch {
    return null;
  }
}
function invalidate(index) {
  index.db.exec('DELETE FROM cache_state');
}
async function save(index, generation) {
  if (!index.complete) return;
  const files = [];
  for (const file of index.files) {
    const stat = await fs.promises.stat(file);
    const expected = index.sourceStats?.find((f) => f.file === file);
    if (expected && (expected.size !== stat.size || expected.mtime !== stat.mtimeMs)) return;
    files.push({
      file,
      size: stat.size,
      mtime: stat.mtimeMs,
      ino: String(stat.ino),
      signature: await signature(file, stat.size),
    });
  }
  if (generation !== index.generation || index.indexing) return;
  index.db.prepare('INSERT OR REPLACE INTO cache_state VALUES(1,?)').run(
    JSON.stringify({
      version: 1,
      files,
      total: index.total,
      matchedTotal: index.matchedTotal,
      query: key(index.options),
    }),
  );
}
async function restore(index, paths, generation) {
  const cached = read(index);
  if (
    !cached ||
    cached.version !== 1 ||
    paths.length !== cached.files.length ||
    paths.some((p) => !cached.files.some((f) => f.file === p))
  )
    return false;
  // 兼容旧版本：校验每个文件的末行确实到达文件尾，拒绝被误标为完整的中断索引。
  const tail = index.db.prepare(
    'SELECT offset,length FROM lines WHERE file=? ORDER BY offset DESC LIMIT 1',
  );
  for (let i = 0; i < cached.files.length; i++) {
    const size = cached.files[i].size;
    const row = tail.get(i);
    if (size && (!row || row.offset + row.length < size - 1 || row.offset + row.length > size))
      return false;
  }
  let changed = -1,
    appendOnly = true;
  for (let i = 0; i < cached.files.length; i++) {
    const old = cached.files[i],
      stat = await fs.promises.stat(old.file);
    if (!stat.isFile()) throw Error(L('text0143'));
    if (stat.size !== old.size || stat.mtimeMs !== old.mtime || String(stat.ino) !== old.ino) {
      if (changed < 0) changed = i;
      if (
        stat.size < old.size ||
        String(stat.ino) !== old.ino ||
        (await signature(old.file, old.size)) !== old.signature
      )
        appendOnly = false;
    }
  }
  if (generation !== index.generation) return true;
  index.files = cached.files.map((f) => f.file);
  index.sourceStats = cached.files;
  index.total = cached.total;
  index.matchedTotal = cached.matchedTotal;
  index.bytes = cached.files.reduce((n, f) => n + f.size, 0);
  index.progress = index.bytes;
  if (changed < 0) {
    index.indexing = false;
    index.scanning = false;
    index.complete = true;
    index.cacheReuse = L('text0144');
    if (cached.query !== key(index.options)) index.configure(index.options, index.revision);
    else index.onStateChange?.();
    return true;
  }
  if (!appendOnly) return false;
  index.pendingQuery = cached.query !== key(index.options);
  // Rebuild only the changed file's final row and the following suffix, retaining prefix IDs.
  const last = index.db
    .prepare('SELECT * FROM lines WHERE file=? ORDER BY id DESC LIMIT 1')
    .get(changed);
  const cutoff =
    last?.id ||
    index.db
      .prepare('SELECT coalesce(min(id),? ) id FROM lines WHERE file>=?')
      .get(index.total + 1, changed).id;
  invalidate(index);
  index.db.prepare('DELETE FROM lines WHERE id>=?').run(cutoff);
  const counts = index.db.prepare('SELECT count(*) n,coalesce(sum(matched),0) m FROM lines').get();
  index.total = Number(counts.n);
  index.matchedTotal = Number(counts.m);
  index.resume = { file: changed, offset: last?.offset || 0, files: cached.files };
  index.cacheReuse = L('text0145');
  return false;
}
module.exports = { key, signature, read, invalidate, save, restore };
