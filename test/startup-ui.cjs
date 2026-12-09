// 中文说明：回归验证：等待主题和布局初始化后显示最终界面，避免启动闪烁。
const {_electron:electron}=require('@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');

(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'logcatch-startup-'));
 fs.writeFileSync(path.join(dir,'settings.json'),JSON.stringify({display:{layout:'stacked',wrap:false},theme:{preset:'light',background:'#f6f8fb',uiSize:15},rules:[]}));
 let app;
 try{
  const started=Date.now();
  app=await electron.launch({executablePath:process.env.LOGCATCH_EXECUTABLE,args:[...(process.env.LOGCATCH_EXECUTABLE?[]:['.']),`--user-data-dir=${dir}`]});
  const page=await app.firstWindow(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.waitForFunction(()=>performance.getEntriesByName('logcatch-ui-ready').length===1);
  const ready=Date.now()-started;
  assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isVisible()),true);
  assert.equal(await page.locator('#annotation-sidebar').isVisible(),false);
  assert.equal(await page.locator('body').getAttribute('data-layout'),'stacked');
  assert.equal(await page.locator('body').getAttribute('data-theme'),'light');
  await page.click('#note-sidebar-toggle');
  assert.equal(await page.locator('#annotation-sidebar').isVisible(),true);
  await page.addInitScript(()=>{
   const write=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    if(key==='note-sidebar-collapsed')throw Error('Startup must not synchronously persist sidebar state');
    return write.call(this,key,value);
   };
   window.startupFrames=[];
   let left=30;
   const sample=()=>{
    if(document.body&&getComputedStyle(document.body).visibility==='visible')window.startupFrames.push({ready:!document.documentElement.hasAttribute('data-starting'),compact:!!document.querySelector('.top-controls'),icon:!!document.querySelector('#device-toggle svg'),sidebar:document.getElementById('annotation-sidebar')?.hidden,layout:document.body.dataset.layout,theme:document.body.dataset.theme});
    if(--left>0)requestAnimationFrame(sample);
   };requestAnimationFrame(sample);
  });
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].hide());
  await page.reload();
  await page.waitForFunction(()=>window.startupFrames?.length>=5);
  const frames=await page.evaluate(()=>window.startupFrames);
  for(const frame of frames)assert.deepEqual(frame,{ready:true,compact:true,icon:true,sidebar:true,layout:'stacked',theme:'light'});
  assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isVisible()),true);
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'dist/startup-final.png'});
  console.log(`PASS: final layout on every visible frame, saved light/stacked settings, sidebar collapsed after previously expanded, window shown after UI ready (${ready} ms launch in this environment)`);
 }finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
