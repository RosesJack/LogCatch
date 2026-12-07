const fs=require('node:fs');
const {MAX_LINE}=require('./core.cjs');const EMPTY=Buffer.alloc(0);
async function* lines(file){
 let carry=EMPTY,length=0;
 for await(const chunk of fs.createReadStream(file,{highWaterMark:1024*1024})){
  let start=0;
  for(let end=chunk.indexOf(10);end!==-1;end=chunk.indexOf(10,start)){
   const piece=chunk.subarray(start,end),bytes=length+piece.length;
   const buffer=length?Buffer.concat([carry,piece.subarray(0,Math.max(0,MAX_LINE*4-carry.length))]):piece.subarray(0,MAX_LINE*4);
   let text=buffer.toString('utf8').replace(/^\uFEFF/,'').replace(/\r$/,'');
   if(text.length>MAX_LINE||bytes>MAX_LINE*4)text=text.slice(0,MAX_LINE)+' …[单行已截断]';
   yield text;carry=EMPTY;length=0;start=end+1;
  }
  const tail=chunk.subarray(start);if(tail.length){carry=Buffer.concat([carry,tail.subarray(0,Math.max(0,MAX_LINE*4-carry.length))]);length+=tail.length;}
 }
 if(length){let text=carry.toString('utf8').replace(/^\uFEFF/,'').replace(/\r$/,'');if(text.length>MAX_LINE||length>MAX_LINE*4)text=text.slice(0,MAX_LINE)+' …[单行已截断]';yield text;}
}
async function scan(index,options,generation){
 index.db.exec('UPDATE lines SET matched=0 WHERE matched=1');index.matchedTotal=0;let id=0,batch=[];
 const flush=()=>{if(!batch.length)return;index.db.prepare('UPDATE lines SET matched=1 WHERE id IN ('+batch.map(()=>'?').join(',')+')').run(...batch);index.matchedTotal+=batch.length;batch=[];};
 for(const file of index.files){for await(const text of lines(file)){if(generation!==index.generation)return;if(index.matcher(text))batch.push(id+1);id++;if(batch.length>=512)flush();if(id%2000===0){flush();index.queryProcessed=id;await new Promise(setImmediate);}}}
 if(generation!==index.generation)return;flush();if(id!==index.total)throw Error('源文件行数已变化，请重新打开');index.queryProcessed=id;index.indexing=false;await require('./file-cache.cjs').save(index,generation);index.onStateChange?.();
}
module.exports={lines,scan};
