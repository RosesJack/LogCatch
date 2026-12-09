// 中文说明：统一条件模型、包含/排除及 AND/OR 匹配规则，同时提供实时日志分行器。
// Query semantics: PID and level AND (enabled predicates combined by AND/OR).
// Each predicate applies case/regex/whole-word matching, then optional negation.
const MAX_LINE = 16384;
function normalizeRules(rules) {
  if (!Array.isArray(rules) || rules.length > 20) throw Error('最多支持 20 个关键词');
  return rules
    .filter((r) => r && typeof r.text === 'string' && r.text.trim())
    .map((r) => ({
      text: r.text.trim().slice(0, 200),
      negate: !!r.negate,
      disabled: !!r.disabled,
      color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '#5eead4',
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
  return mode === 'all' ? rules.every(test) : rules.some(test);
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
        this.onLine(this.rest.replace(/[\r\n]+$/, '') + (this.truncated ? ' …[单行已截断]' : ''));
        this.rest = '';
        this.truncated = false;
      }
    }
  }
  flush() {
    if (this.rest) {
      this.onLine(this.rest + (this.truncated ? ' …[单行已截断]' : ''));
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
  return (text) => {
    const value = sensitive ? text : text.toLowerCase();
    for (const term of terms) {
      const found = value.includes(term);
      if (mode === 'all' && !found) return false;
      if (mode !== 'all' && found) return true;
    }
    return mode === 'all';
  };
}
module.exports.compileMatcher = compileMatcher;
