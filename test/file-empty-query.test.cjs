// 中文说明：回归验证：正则编译缓存、级别和进程选项规范化，以及关键词高亮范围计算。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {FileIndex}=require('../src/files.cjs');
test('empty query returns no hits without reading original text; reapplying query restores results',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'logcatch-empty-query-')),file=path.join(dir,'input.txt');fs.writeFileSync(file,'error\nok\n'.repeat(2000));const index=new FileIndex(path.join(dir,'index.sqlite'));
 const wait=async()=>{while(index.indexing)await new Promise(r=>setTimeout(r,5));assert.equal(index.error,'');};
 try{index.start([file],{rules:[{text:'error'}],mode:'any'},1);await wait();assert.equal(index.matchedTotal,2000);const original=index.text;index.text=()=>{throw Error('empty query must not read text');};index.configure({rules:[],mode:'any'},2);assert.equal(index.indexing,false);assert.deepEqual(index.page({filtered:true}).rows,[]);index.text=original;index.configure({rules:[{text:'ok'}],mode:'any'},3);await wait();assert.equal(index.matchedTotal,2000);}finally{index.cancel();index.db.close();fs.rmSync(dir,{recursive:true,force:true});}
});
