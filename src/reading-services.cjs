const fs=require('node:fs');const path=require('node:path');
function register({ipcMain,dialog,win,app,settings,save}){
 const file=path.join(app.getPath('userData'),'annotations.json');let notes={};try{notes=JSON.parse(fs.readFileSync(file,'utf8'));}catch{}
 ipcMain.handle('annotations',(_,data)=>{if(!data)return notes;if(!/^[a-f0-9]{64}$/.test(data.key)||typeof data.text!=='string'||data.text.length>2000)throw Error('标注无效或超过 2000 字');if(data.text.trim()){if(!notes[data.key]&&Object.keys(notes).length>=10000)throw Error('最多保存 10000 条标注');notes[data.key]=data.text.trim();}else delete notes[data.key];fs.writeFileSync(file,JSON.stringify(notes));return notes;});
 ipcMain.handle('theme-share',async(_,data)=>{
  if(data?.type==='export'){const r=await dialog.showSaveDialog(win,{defaultPath:'logcatch-theme.json'});if(r.canceled)return null;const target=path.resolve(r.filePath).toLowerCase();if([file,path.join(app.getPath('userData'),'settings.json')].some(p=>path.resolve(p).toLowerCase()===target))throw Error('不能覆盖内部配置');await fs.promises.writeFile(r.filePath,JSON.stringify({format:'LogCatchTheme',version:1,theme:require('./theme.cjs').normalizeTheme(settings.theme)},null,2));return true;}
  if(data?.type!=='import')throw Error('无效操作');const r=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'主题',extensions:['json']}]});if(r.canceled)return null;if((await fs.promises.stat(r.filePaths[0])).size>1048576)throw Error('主题文件过大');const parsed=JSON.parse((await fs.promises.readFile(r.filePaths[0],'utf8')).replace(/^\uFEFF/,''));if(parsed.format!=='LogCatchTheme'||parsed.version!==1||!parsed.theme||typeof parsed.theme!=='object'||Array.isArray(parsed.theme))throw Error('无效的主题文件');settings.theme=require('./theme.cjs').normalizeTheme(parsed.theme);save();return {...settings.theme,palette:require('./theme.cjs').palette(settings.theme)};
 });
}
module.exports={register};
