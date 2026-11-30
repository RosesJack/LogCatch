/* Short, bounded operation feedback. Never schedules animations for streaming log rows. */
(()=>{
 const active=new Map(),reduce=matchMedia('(prefers-reduced-motion: reduce)');let enabled=localStorage.getItem('logcatch-ui-motion')!=='off';
 function cancel(node){const animation=active.get(node);if(animation){active.delete(node);animation.cancel();}}
 function play(node,frames,options={}){cancel(node);if(!node||!enabled||reduce.matches||!node.isConnected||node.hidden)return null;const animation=node.animate(frames,{duration:160,easing:'cubic-bezier(.2,.7,.3,1)',...options});active.set(node,animation);const done=()=>{if(active.get(node)===animation)active.delete(node);};animation.onfinish=done;animation.oncancel=done;return animation;}
 function open(node){cancel(node);delete node.dataset.uxClosing;node.hidden=false;node.setAttribute('aria-hidden','false');play(node,[{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}]);}
 function close(node){if(node.hidden)return;node.dataset.uxClosing='true';const animation=play(node,[{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(4px)'}],{duration:110});if(!animation){delete node.dataset.uxClosing;node.hidden=true;node.setAttribute('aria-hidden','true');return;}animation.finished.then(()=>{if(active.get(node)===animation)return;node.hidden=true;node.setAttribute('aria-hidden','true');}).catch(()=>{});}
 function setEnabled(value){enabled=!!value;document.body.classList.toggle('motion-off',!enabled);localStorage.setItem('logcatch-ui-motion',enabled?'on':'off');if(!enabled){for(const node of active.keys())cancel(node);document.querySelectorAll('[data-ux-closing]').forEach(node=>{delete node.dataset.uxClosing;node.hidden=true;});}}
 reduce.addEventListener('change',()=>{if(reduce.matches){for(const node of active.keys())cancel(node);document.querySelectorAll('[data-ux-closing]').forEach(node=>{delete node.dataset.uxClosing;node.hidden=true;});}});document.body.classList.toggle('motion-off',!enabled);
 document.addEventListener('pointerdown',event=>{const button=event.target.closest('button');if(!button||button.disabled||button.closest('.log-body'))return;play(button,[{transform:'scale(.97)'},{transform:'scale(1)'}],{duration:110});});
 window.ux={play,open,close,setEnabled,get enabled(){return enabled;},get activeCount(){return active.size;}};
})();
