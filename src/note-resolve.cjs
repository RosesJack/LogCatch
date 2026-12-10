const L = require('./i18n.cjs').t;
// 根据行标识及文件上下文恢复标注位置，支持取消过时定位。
async function resolveNote({
  db,
  files,
  fileMode,
  key,
  context,
  revision,
  currentRevision,
  cancelled = () => false,
}) {
  const table = fileMode ? 'lines' : 'logs',
    hash = require('./row-key.cjs');
  function read(row) {
    return fileMode ? { ...row, file: files.files[row.file], text: files.text(row) } : row;
  }
  if (cancelled()) throw Error(L('text0247'));
  if (context) {
    const raw = fileMode
      ? db
          .prepare('SELECT * FROM lines WHERE file=? AND offset=?')
          .get(files.files.indexOf(context.file), context.offset)
      : db.prepare('SELECT id,text FROM logs WHERE id=?').get(context.id);
    if (raw) {
      const row = read(raw);
      if (hash(row) === key) return row;
    }
  }
  let cursor = 0;
  for (;;) {
    if (cancelled()) throw Error(L('text0247'));
    if (currentRevision() !== revision) throw Error(L('text0248'));
    const rows = db.prepare(`SELECT * FROM ${table} WHERE id>? ORDER BY id LIMIT 500`).all(cursor);
    if (!rows.length) break;
    for (const raw of rows) {
      const row = read(raw);
      if (hash(row) === key) return row;
    }
    cursor = rows.at(-1).id;
    await new Promise(setImmediate);
  }
  throw Error(L('text0249'));
}
module.exports = { resolveNote };
