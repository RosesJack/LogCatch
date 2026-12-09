// 中文说明：回归验证：标注点与气泡连线寻路，减少遮挡并支持直线或折线路径。
const {test}=require('node:test'),assert=require('node:assert/strict');const {route,crosses}=require('../src/annotation-route.js');
test('leaders bend around blocking bubbles instead of crossing them',()=>{
 const target={x:350,y:220,width:150,height:36,anchorY:60},obstacle={x:280,y:100,width:280,height:80};const points=route(target,[target,obstacle],650,400);assert.ok(points);assert.ok(points.length>=3);assert.equal(points[0][1],60);for(let i=1;i<points.length;i++){assert.ok(points[i][0]===points[i-1][0]||points[i][1]===points[i-1][1]);assert.equal(crosses(points[i-1],points[i],obstacle),false);}
});
