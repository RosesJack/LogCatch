// 中文说明：回归验证：验证 project-reopen.test 对应功能的正常流程、状态同步及边界情况。
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {ProjectCache}=require('../src/project-cache.cjs');
test('closed projects reopen with original identity, files and annotations',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'logcatch-reopen-'));let first,reopened;
 try{first=new ProjectCache(root);first.update(['D:/example.log'],'文件日志');fs.writeFileSync(path.join(first.dir,'annotations.json'),'annotations');assert.throws(()=>new ProjectCache(root,first.id),/其他窗口/);first.close();reopened=new ProjectCache(root,first.id);assert.equal(reopened.id,first.id);assert.deepEqual(reopened.meta.files,['D:/example.log']);assert.equal(fs.readFileSync(path.join(reopened.dir,'annotations.json'),'utf8'),'annotations');assert.equal(reopened.meta.pid,process.pid);assert.throws(()=>new ProjectCache(root,'../outside'),/无效项目/);
 }finally{reopened?.close();first?.close();fs.rmSync(root,{recursive:true,force:true});}
});
