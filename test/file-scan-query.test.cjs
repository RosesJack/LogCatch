// 中文说明：回归验证：正则编译缓存、级别和进程选项规范化，以及关键词高亮范围计算。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {FileIndex}=require('../src/files.cjs');
test('changing query while scanning preserves scan generation and applies latest query',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'logcatch-scan-query-'));const file=path.join(dir,'input.log');fs.writeFileSync(file,'12:00:00.123 error one\n12:00:00.124 success two\n'.repeat(10000));const index=new FileIndex(path.join(dir,'index.sqlite'));
 try{index.start([file],{rules:[],mode:'any',sensitive:false},1);const generation=index.generation;index.configure({rules:[{text:'error'}],mode:'any',sensitive:false},2);assert.equal(index.generation,generation);for(let i=0;i<2000&&index.indexing;i++)await new Promise(r=>setTimeout(r,5));assert.equal(index.error,'');assert.equal(index.indexing,false);assert.equal(index.total,20000);assert.equal(index.matchedTotal,10000);assert.equal(index.revision,2);}finally{index.cancel();index.db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
