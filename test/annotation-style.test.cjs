const {test}=require('node:test'),assert=require('node:assert/strict');const {normalizeStyle}=require('../src/annotation-style.cjs');
test('note appearance preserves legacy positions and validates colors, widths and line styles',()=>{
 const legacy=normalizeStyle({line:'elbow',dx:null,dy:null});assert.equal(legacy.dotSize,10);assert.equal(legacy.lineWidth,1.5);assert.equal(legacy.bubbleColor,null);
 const custom=normalizeStyle({...legacy,dotColor:'#abcdef',lineDash:'dashed',pointDx:35,bubbleWidth:4});assert.equal(custom.pointDx,35);assert.equal(custom.lineDash,'dashed');
 for(const changes of [{lineColor:'url(x)'},{dotSize:100},{lineWidth:0},{bubbleDash:'other'},{pointDx:Infinity}])assert.throws(()=>normalizeStyle({...legacy,...changes}));
});
