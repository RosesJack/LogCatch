const {createHash}=require('node:crypto');
module.exports=row=>createHash('sha256').update(JSON.stringify([row.file||'',row.file?row.offset:row.id,row.text])).digest('hex');
