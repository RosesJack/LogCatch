const L = require('./i18n.cjs').t;
// 全项目只读查找：按游标向两侧分批扫描索引，不把整个文件内容载入内存。
const { occurrences } = require('./find.cjs');
async function findNearest({
  db,
  files,
  fileMode,
  query,
  options = {},
  anchor = 0,
  offset = 0,
  direction = 1,
  filtered = false,
  isIndexing = () => false,
  cancelled = () => false,
}) {
  if (typeof query !== 'string' || !query || query.length > 200) throw Error(L('text0152'));
  const table = fileMode ? 'lines' : 'logs';
  const condition = filtered ? 'matched=1 AND ' : '';
  const next = direction >= 0;
  const read = db.prepare(
    `SELECT * FROM ${table} WHERE ${condition}id ${next ? '>=' : '<='} ? ORDER BY id ${next ? 'ASC' : 'DESC'} LIMIT 512`,
  );
  const readEdge = () =>
    db
      .prepare(
        `SELECT id FROM ${table} ${filtered ? 'WHERE matched=1' : ''} ORDER BY id ${next ? 'ASC' : 'DESC'} LIMIT 1`,
      )
      .get()?.id;
  let edge = readEdge();
  while (edge === undefined && ((fileMode && files.scanning) || (filtered && isIndexing()))) {
    if (cancelled()) throw Error(L('text0153'));
    await new Promise((resolve) => setTimeout(resolve, 30));
    edge = readEdge();
  }
  if (fileMode && files.error) throw Error(files.error);
  if (edge === undefined) return { match: null, searchedAllPages: true };
  let whitespaceMismatch = false;
  const checkSpaces = !options.regex && /[ \t]/.test(query);
  const normalizedQuery = query.replace(/[ \t]+/g, ' ');
  const spaceAnchor = normalizedQuery
    .split(' ')
    .reduce((longest, term) => (term.length > longest.length ? term : longest), '');
  const foldedAnchor = options.sensitive ? spaceAnchor : spaceAnchor.toLowerCase();
  async function scan(start, wrapped) {
    let cursor = start;
    for (;;) {
      if (cancelled()) throw Error(L('text0153'));
      const rows = read.all(cursor);
      if (!rows.length) {
        if (next && !wrapped && fileMode && files.scanning) {
          await new Promise((resolve) => setTimeout(resolve, 30));
          continue;
        }
        return null;
      }
      for (const row of rows) {
        if (wrapped && (next ? row.id > anchor : row.id < anchor)) return null;
        const text = fileMode ? files.text(row) : row.text;
        // 只提示空白差异，不放宽精确查找，也不修改返回的原文字符位置。
        if (
          checkSpaces &&
          !whitespaceMismatch &&
          (options.sensitive ? text : text.toLowerCase()).includes(foldedAnchor) &&
          (text.includes(' ') || text.includes('\t'))
        ) {
          whitespaceMismatch = !occurrences(
            text.replace(/[ \t]+/g, ' '),
            normalizedQuery,
            options,
          ).next().done;
        }
        let range;
        for (const candidate of occurrences(text, query, options)) {
          if (!(
            wrapped ||
            row.id !== anchor ||
            (next ? candidate.start >= offset : candidate.start < offset)
          ))
            continue;
          range = candidate;
          if (next) break;
        }
        if (range) return { id: row.id, ...range };
      }
      cursor = rows.at(-1).id + (next ? 1 : -1);
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  for (;;) {
    const rebuilding = filtered && isIndexing();
    const match = (await scan(anchor || edge, false)) || (await scan(readEdge(), true));
    if (match) return { match };
    if (fileMode && files.error) throw Error(files.error);
    if (!filtered || (!rebuilding && !isIndexing()))
      return { match: null, searchedAllPages: true, whitespaceMismatch };
    // 结果重建时，已经过的行可能稍后才命中；等待完成后再完整遍历，避免过早报零。
    while (isIndexing()) {
      if (cancelled()) throw Error(L('text0153'));
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    edge = readEdge();
    if (edge === undefined) return { match: null, searchedAllPages: true };
  }
}
module.exports = { findNearest };
