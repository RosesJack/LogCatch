// 中文说明：回归验证：计算气泡布局与避让，尽量保留可见的锚点和指向关系。
const {test}=require('node:test'),assert=require('node:assert/strict');const {layout,overlap}=require('../src/annotation-layout.js');
test('adjacent note boxes do not overlap and retain uncovered row anchors',()=>{
 const items=Array.from({length:12},(_,i)=>({anchorY:80+i*25,width:160+i%3*50,height:38+i%2*20}));const result=layout(items,900,700);assert.equal(result.length,items.length);
 for(const a of result){assert.ok(a.x>=0&&a.x+a.width<=900);assert.ok(a.y>=0&&a.y+a.height<=700);for(const b of result){if(a!==b)assert.equal(overlap(a,b),false);assert.equal(a.anchorX>b.x-5&&a.anchorX<b.x+b.width+5&&a.anchorY>b.y-5&&a.anchorY<b.y+b.height+5,false);}}
});
