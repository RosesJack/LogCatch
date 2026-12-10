const L = require('./i18n.cjs').t;
// 采集安全上限：时间与项目磁盘占用任一达标即停止；最小值用于避免误填。
function normalizeLimits(value = {}) {
  const number = (n, fallback, min, max) =>
    Number.isFinite(Number(n)) && Number(n) >= min && Number(n) <= max ? Number(n) : fallback;
  return { hours: number(value.hours, 2, 0.01, 168), gib: number(value.gib, 10, 0.01, 1024) };
}
function stopReason({ elapsed, diskBytes, limits }) {
  limits = normalizeLimits(limits);
  if (elapsed >= limits.hours * 3600000) return L('text0088');
  if (diskBytes >= limits.gib * 1073741824) return L('text0089');
  return '';
}
module.exports = { normalizeLimits, stopReason };
