// 中文说明：回归验证：单线程流式分批查询；每代固定匹配器，批次之间让出执行权以便取消。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {lines}=require('../src/file-query.cjs'),{FileIndex}=require('../src/files.cjs');
test('stream search decodes exactly the same bounded rows as indexed reads',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'logcatch-query-stream-')),file=path.join(dir,'input.log');
 fs.writeFileSync(file,'\uFEFFfirst\r\n\n'+'中'.repeat(400000)+'\r\nlast without newline');const index=new FileIndex(path.join(dir,'index.sqlite'));
 try{index.start([file],{rules:[],mode:'any'},1);while(index.indexing)await new Promise(r=>setTimeout(r,5));assert.equal(index.error,'');const actual=[];for await(const text of lines(file))actual.push(text);assert.deepEqual(actual,index.page({page:1,size:50}).rows.map(r=>r.text));}finally{index.cancel();index.db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
