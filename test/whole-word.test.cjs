// 中文说明：回归验证：验证 whole-word.test 对应功能的正常流程、状态同步及边界情况。
const {test}=require('node:test'),assert=require('node:assert/strict');
const {matches}=require('../src/core.cjs');
test('whole-word filtering handles literals, regex and Unicode boundaries',()=>{
 const rules=[{text:'error'}];
 assert.equal(matches('errors error_code',rules,'any',false,{wholeWord:true}),false);
 assert.equal(matches('ERROR: retry',rules,'any',false,{wholeWord:true}),true);
 assert.equal(matches('错误error',rules,'any',false,{wholeWord:true}),false);
 assert.equal(matches('err42', [{text:'err\\d+'}],'all',false,{regex:true,wholeWord:true}),true);
 assert.equal(matches('xerr42', [{text:'err\\d+'}],'all',false,{regex:true,wholeWord:true}),false);
});
