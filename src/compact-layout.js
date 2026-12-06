(()=>{
 // Reuse existing controls and event handlers; theme colors are untouched.
 const header=document.querySelector('header'),brand=header.querySelector('.brand'),actions=header.querySelector('.header-actions');brand.append($('favorites-toggle'));
 const headerReading=document.createElement('div');headerReading.className='header-reading control-group';headerReading.setAttribute('aria-label','阅读布局与主题');headerReading.append($('reading-layout'),$('theme-toggle'),$('fullscreen'));actions.prepend(headerReading);
 const connection=document.querySelector('.connection'),filters=document.querySelector('.filters'),top=document.createElement('div');top.className='top-controls';connection.before(top);top.append(connection);
 const dataActions=document.querySelector('.data-actions');connection.append($('pause'),$('clear'));dataActions.hidden=true;top.append(filters);const status=connection.querySelector('.connection-status');top.append(status);
 const allHead=$('all-panel').querySelector('.panel-head'),hitHead=$('hit-panel').querySelector('.panel-head'),wrap=$('reading-wrap').closest('label');wrap.classList.add('panel-reading-wrap');allHead.querySelector('div').append(wrap);
 const hitWrap=wrap.cloneNode(true),hitInput=hitWrap.querySelector('input');hitInput.id='reading-wrap-hit';hitInput.setAttribute('aria-label','命中结果自动换行');hitHead.querySelector('div').append(hitWrap);
 hitInput.onchange=()=>{$('reading-wrap').checked=hitInput.checked;$('reading-wrap').onchange();};$('reading-wrap').addEventListener('change',()=>{hitInput.checked=$('reading-wrap').checked;});
 window.syncCompactLayout=()=>{hitInput.checked=$('reading-wrap').checked;};
 const section=document.querySelector('.section-title');for(const node of [...section.childNodes])if(node.nodeType===Node.TEXT_NODE)node.remove();allHead.querySelector('div').append(section);allHead.append(document.querySelector('.history-bar'));
 document.querySelector('.workspace-tools').hidden=true;

 let fileMode=false;
 const icons={refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 8a7 7 0 0 1 12-2l2 2M4 16l2 2a7 7 0 0 0 12-2"/>',start:'<path d="m8 4 12 8-12 8Z"/>',stop:'<rect x="6" y="6" width="12" height="12" rx="1"/>',pause:'<path d="M8 5v14M16 5v14"/>',clear:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>'};
 window.updateDeviceIcons=stats=>{if(stats)fileMode=!!stats.fileMode;for(const [id,normal]of [['refresh','刷新设备'],['start','开始采集'],['stop','停止采集'],['pause',paused?'恢复显示':'暂停显示'],['clear',fileMode?'清理全部标注缓存':'清理全部窗口日志缓存和标注']]){const node=$(id),label=normal,icon=id==='pause'&&paused?icons.start:icons[id];node.classList.add('device-icon');node.title=label;node.setAttribute('aria-label',label);if(id==='pause')node.setAttribute('aria-pressed',String(paused));if(node.dataset.icon!==icon){node.dataset.icon=icon;node.innerHTML='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icon+'</svg>';}}};
 $('clear').onclick=()=>action(async()=>{const stats=await api.stats();if(!await window.confirmCacheClear(!!stats.fileMode))return;const result=await api.clear({confirmed:true,fileMode:!!stats.fileMode});if(!result)return;if(result.annotationsOnly){await window.reloadAnnotations?.();notice('标注缓存已清理，文件日志内容和索引保留。');return;}cancelResultAnimations();getSelection().removeAllRanges();selecting=false;sizeGeneration++;revision=result.revision;clearHistory();views.all.page=views.hit.page='last';views.all.data=views.hit.data=null;lastFetchKey='';notice('全部窗口日志缓存和标注已清理。');await tick();});
 window.updateDeviceIcons();
})();
