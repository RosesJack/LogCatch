// 中文说明：回归验证：验证 interface-font-ui 对应功能的正常流程、状态同步及边界情况。
const {_electron:electron}=require('@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'logcatch-interface-font-'));let app;
 const launch=async()=>{app=await electron.launch({executablePath:process.env.LOGCATCH_EXECUTABLE,args:[...(process.env.LOGCATCH_EXECUTABLE?[]:['.']),`--user-data-dir=${dir}`]});const page=await app.firstWindow();await page.waitForSelector('#theme-toggle');return page;};
 try{
  let page=await launch();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const inspect=()=>page.evaluate(()=>Object.fromEntries(['#open-files','#keyword','.statusbar','#theme-panel strong','#favorite-description','.copy-menu','.counter','#all-body'].map(s=>{const c=getComputedStyle(document.querySelector(s));return [s,{size:parseFloat(c.fontSize),family:c.fontFamily}];})));
  const before=await inspect();await page.click('#theme-toggle');await page.fill('#theme-uiSize','22');await page.press('#theme-uiSize','Tab');await page.selectOption('#theme-uiFont','Microsoft YaHei');
  await page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--ui-font-size')==='22px'&&document.documentElement.style.getPropertyValue('--ui-font').includes('Microsoft YaHei'));
  const after=await inspect();for(const s of Object.keys(before)){if(s==='#all-body'){assert.equal(after[s].size,before[s].size);assert.equal(after[s].family,before[s].family);}else{assert.ok(after[s].size>before[s].size,s);assert.ok(after[s].family.startsWith('"Microsoft YaHei"'),s);}}
  const bounds=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,panels:document.querySelector('.panels').getBoundingClientRect().height,reset:document.querySelector('#theme-reset').getBoundingClientRect().width}));assert.equal(bounds.overflow,false);assert.ok(bounds.panels>100);assert.ok(bounds.reset>0);
  await page.screenshot({path:'dist/interface-font-large.png'});
  await app.close();app=null;page=await launch();await page.click('#theme-toggle');assert.equal(await page.inputValue('#theme-uiSize'),'22');assert.equal(await page.inputValue('#theme-uiFont'),'Microsoft YaHei');
  await page.click('#theme-reset');await page.waitForFunction(()=>document.querySelector('#theme-uiSize').value==='13');assert.equal(await page.inputValue('#theme-uiFont'),'Segoe UI');assert.equal(await page.inputValue('#theme-size'),'12');assert.deepEqual(errors,[]);
  console.log('PASS: interface font/size scale controls, popovers and statusbar independently of logs; layout, restart and reset');
 }finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

