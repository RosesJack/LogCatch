// 窗口查找遍历所有页，区分两块面板的范围，并等待筛选完成后再判定无匹配。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { findNearest } = require('../src/global-find.cjs');
const { locate } = require('../src/navigation.cjs');
test('find scopes and ranks remain within their panel across pages and wrap', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE logs(id INTEGER PRIMARY KEY,text TEXT,matched INTEGER)');
  const insert = db.prepare('INSERT INTO logs VALUES(?,?,?)');
  for (let id = 1; id <= 4000; id++)
    insert.run(id, [22, 3333, 3999].includes(id) ? 'needle target' : 'ordinary', +(id % 3 === 0));
  const find = (args) =>
    findNearest({ db, fileMode: false, query: 'needle', anchor: 1000, ...args });
  assert.equal((await find()).match.id, 3333);
  assert.equal((await find({ filtered: true })).match.id, 3333);
  assert.equal((await find({ filtered: true, anchor: 3333, offset: 6 })).match.id, 3999);
  assert.equal((await find({ filtered: true, anchor: 3999, offset: 6 })).match.id, 3333);
  assert.equal((await find({ anchor: 1000, direction: -1 })).match.id, 22);
  assert.equal((await find({ filtered: true, anchor: 1000, direction: -1 })).match.id, 3999);
  assert.equal(locate(db, 'logs', { line: 3333 }, 100, 1).page, 34);
  assert.equal(locate(db, 'logs', { line: 3333, filtered: true }, 50, 1).page, 23);
  assert.throws(() => locate(db, 'logs', { line: 22, filtered: true }, 50, 1));
  db.close();
});
test('literal spacing reports a useful hint after scanning every page without changing regex semantics', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE logs(id INTEGER PRIMARY KEY,text TEXT,matched INTEGER)');
  db.prepare('INSERT INTO logs VALUES(313678,?,1)').run('error: connection timeout  trace=313678');
  const find = (query, options = {}) =>
    findNearest({ db, fileMode: false, query, options, anchor: 1 });
  const missing = await find('onnection timeout trace=31367');
  assert.equal(missing.match, null);
  assert.equal(missing.searchedAllPages, true);
  assert.equal(missing.whitespaceMismatch, true);
  assert.equal((await find('onnection timeout  trace=31367')).match.id, 313678);
  assert.equal((await find('onnection timeout\\s+trace=31367', { regex: true })).match.id, 313678);
  assert.equal((await find('onnection timeout  trace=31367', { scope: 'word' })).match, null);
  db.close();
});
test('a row indexed behind the search cursor is checked before declaring zero results', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(
    "CREATE TABLE logs(id INTEGER PRIMARY KEY,text TEXT,matched INTEGER); INSERT INTO logs VALUES(1,'needle',0),(2000,'other',1)",
  );
  let indexing = true;
  setTimeout(() => {
    db.exec('UPDATE logs SET matched=1 WHERE id=1');
    indexing = false;
  }, 30);
  const result = await findNearest({
    db,
    fileMode: false,
    query: 'needle',
    filtered: true,
    anchor: 1000,
    isIndexing: () => indexing,
  });
  assert.equal(result.match.id, 1);
  db.close();
});
