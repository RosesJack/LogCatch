// 中文说明：回归验证：严格识别已知日志格式的级别，避免将任意正文误判为级别。
const {test}=require('node:test');const assert=require('node:assert/strict');
const {logLevel}=require('../src/log-level.js');const {matches}=require('../src/core.cjs');
test('structured Android/HiLog and timestamped file headers identify severity',()=>{
 for(const level of ['V','D','I','W','E','F'])for(const text of [
  `12-04 12:34:56.123 123 456 ${level} Tag: message`,
  `2026-12-04 12:34:56.123456 1000 123 456 ${level} Tag: message`,
  `04-19 17:02:14.735 5394 5394 ${level} A03200/test_server/testTag: message`,
  `${level}/ActivityManager( 585): message`,`${level}/Tag: message`,
  `12-04 12:34:56.123 ${level}/Tag(123): message`,
  `12:34:56.123 123 ${level} Tag: message`
 ])assert.equal(logLevel(text),level,text);
 for(const [name,level]of [['VERBOSE','V'],['TRACE','V'],['DEBUG','D'],['INFO','I'],['WARN','W'],['WARNING','W'],['ERROR','E'],['FATAL','F']]){
  assert.equal(logLevel(`2026-12-04T12:34:56.123+08:00 [${name}] message`),level);
  assert.equal(logLevel(`[2026-12-04 12:34:56.123] [${name}] message`),level);
  assert.equal(logLevel(`2026-12-04 12:34:56.123 ${name} [worker] app.Logger - message`),level);
 }
 assert.equal(logLevel('A/Tag(123): assertion'),'F');
 assert.equal(logLevel('12-04 12:34:56.123 123 456 I Tag: ERROR fatal W E D'),'I');
});
test('ordinary text, malformed headers and continuation lines stay unclassified',()=>{
 for(const text of ['error: connection failed','ERROR failed','[ERROR] failed','INFO: help','E message','E/Tag without colon','at com.error.Error.run(Error.java:1)','    caused by ERROR','prefix 12-04 12:34:56.123 123 456 E Tag: message','12-04 25:34:56.123 123 456 E Tag: message','13-04 12:34:56.123 123 456 E Tag: message','12-04 12:34:56.123 123 456 E missing-tag','12-04 12:34:56.123 123 456 E    : message','12-04 12:34:56.123 123 456 X Tag: message','2026-12-04T12:34:56.123 error: prose','[12:34:56.123 [ERROR] broken','12:34:56.123] [ERROR] broken','x'.repeat(16384)+' E/Tag: text']){
  assert.equal(logLevel(text),'',text.slice(0,100));assert.equal(matches(text,[],'any',false,{level:'D'}),false);
 }
});
