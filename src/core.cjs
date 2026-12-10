const L = require('./i18n.cjs').t;
// 统一条件模型、包含/排除及 AND/OR 匹配规则，同时提供实时日志分行器。
// Query semantics: PID and level AND (enabled predicates combined by AND/OR).
// Each predicate applies case/regex/whole-word matching, then optional negation.
const MAX_LINE = 16384;
function normalizeRules(rules) {
  if (!Array.isArray(rules) || rules.length > 30) throw Error(L('text0123'));
  return rules
    .filter((r) => r && typeof r.text === 'string' && r.text.trim())
    .map((r) => ({
      text: r.text.trim().slice(0, 200),
      ...(['all', 'any'].includes(r.join) ? { join: r.join } : {}),
      negate: !!r.negate,
      disabled: !!r.disabled,
      color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '#ff0000',
    }));
}
function matches(text, rules, mode, sensitive, options = {}) {
  rules = rules.filter((r) => !r.disabled);
  if (options.pid && !require('./processes.cjs').hasPid(text, options.pid)) return false;
  const { levels, logLevel, pattern } = require('./query.cjs');
  if (options.level) {
    const level = logLevel(text);
    if (!level || levels.indexOf(level) < levels.indexOf(options.level)) return false;
  }
  if (!rules.length) return !!(options.level || options.pid);
  const value = sensitive ? text : text.toLowerCase();
  const positive = (r) =>
    options.wholeWord
      ? !require('./find.cjs')
          .occurrences(text, r.text, { regex: options.regex, sensitive, scope: 'word' })
          .next().done
      : options.regex
        ? pattern(r.text, sensitive).matcher(text).find()
        : value.includes(sensitive ? r.text : r.text.toLowerCase());
  const test = (r) => (r.negate ? !positive(r) : positive(r));
  // 每个条件的连接符连接此前的整体结果，严格从左到右，不使用 SQL 运算符优先级。
  let result = test(rules[0]);
  for (const rule of rules.slice(1)) {
    const hit = test(rule);
    result = (rule.join || mode) === 'all' ? result && hit : result || hit;
  }
  return result;
}
class LineDecoder {
  constructor(onLine) {
    this.onLine = onLine;
    this.rest = '';
    this.truncated = false;
  }
  push(chunk) {
    for (const part of chunk.split(/(?<=\n)/)) {
      const end = part.endsWith('\n');
      const room = MAX_LINE - this.rest.length;
      this.rest += part.slice(0, Math.max(0, room));
      if (part.length > room) this.truncated = true;
      if (end) {
        this.onLine(this.rest.replace(/[\r\n]+$/, '') + (this.truncated ? L('text0124') : ''));
        this.rest = '';
        this.truncated = false;
      }
    }
  }
  flush() {
    if (this.rest) {
      this.onLine(this.rest + (this.truncated ? L('text0124') : ''));
      this.rest = '';
      this.truncated = false;
    }
  }
}
const PAGE_SIZES = [50, 100, 200, 500, 1000];
function pageSize(value) {
  return Number.isInteger(Number(value)) && Number(value) >= 50 && Number(value) <= 20000
    ? Number(value)
    : 200;
}
module.exports = { PAGE_SIZES, pageSize, normalizeRules, matches, LineDecoder, MAX_LINE };

function compileMatcher(rules, mode, sensitive, options = {}) {
  rules = rules.filter((r) => !r.disabled);
  if (
    rules.some((r) => r.negate) ||
    options.regex ||
    options.wholeWord ||
    options.level ||
    options.pid
  )
    return (text) => matches(text, rules, mode, sensitive, options);
  if (!rules.length) return () => false;
  const terms = rules.map((r) => (sensitive ? r.text : r.text.toLowerCase()));
  const joins = rules.slice(1).map((r) => r.join || mode);
  const uniform = joins.every((join) => join === (joins[0] || mode));
  const uniformMode = joins[0] || mode;
  return (text) => {
    const value = sensitive ? text : text.toLowerCase();
    // 同类条件继续使用短路快路径；混合条件只在必要时检查下一关键词。
    if (!uniform) {
      let result = value.includes(terms[0]);
      for (let i = 1; i < terms.length; i++) {
        if (joins[i - 1] === 'all') result = result && value.includes(terms[i]);
        else result = result || value.includes(terms[i]);
      }
      return result;
    }
    for (const term of terms) {
      const found = value.includes(term);
      if (uniformMode === 'all' && !found) return false;
      if (uniformMode !== 'all' && found) return true;
    }
    return uniformMode === 'all';
  };
}
module.exports.compileMatcher = compileMatcher;
