const L = require('./i18n.cjs').t;
// 正则编译缓存、级别和进程选项规范化，以及关键词高亮范围计算。
const { RE2JS } = require('re2js');
const patterns = new Map();
function pattern(text, sensitive) {
  const key = +sensitive + ':' + text;
  if (!patterns.has(key)) {
    if (patterns.size > 100) patterns.clear();
    try {
      patterns.set(key, RE2JS.compile(text, sensitive ? 0 : RE2JS.CASE_INSENSITIVE));
    } catch (e) {
      throw Error(L('text0261') + e.message);
    }
  }
  return patterns.get(key);
}
const levels = ['V', 'D', 'I', 'W', 'E', 'F'];
function queryOptions(data = {}) {
  return {
    pid: /^[1-9][0-9]{0,9}$/.test(String(data.pid || '')) ? String(data.pid) : '',
    wholeWord: !!data.wholeWord,
    regex: !!data.regex,
    level: levels.includes(data.level) ? data.level : '',
  };
}
const { logLevel } = require('./log-level.js');
function validateQuery(rules, sensitive, options) {
  if (options.regex)
    for (const rule of rules.filter((r) => !r.disabled)) pattern(rule.text, sensitive);
}
function ranges(text, rules, sensitive, max = 1000, options = {}) {
  rules = rules.filter((r) => !r.disabled && !r.negate);
  if (options.wholeWord) {
    const out = [];
    for (const rule of rules)
      for (const range of require('./find.cjs').occurrences(text, rule.text, {
        regex: options.regex,
        sensitive,
        scope: 'word',
      })) {
        out.push({ ...range, color: rule.color });
        if (out.length >= max) break;
      }
    out.sort((a, b) => a.start - b.start || b.end - a.end);
    let end = 0;
    return out.filter((r) => {
      if (r.start < end) return false;
      end = r.end;
      return true;
    });
  }
  const out = [];
  for (let i = 0; i < rules.length; i++) {
    const matcher = pattern(rules[i].text, sensitive).matcher(text);
    while (matcher.find()) {
      const start = matcher.start(),
        end = matcher.end();
      if (end > start) out.push({ start, end, color: rules[i].color });
      if (out.length >= max) break;
    }
    if (out.length >= max) break;
  }
  out.sort((a, b) => a.start - b.start || b.end - a.end);
  let end = 0;
  return out.filter((r) => {
    if (r.start < end) return false;
    end = r.end;
    return true;
  });
}
module.exports = { pattern, queryOptions, logLevel, validateQuery, ranges, levels };
