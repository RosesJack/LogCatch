// 中文说明：回归验证：主题参数规范化和明暗调色板生成，统一控件与日志配色。
const {_electron:electron}=require('@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {palette}=require('../src/theme.cjs');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'logcatch-theme-borders-'));
  let app;
  try{
    app=await electron.launch({executablePath:process.env.LOGCATCH_EXECUTABLE,args:[...(process.env.LOGCATCH_EXECUTABLE?[]:['.']),`--user-data-dir=${dir}`]});
    const page=await app.firstWindow();
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForSelector('#theme-toggle');
    const file=path.join(dir,'logs.txt');
    fs.writeFileSync(file,'12:00:00.123 123 I Tag: example log\n');
    await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},file);
    await page.click('#open-files');
    await page.waitForSelector('#all-body .log-row');
    await page.click('#theme-toggle');
    let previous;
    for(const [preset,background] of [['light','#f6f8fb'],['midnight','#0b1730'],['dark','#0e151f'],['dark','#eee4d1']]){
      await page.selectOption('#theme-preset',preset);
      await page.locator('#theme-background').evaluate((input,value)=>{input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));},background);
      const expected=palette({preset,background}).border;
      await page.waitForFunction(value=>getComputedStyle(document.documentElement).getPropertyValue('--ui-border').trim()===value,expected);
      assert.equal(await page.evaluate(()=>document.documentElement.style.backgroundColor),await page.evaluate(hex=>{const node=document.createElement('span');node.style.color=hex;document.body.append(node);const value=getComputedStyle(node).color;node.remove();return value;},palette({preset,background}).surface));
      assert.equal(await app.evaluate(({nativeTheme})=>nativeTheme.themeSource),palette({preset,background}).scheme);
      const result=await page.evaluate(()=>{
        document.activeElement?.blur();
        const color=document.createElement('span');color.style.color='var(--ui-border)';document.body.append(color);
        const expected=getComputedStyle(color).color;color.remove();
        const selectors=['header','.badge','.connection','.query-actions','.match-options','#all-panel','#all-panel footer','#hit-panel footer','#keyword','#mode','#query-level','#all-find-query','#all-find','#theme-panel','#theme-size','#theme-preset','.level-colors','#favorites-panel','#favorite-search','#annotation-sidebar','.statusbar'];
        const borders=selectors.map(selector=>{
          const node=document.querySelector(selector);if(!node)throw Error('Missing '+selector);
          const style=getComputedStyle(node);
          return {selector,color:style[selector==='header'?'borderBottomColor':selector.endsWith('footer')||selector==='.statusbar'?'borderTopColor':'borderLeftColor']};
        });
        const filtered=getComputedStyle(document.querySelector('#hit-panel')).borderLeftColor;
        const row=getComputedStyle(document.querySelector('.log-row')).borderBottomColor;
        const note=document.createElement('button');note.className='annotation-float';note.style.borderColor='#ca1234';document.body.append(note);
        const custom=getComputedStyle(note).borderLeftColor;note.remove();
        document.querySelector('#keyword').focus();
        const focus=getComputedStyle(document.querySelector('#keyword')).borderLeftColor;
        color.style.color='var(--ui-accent)';document.body.append(color);const accent=getComputedStyle(color).color;color.remove();
        return {expected,borders,filtered,row,custom,focus,accent};
      });
      for(const border of result.borders)assert.equal(border.color,result.expected,`${preset}/${background}: ${border.selector}`);
      assert.equal(result.custom,'rgb(202, 18, 52)');
      assert.equal(result.focus,result.accent);
      if(previous){assert.notEqual(result.filtered,previous.filtered);assert.notEqual(result.row,previous.row);}
      previous=result;
    }
    await page.click('#theme-reset');
    await page.waitForFunction(()=>document.body.dataset.theme==='dark'&&document.querySelector('#theme-background').value==='#0e151f');
    console.log('PASS: panel/control/dialog borders, row separators and focus borders follow presets and custom backgrounds; custom note border preserved; reset');
  }finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
