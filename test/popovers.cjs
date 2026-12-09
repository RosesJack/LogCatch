// 中文说明：回归验证：验证 popovers 对应功能的正常流程、状态同步及边界情况。
const {_electron:electron}=require('@playwright/test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
(async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'logcatch-popovers-'));let app;try{app=await electron.launch({executablePath:process.env.LOGCATCH_EXECUTABLE,args:[...(process.env.LOGCATCH_EXECUTABLE?[]:['.']),`--user-data-dir=${dir}`]});const page=await app.firstWindow();await page.waitForSelector('#theme-toggle');await page.click('#demo');await page.waitForSelector('#all-body .log-row');await page.click('#stop');const menu=page.locator('.copy-menu');async function openMenu(){await page.locator('#all-body .log-row').last().click({button:'right'});await menu.waitFor({state:'visible'});}async function closed(selector){await page.waitForFunction(selector=>document.querySelector(selector).hidden,selector,{timeout:1500});}
 await openMenu();await page.keyboard.press('Escape');await closed('.copy-menu');
 await openMenu();await page.locator('header .brand').click();await closed('.copy-menu');
 await openMenu();await page.getByRole('menuitem',{name:'复制此行',exact:true}).click();await closed('.copy-menu');assert.ok((await app.evaluate(({clipboard})=>clipboard.readText())).length>0);
 await page.click('#clear');await page.click('#clean-close');await closed('.clean-bar');
 await page.click('#clear');await page.keyboard.press('Escape');await closed('.clean-bar');
 await page.click('#favorites-toggle');await page.locator('header .brand').click();await closed('#favorites-panel');
 await page.click('#favorites-toggle');await page.click('#favorites-close');await closed('#favorites-panel');
 await page.evaluate(()=>{const panel=document.querySelector('#favorites-panel');ux.open(panel);ux.close(panel);ux.open(panel);});await page.waitForTimeout(300);assert.equal(await page.locator('#favorites-panel').isVisible(),true);await page.click('#favorites-close');await closed('#favorites-panel');
 await openMenu();await page.evaluate(()=>{const menu=document.querySelector('.copy-menu');ux.close(menu);for(const animation of menu.getAnimations())animation.pause();});await closed('.copy-menu');
 await openMenu();await page.evaluate(()=>{ux.close(document.querySelector('.copy-menu'));ux.setEnabled(false);});await closed('.copy-menu');
 await page.emulateMedia({reducedMotion:'reduce'});await page.click('#clear');await page.click('#clean-close');await closed('.clean-bar');
 assert.equal(await page.locator('[data-ux-closing]').count(),0);await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>ux.activeCount),0);console.log('PASS: menu Esc/outside/action, panels close/Esc/outside, rapid reopen, frozen/cancelled animations and reduced motion');}finally{await app?.close();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});

