const L = require('./i18n.cjs').t;
// 按原始行号、最早/最新和命中方向计算定位目标与页码。
function locate(db, table, msg, size, revision) {
  const id = Number(msg.line || 0);
  if (!Number.isSafeInteger(id) || id < 0) throw Error(L('text0243'));
  let row;
  const filter = msg.filtered ? ' AND matched=1' : '';
  if (msg.edge === 'oldest')
    row = db
      .prepare(
        `SELECT id FROM ${table} ${msg.filtered ? 'WHERE matched=1' : ''} ORDER BY id LIMIT 1`,
      )
      .get();
  else if (msg.direction === 'next' || msg.direction === 'prev') {
    const next = msg.direction === 'next';
    row = db
      .prepare(
        `SELECT id FROM ${table} WHERE matched=1 AND id ${next ? '>' : '<'} ? ORDER BY id ${next ? 'ASC' : 'DESC'} LIMIT 1`,
      )
      .get(id);
  } else row = db.prepare(`SELECT id FROM ${table} WHERE id=?${filter}`).get(id);
  if (!row) throw Error(msg.direction ? L('text0244') : L('text0245'));
  const rank = Number(
    db.prepare(`SELECT count(*) n FROM ${table} WHERE id<?${filter}`).get(row.id).n,
  );
  return { id: row.id, page: Math.floor(rank / size) + 1, revision };
}
module.exports = { locate };
