// 中文说明：回归验证：安装更新包缓存、校验及新版启动后的安全清理。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const cache=require('../src/update-cache.cjs'),{hashFile}=require('../src/updater.cjs');
test('installer cache cleanup requires a successful newer launch and unchanged installer',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'logcatch-update-cache-'));
 try{const file=cache.destination(root,'LogCatch-Setup-1.18.4.exe');fs.writeFileSync(file,'installer fixture');cache.pending(root,{file,version:'1.18.4',sha256:await hashFile(file)});assert.equal(await cache.cleanup(root,'1.18.3'),false);assert.ok(fs.existsSync(file));fs.writeFileSync(file,'changed');assert.equal(await cache.cleanup(root,'1.18.4'),false);fs.writeFileSync(file,'installer fixture');assert.equal(await cache.cleanup(root,'1.18.4'),true);assert.equal(fs.existsSync(file),false);assert.throws(()=>cache.destination(root,'../LogCatch-Setup-1.18.4.exe'));assert.equal(await cache.cleanup(root,'1.18.4'),false);}finally{fs.rmSync(root,{recursive:true,force:true});}
});
