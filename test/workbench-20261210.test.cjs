// 验证混合逻辑、跨页查找、取消、采集上限和 350 文件索引，不访问用户缓存。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { normalizeRules, matches, compileMatcher } = require('../src/core.cjs');
const { findNearest } = require('../src/global-find.cjs');
test('mixed conditions are left associative across case, regex, words, negation and disabled terms', () => {
  for (const regex of [false, true])
    for (const sensitive of [false, true])
      for (const wholeWord of [false, true]) {
        const rules = normalizeRules([
          { text: 'A' },
          { text: 'B', join: 'any' },
          { text: 'C', join: 'all' },
        ]);
        const compiled = compileMatcher(rules, 'any', sensitive, { regex, wholeWord });
        for (const [text, expected] of [
          ['A', false],
          ['A C', true],
          ['B C', true],
          ['B', false],
          ['C', false],
        ]) {
          assert.equal(matches(text, rules, 'any', sensitive, { regex, wholeWord }), expected);
          assert.equal(compiled(text), expected);
        }
        rules[2].disabled = true;
        assert.equal(matches('A', rules, 'any', sensitive, { regex, wholeWord }), true);
        rules[2].disabled = false;
        rules[2].negate = true;
        assert.equal(matches('A', rules, 'any', sensitive, { regex, wholeWord }), true);
        assert.equal(matches('A C', rules, 'any', sensitive, { regex, wholeWord }), false);
      }
  assert.equal(normalizeRules(Array(30).fill({ text: 'a' })).length, 30);
  assert.throws(() => normalizeRules(Array(31).fill({ text: 'a' })));
});
test('global find navigates beyond pages, wraps, honors caret offsets and cancels', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE logs(id INTEGER PRIMARY KEY,text TEXT)');
  const insert = db.prepare('INSERT INTO logs VALUES(?,?)');
  for (let i = 1; i <= 2000; i++)
    insert.run(i, [10, 1500].includes(i) ? 'hit twice hit' : 'ordinary');
  const find = (options) => findNearest({ db, fileMode: false, query: 'hit', ...options });
  assert.equal((await find({ anchor: 1000 })).match.id, 1500);
  assert.equal((await find({ anchor: 1000, direction: -1 })).match.id, 10);
  assert.equal((await find({ anchor: 1500, offset: 3 })).match.start, 10);
  assert.equal((await find({ anchor: 1500, offset: 13 })).match.id, 10);
  assert.equal((await find({ anchor: 10, offset: 0, direction: -1 })).match.id, 1500);
  assert.equal((await findNearest({ db, fileMode: false, query: 'missing' })).match, null);
  await assert.rejects(find({ cancelled: () => true }));
  db.close();
});
test('capture defaults and first-reached limit', () => {
  const { normalizeLimits, stopReason } = require('../src/capture-limits.cjs');
  assert.deepEqual(normalizeLimits(), { hours: 2, gib: 10 });
  assert.equal(stopReason({ elapsed: 1, diskBytes: 1 }), '');
  assert.ok(stopReason({ elapsed: 7200000, diskBytes: 1 }));
  assert.ok(stopReason({ elapsed: 1, diskBytes: 10 * 1073741824 }));
  assert.deepEqual(normalizeLimits({ hours: -1, gib: Infinity }), { hours: 2, gib: 10 });
});
test('350-file import retains every file and query result with bounded open handles', async () => {
  const { FileIndex } = require('../src/files.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-350-'));
  const index = new FileIndex(path.join(dir, 'index.sqlite'));
  try {
    const paths = Array.from({ length: 350 }, (_, i) => {
      const file = path.join(dir, `${i}.txt`);
      fs.writeFileSync(file, `2026-12-10 10:00:00 file${i}\nmatch${i}\n`);
      return file;
    });
    index.start(paths, { rules: [{ text: 'match' }], mode: 'any', sensitive: false }, 1);
    const deadline = Date.now() + 20000;
    while (index.indexing && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(index.error, '');
    assert.equal(index.indexing, false);
    assert.equal(index.total, 700);
    assert.equal(index.matchedTotal, 350);
    for (const row of index.db.prepare('SELECT * FROM lines').all()) assert.ok(index.text(row));
    assert.ok(index.handles.size <= 16);
  } finally {
    index.cancel();
    index.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test('English resources cover all source keys without untranslated Chinese', () => {
  const zh = require('../src/locales/zh-CN.json'),
    en = require('../src/locales/en.json');
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  for (const value of Object.values(en)) assert.ok(!/[\u4e00-\u9fff]/.test(value));
});

test('canceled imports never save a partial index as complete and can search again', async () => {
  const { FileIndex } = require('../src/files.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-partial-cache-'));
  const file = path.join(dir, 'source.txt');
  const index = new FileIndex(path.join(dir, 'index.sqlite'));
  try {
    fs.writeFileSync(file, 'target '.repeat(10).concat('\n').repeat(80000));
    index.start([file], { rules: [], mode: 'any' }, 1);
    const deadline = Date.now() + 10000;
    while (!index.total && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 1));
    index.cancel();
    assert.ok(index.total > 0 && index.total < 80000);
    index.configure({ rules: [], mode: 'any' }, 2);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(require('../src/file-cache.cjs').read(index), null);
    index.configure({ rules: [{ text: 'target' }], mode: 'any' }, 3);
    while (index.indexing && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(index.error, '');
    assert.equal(index.total, 80000);
    assert.equal(index.matchedTotal, 80000);
    assert.equal(index.complete, true);
    // 旧版本曾可能把中断索引标为完整；恢复时必须识别并重建。
    const cache = require('../src/file-cache.cjs');
    while (!cache.read(index) && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 5));
    const cached = cache.read(index);
    index.db.exec('DELETE FROM lines WHERE id>1000');
    cached.total = cached.matchedTotal = 1000;
    index.db.prepare('UPDATE cache_state SET value=? WHERE id=1').run(JSON.stringify(cached));
    index.start([file], { rules: [{ text: 'target' }], mode: 'any' }, 4);
    while (index.indexing && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(index.total, 80000);
    assert.equal(index.matchedTotal, 80000);
  } finally {
    index.cancel();
    index.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
