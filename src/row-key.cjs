// 中文说明：为实时日志或文件偏移生成稳定行标识，供标注关联使用。
const { createHash } = require('node:crypto');
module.exports = (row) =>
  createHash('sha256')
    .update(JSON.stringify([row.file || '', row.file ? row.offset : row.id, row.text]))
    .digest('hex');
