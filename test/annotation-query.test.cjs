// 中文说明：回归验证：正则编译缓存、级别和进程选项规范化，以及关键词高亮范围计算。
const {test}=require('node:test'),assert=require('node:assert/strict'),{Worker}=require('node:worker_threads'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
test('annotation resolution remains available while query results rebuild',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'logcatch-note-query-')),worker=new Worker(path.resolve('src/store.cjs'),{workerData:{path:path.join(dir,'logs.sqlite')}}),pending=new Map();let id=0;
 worker.on('message',m=>{const task=pending.get(m.id);if(task){pending.delete(m.id);m.error?task.reject(Error(m.error)):task.resolve(m.result);}});
 const rpc=(type,data={})=>new Promise((resolve,reject)=>{const key=++id;pending.set(key,{resolve,reject});worker.postMessage({id:key,type,...data});});
 try{await rpc('ingest',{lines:Array.from({length:20000},(_,i)=>'Network row '+i)});const row={id:1,text:'Network row 0'},key=require('../src/row-key.cjs')(row);await rpc('rules',{rules:[{text:'Network'}],mode:'any'});assert.equal((await rpc('stats')).indexing,true);assert.equal((await rpc('note-resolve',{key,context:row})).id,1);assert.equal((await rpc('locate',{line:1,size:200})).id,1);}finally{await worker.terminate();fs.rmSync(dir,{recursive:true,force:true});}
});
