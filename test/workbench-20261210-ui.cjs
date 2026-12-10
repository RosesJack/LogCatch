// 真实界面回归：350 文件、跨页查找、只读光标、主题/语言和反复清理后重新采集。
const { _electron } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-workbench-ui-'));
  const files = Array.from({ length: 350 }, (_, i) => {
    const file = path.join(dir, `${i}.txt`);
    fs.writeFileSync(file, `2026-12-10 10:00:00 file${i}\nneedle${i}\n`);
    return file;
  });
  const app = await _electron.launch({ args: ['.', '--user-data-dir=' + dir] });
  try {
    const p = await app.firstWindow();
    async function waitAsync(predicate) {
      const deadline = Date.now() + 30000;
      while (Date.now() < deadline) {
        if (await p.evaluate(predicate)) return;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      throw Error('Async UI state timed out: ' + predicate.toString());
    }
    const errors = [];
    p.on('pageerror', (error) => errors.push(error.message));
    await p.waitForFunction(() => typeof views !== 'undefined' && window.initialLayoutReady);
    await app.evaluate(({ dialog }, paths) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths });
    }, files);
    await p.click('#toolbar-open');
    await p.waitForFunction(() => views.all.data?.count === 700, { timeout: 30000 });
    assert.equal((await p.evaluate(() => api.stats())).files.length, 350);
    await p.click('#device-toggle');
    assert.equal(await p.locator('.process-search').isVisible(), true);
    await p.evaluate(() => {
      const select = $('process-filter');
      select.add(new Option('com.example.very.long.package.process · 9999', '9999'));
      select.value = '9999';
      select.dispatchEvent(new Event('change'));
    });
    assert.match(await p.locator('#process-search').getAttribute('title'), /com.example/);
    await p.evaluate(() => {
      $('process-filter').value = '';
    });
    await p.evaluate(() => changeDisplay({ ...displayOptions, layout: 'all' }));
    await p.click('#all-find-toggle');
    await p.fill('#all-find-query', 'needle349');
    await p.press('#all-find-query', 'Enter');
    await p.waitForFunction(
      () =>
        views.all.data?.rows.some((r) => r.text === 'needle349') &&
        $('all-find-count').textContent.includes('已定位'),
    );
    assert.equal(await p.locator('#all-body').getAttribute('contenteditable'), 'true');
    const editableLine = p.locator('#all-body .log-text').first();
    const originalText = await editableLine.textContent();
    await editableLine.click();
    await p.keyboard.type('should-not-edit');
    assert.equal(await editableLine.textContent(), originalText);
    await p.evaluate(() => getSelection().removeAllRanges());
    await p.click('#all-find-close');
    await p.evaluate(async () => {
      const [first, second] = views.all.data.rows;
      await api.annotations({ key: first.noteKey, text: 'default red', row: first });
      const defaults = await api['annotation-style']();
      if (defaults[first.noteKey].dotColor !== '#ff0000')
        throw Error('Annotation default is not red');
      await api['annotation-style']({
        key: first.noteKey,
        value: { ...defaults[first.noteKey], dotColor: '#123456', lineColor: '#123456' },
      });
      await api.annotations({ key: second.noteKey, text: 'remembered style', row: second });
      const next = await api['annotation-style']();
      if (next[second.noteKey].dotColor !== '#123456')
        throw Error('Annotation style was not remembered');
      rules = [
        { text: 'one', color: '#ff0000' },
        { text: 'two', color: '#123456', join: 'all' },
      ];
      renderRules();
      $('keyword').value = 'three';
      $('favorite-name').value = 'Complete set';
      $('favorite-save').click();
    });
    await waitAsync(async () =>
      (await api.favorites({ type: 'list' })).some(
        (item) =>
          item.name === 'Complete set' && item.rules.length === 3 && item.rules[1].join === 'all',
      ),
    );

    for (let i = 0; i < 5; i++) {
      await p.evaluate(() => api.clear({ confirmed: true }));
      await p.waitForFunction(() => views.all.data?.count === 0);
      await p.evaluate(async () => {
        $('keyword').value = 'error';
        $('apply').click();
        await api.start({ kind: 'demo' });
      });
      await p.waitForFunction(
        () => views.all.data?.count > 0 && $('apply').dataset.pending !== 'true',
      );
      await p.evaluate(() => api.stop());
    }
    // 同时触发清理、查询和播放，验证项目生命周期队列没有死锁。
    await p.evaluate(async () => {
      await Promise.all([
        api.clear({ confirmed: true }),
        api.rules({ rules: [{ text: 'error' }], mode: 'any' }),
        api.start({ kind: 'demo' }),
      ]);
    });
    await waitAsync(async () => (await api.stats()).running && views.all.data?.count > 0);
    await p.evaluate(() => api.stop());
    await p.evaluate(() => api['capture-limits']({ hours: 0.01, gib: 10 }));
    await p.evaluate(() => api.start({ kind: 'demo' }));
    await app.evaluate(() => {
      global.__realNow = Date.now;
      const current = Date.now();
      Date.now = () => current + 36001;
    });
    await waitAsync(async () => {
      const stats = await api.stats();
      return !stats.running && stats.captureReason.includes('时长');
    });
    await app.evaluate(() => {
      Date.now = global.__realNow;
    });
    await p.evaluate(() => api['capture-limits']({ hours: 2, gib: 0.01 }));
    await p.evaluate(() => api.start({ kind: 'demo' }));
    await app.evaluate(({ app }) => {
      const fs = process.getBuiltinModule('fs'),
        path = process.getBuiltinModule('path');
      const root = path.join(app.getPath('userData'), 'projects');
      for (const name of fs.readdirSync(root)) {
        const dir = path.join(root, name),
          meta = JSON.parse(fs.readFileSync(path.join(dir, 'project.json'), 'utf8'));
        if (meta.pid === process.pid)
          fs.writeFileSync(path.join(dir, 'limit-test.bin'), Buffer.alloc(12 * 1048576));
      }
    });
    await waitAsync(async () => {
      const stats = await api.stats();
      return !stats.running && stats.captureReason.includes('空间');
    });
    await p.evaluate(() => api['capture-limits']({ hours: 2, gib: 10 }));
    await p.evaluate(() => api.theme({ preset: 'light', background: '#f6f8fb' }));
    assert.equal((await p.evaluate(() => api.settings())).theme.background, '#ffffff');
    await p.evaluate(() => api.preferences({ language: 'en' }));
    await p.waitForFunction(
      () => document.documentElement.lang === 'en' && typeof views !== 'undefined',
    );
    assert.equal(
      await p.locator('#keyword').getAttribute('placeholder'),
      'Keyword, Enter to search',
    );
    assert.equal(await p.locator('#preferences-open').textContent(), 'Language and capture limits');
    assert.equal(
      await p.locator('#all-body').evaluate((node) => getComputedStyle(node).backgroundColor),
      'rgb(255, 255, 255)',
    );
    await p.screenshot({ path: 'dist/workbench-en-light.png' });
    assert.deepEqual(errors, []);
    console.log(
      'PASS 350 files, process visibility/tooltip, project find, caret, five clear/restart cycles, concurrent lifecycle, both capture limits and English UI',
    );
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
