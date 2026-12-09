// 中文说明：回归验证：验证 update-cancel.test 对应功能的正常流程、状态同步及边界情况。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Updater}=require('../src/updater.cjs');
test('cancel aborts an active download and removes partial files',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'logcatch-cancel-'));
 const updater=new Updater({version:'1.0.0',fetch:async(_url,{signal})=>({ok:true,body:(async function*(){yield Buffer.from('MZ');if(signal.aborted)throw signal.reason;await new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));})()})});
 updater.state={available:true,downloadUrl:'https://example.test/app.exe',sha256:'0'.repeat(64),size:100};
 try{const pending=updater.download(path.join(dir,'setup.exe'));while(!updater.controller||!fs.readdirSync(dir).length)await new Promise(resolve=>setTimeout(resolve,5));updater.cancel();assert.equal(await pending,false);assert.equal(updater.state.downloadStatus,'cancelled');assert.equal(updater.downloading,false);assert.deepEqual(fs.readdirSync(dir),[]);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
