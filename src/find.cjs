const L = require('./i18n.cjs').t;
// 页内查找的匹配迭代器，支持正则、大小写、全词和整行模式。
const { pattern } = require('./query.cjs');
function* occurrences(text, query, { regex = false, sensitive = false, scope = 'contains' } = {}) {
  if (!query) return;
  let iterator;
  if (regex) {
    const matcher = pattern(query, sensitive).matcher(text);
    iterator = function* () {
      while (matcher.find())
        if (matcher.end() > matcher.start()) yield { start: matcher.start(), end: matcher.end() };
    };
  } else
    iterator = function* () {
      const source = sensitive ? text : text.toLowerCase(),
        term = sensitive ? query : query.toLowerCase();
      let from = 0;
      for (;;) {
        const start = source.indexOf(term, from);
        if (start < 0) return;
        const end = start + term.length;
        yield { start, end };
        from = end;
      }
    };
  for (const range of iterator()) {
    if (scope === 'line' && (range.start !== 0 || range.end !== text.length)) continue;
    if (
      scope === 'word' &&
      (/[\p{L}\p{N}_]/u.test(text[range.start - 1] || '') ||
        /[\p{L}\p{N}_]/u.test(text[range.end] || ''))
    )
      continue;
    yield range;
  }
}
async function findRows(rows, query, options) {
  if (
    typeof query !== 'string' ||
    query.length > 200 ||
    !Array.isArray(rows) ||
    rows.length > 20000
  )
    throw Error(L('text0150'));
  if (options.regex) pattern(query, options.sensitive);
  const matches = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (typeof row.text !== 'string' || row.text.length > 17000) throw Error(L('text0151'));
    for (const range of occurrences(row.text, query, options)) {
      if (matches.length === 10000) return { matches, truncated: true };
      matches.push({ id: row.id, ...range });
    }
    if (i % 100 === 0) await new Promise((resolve) => setImmediate(resolve));
  }
  return { matches, truncated: false };
}
module.exports = { findRows, occurrences };
