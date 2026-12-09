// 中文说明：根据可用内存及平均行大小估算分页行数的上下限。
const os = require('node:os');
function pageLimits(avgBytes = 512) {
  const free = os.freemem(),
    budget = Math.min(256 * 1024 * 1024, free * 0.06);
  return {
    min: 50,
    max: Math.max(50, Math.min(20000, Math.floor(budget / (2 * Math.max(4096, avgBytes * 8))))),
    freeMiB: Math.round(free / 1048576),
    budgetMiB: Math.round(budget / 1048576),
  };
}
module.exports = { pageLimits };
