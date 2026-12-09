// 中文说明：按原始行号、最早/最新和命中方向计算定位目标与页码。
function locate(db, table, msg, size, revision) {
  const id = Number(msg.line || 0);
  if (!Number.isSafeInteger(id) || id < 0) throw Error('请输入有效的原始行号');
  let row;
  if (msg.edge === 'oldest') row = db.prepare(`SELECT id FROM ${table} ORDER BY id LIMIT 1`).get();
  else if (msg.direction === 'next' || msg.direction === 'prev') {
    const next = msg.direction === 'next';
    row = db
      .prepare(
        `SELECT id FROM ${table} WHERE matched=1 AND id ${next ? '>' : '<'} ? ORDER BY id ${next ? 'ASC' : 'DESC'} LIMIT 1`,
      )
      .get(id);
  } else row = db.prepare(`SELECT id FROM ${table} WHERE id=?`).get(id);
  if (!row)
    throw Error(
      msg.direction
        ? '这个方向没有更多命中日志'
        : '找不到该行，可能已被轮转清理，或文件尚未索引到这里',
    );
  const rank = Number(db.prepare(`SELECT count(*) n FROM ${table} WHERE id<?`).get(row.id).n);
  return { id: row.id, page: Math.floor(rank / size) + 1, revision };
}
module.exports = { locate };
