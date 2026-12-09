// 中文说明：回归验证：验证 update-channel.test 对应功能的正常流程、状态同步及边界情况。
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Updater}=require('../src/updater.cjs');
test('installed updates select installer assets and never fall back to portable',async()=>{
 const release={tag_name:'v2.0.0',assets:[{name:'LogCatch-2.0.0-win-x64.exe',state:'uploaded'},{name:'LogCatch-Setup-2.0.0.exe',state:'uploaded'}]};
 const updater=new Updater({version:'1.0.0',channel:'installer',fetch:async()=>({ok:true,json:async()=>release})});
 assert.equal((await updater.check()).fileName,'LogCatch-Setup-2.0.0.exe');
 release.assets.pop();
 assert.equal((await updater.check()).downloadUrl,null);
});
