// 中文说明：纯函数解析设备进程列表，只从明确日志前缀提取 PID，避免匹配正文中的数字。
/** Parse only recognized log prefixes; numbers in arbitrary message text are not PIDs. */
function hasPid(text, pid) {
  const match =
    text.match(/^(?:\d{2}-\d{2}\s+)?\d{2}:\d{2}:\d{2}\.\d+\s+(\d+)\s+\d+\s+[VDIWEF]\s/) ||
    text.match(/^\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d+\s+(\d+)\s+\d+\s+[VDIWEF]\//);
  return !!match && match[1] === String(pid);
}
function parseProcesses(output) {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim().match(/^(\d+)\s+(\S+)$/))
    .filter(Boolean)
    .map((m) => ({ pid: m[1], name: m[2] }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
module.exports = { hasPid, parseProcesses };
