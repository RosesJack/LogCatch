const L = require('./i18n.cjs').t;
// 按行 ID、当前页或页范围删除日志缓存的数据库操作。
function clearRange(db, table, msg) {
  const filtered = !!msg.filtered,
    where = filtered ? 'WHERE matched=1' : '';
  const count = db.prepare(`SELECT count(*) n FROM ${table} ${where}`).get().n;
  let offset = 0,
    limit = count;
  if (msg.scope === 'range') {
    const x = Number(msg.from),
      y = Number(msg.to);
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 1 || y < x)
      throw Error(L('text0090'));
    offset = (x - 1) * msg.size;
    limit = (y - x + 1) * msg.size;
  } else if (!['window', 'current'].includes(msg.scope)) throw Error(L('text0091'));
  db.exec('BEGIN');
  try {
    db.exec(
      'DROP TABLE IF EXISTS temp.clear_ids;CREATE TEMP TABLE clear_ids(id INTEGER PRIMARY KEY)',
    );
    if (msg.scope === 'current') {
      const insert = db.prepare('INSERT OR IGNORE INTO clear_ids VALUES(?)');
      if (!Array.isArray(msg.ids) || msg.ids.length > 20000) throw Error(L('text0092'));
      for (const id of msg.ids) if (Number.isSafeInteger(id)) insert.run(id);
    } else
      db.prepare(
        `INSERT INTO clear_ids SELECT id FROM ${table} ${where} ORDER BY id LIMIT ? OFFSET ?`,
      ).run(limit, offset);
    const deleted = db
      .prepare(`DELETE FROM ${table} WHERE id IN (SELECT id FROM clear_ids)`)
      .run().changes;
    db.exec('DROP TABLE clear_ids;COMMIT');
    return Number(deleted);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
module.exports = { clearRange };
