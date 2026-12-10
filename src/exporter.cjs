const L = require('./i18n.cjs').t;
// 从一致数据库快照导出日志，按需读取源文件并报告进度。
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { randomUUID } = require('node:crypto');
async function exportLogs({
  dbPath,
  filePaths = null,
  destination,
  filtered = false,
  progress = () => {},
}) {
  if (
    [dbPath, ...(filePaths || [])].some(
      (file) => path.resolve(file).toLowerCase() === path.resolve(destination).toLowerCase(),
    )
  )
    throw Error(L('text0125'));
  const db = new DatabaseSync(dbPath, { readOnly: true });
  const temp = destination + '.' + randomUUID() + '.partial';
  let output;
  const handles = new Map();
  try {
    db.exec('BEGIN');
    const table = filePaths ? 'lines' : 'logs',
      where = filtered ? 'WHERE matched=1' : '';
    const { count, max } = db
      .prepare(`SELECT count(*) count,max(id) max FROM ${table} ${where}`)
      .get();
    output = await fs.promises.open(temp, 'wx');
    let last = 0,
      written = 0;
    while (last < (max || 0)) {
      const rows = db
        .prepare(
          `SELECT * FROM ${table} WHERE id>? AND id<=? ${filtered ? 'AND matched=1' : ''} ORDER BY id LIMIT 500`,
        )
        .all(last, max);
      if (!rows.length) break;
      if (!filePaths) {
        await output.writeFile(rows.map((row) => row.text).join('\r\n') + '\r\n', 'utf8');
        written += rows.length;
        last = rows.at(-1).id;
        progress({ written, total: count });
        continue;
      }
      for (const row of rows) {
        if (filePaths) {
          let fd = handles.get(row.file);
          if (fd === undefined) {
            fd = fs.openSync(filePaths[row.file], 'r');
            handles.set(row.file, fd);
          }
          let length = row.length;
          if (length) {
            const tail = Buffer.alloc(1);
            fs.readSync(fd, tail, 0, 1, row.offset + length - 1);
            if (tail[0] === 13) length--;
          }
          for (let offset = 0; offset < length;) {
            const chunk = Buffer.alloc(Math.min(65536, length - offset)),
              n = fs.readSync(fd, chunk, 0, chunk.length, row.offset + offset);
            if (!n) throw Error(L('text0126'));
            await output.writeFile(chunk.subarray(0, n));
            offset += n;
          }
        } else await output.writeFile(row.text, 'utf8');
        await output.writeFile('\r\n');
        written++;
      }
      last = rows.at(-1).id;
      progress({ written, total: count });
    }
    await output.close();
    output = null;
    db.exec('COMMIT');
    await fs.promises.rename(temp, destination);
    return { count: written };
  } finally {
    await output?.close();
    for (const fd of handles.values()) fs.closeSync(fd);
    db.close();
    await fs.promises.rm(temp, { force: true });
  }
}
module.exports = { exportLogs };
