// 中文说明：解析日志行开头的时间，用于确定多文件的稳定展示顺序。
// Missing date components are inferred from the file's modification date.
function logTime(text, reference) {
  const m = text
    .slice(0, 128)
    .match(
      /^\[?(?:(?:(\d{4})-)?(\d{2})-(\d{2})[ T])?(\d{2}):(\d{2}):(\d{2})(?:[.,](\d{1,9}))?(Z|[+-]\d{2}:?\d{2})?(?=\s|\])/,
    );
  if (!m) return null;
  const base = new Date(reference),
    year = Number(m[1] || base.getFullYear()),
    month = Number(m[2] || base.getMonth() + 1),
    day = Number(m[3] || base.getDate());
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > new Date(year, month, 0).getDate() ||
    +m[4] > 23 ||
    +m[5] > 59 ||
    +m[6] > 59
  )
    return null;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${m[4]}:${m[5]}:${m[6]}.${(m[7] || '').padEnd(3, '0').slice(0, 3)}${m[8] || ''}`;
  const value = Date.parse(iso);
  return Number.isFinite(value) ? value : null;
}
module.exports = { logTime };
