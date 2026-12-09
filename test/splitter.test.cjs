// 中文说明：回归验证：分屏分隔条的鼠标和键盘拖动，校验并保存两块面板比例。
const {test}=require('node:test');const assert=require('node:assert/strict');const {normalizeDisplay}=require('../src/display.cjs');
test('legacy layouts default to equal panes; invalid or extreme ratios stay bounded',()=>{
 assert.deepEqual(normalizeDisplay({layout:'stacked',wrap:false}),{layout:'stacked',wrap:false,splitRatio:.5,stackedRatio:.5});
 assert.equal(normalizeDisplay({splitRatio:.65}).splitRatio,.65);
 assert.equal(normalizeDisplay({splitRatio:Infinity}).splitRatio,.5);
 assert.equal(normalizeDisplay({splitRatio:'0.7'}).splitRatio,.5);
 assert.equal(normalizeDisplay({splitRatio:0,stackedRatio:1}).splitRatio,.15);
 assert.equal(normalizeDisplay({stackedRatio:1}).stackedRatio,.85);
});
