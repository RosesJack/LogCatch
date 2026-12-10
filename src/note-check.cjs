const L = require('./i18n.cjs').t;
// 后台检查标注对应的日志行是否存在，并更新可解析的上下文。
async function checkNotes({
  db,
  files,
  fileMode,
  entries,
  includeUnknown,
  revision,
  currentRevision,
}) {
  const hash = require('./row-key.cjs'),
    missing = [],
    resolved = {},
    unknown = new Set();
  const read = (row) =>
    fileMode ? { ...row, file: files.files[row.file], text: files.text(row) } : row;
  const lookup = db.prepare(
    fileMode
      ? 'SELECT * FROM lines WHERE file=? AND offset=?'
      : 'SELECT id,text FROM logs WHERE id=?',
  );
  for (let i = 0; i < entries.length; i++) {
    if (currentRevision() !== revision) throw Error(L('text0246'));
    const [key, context] = entries[i];
    if (!context) {
      if (includeUnknown) unknown.add(key);
      continue;
    }
    if (fileMode ? !context.file || !files.files.includes(context.file) : !!context.file) continue;
    let raw;
    try {
      raw = fileMode
        ? lookup.get(files.files.indexOf(context.file), context.offset)
        : lookup.get(context.id);
      if (!raw || hash(read(raw)) !== key) missing.push(key);
    } catch {
      missing.push(key);
    }
    if (i % 200 === 199) await new Promise(setImmediate);
  }
  if (unknown.size) {
    let cursor = 0;
    for (;;) {
      if (currentRevision() !== revision) throw Error(L('text0246'));
      const rows = db
        .prepare(`SELECT * FROM ${fileMode ? 'lines' : 'logs'} WHERE id>? ORDER BY id LIMIT 500`)
        .all(cursor);
      if (!rows.length) break;
      for (const raw of rows) {
        const row = read(raw),
          key = hash(row);
        if (unknown.delete(key)) resolved[key] = row;
      }
      if (!unknown.size) break;
      cursor = rows.at(-1).id;
      await new Promise(setImmediate);
    }
    missing.push(...unknown);
  }
  return { missing, resolved };
}
module.exports = { checkNotes };
