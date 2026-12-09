// 中文说明：回归验证：验证 note-cancel.test 对应功能的正常流程、状态同步及边界情况。
const {test}=require('node:test'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const {resolveNote}=require('../src/note-resolve.cjs');
test('long annotation resolution stops after cancellation instead of scanning the remaining rows',async()=>{
 const db=new DatabaseSync(':memory:');try{db.exec('CREATE TABLE logs(id INTEGER PRIMARY KEY,text TEXT)');const insert=db.prepare('INSERT INTO logs VALUES(?,?)');for(let i=1;i<=10000;i++)insert.run(i,'log row '+i);let cancelled=false;const pending=resolveNote({db,fileMode:false,key:'0'.repeat(64),revision:1,currentRevision:()=>1,cancelled:()=>cancelled});setImmediate(()=>{cancelled=true;});await assert.rejects(pending,/定位已取消/);}finally{db.close();}
});
