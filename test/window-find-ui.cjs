// 回归窗口跨页查找：全量/命中范围、前后与环绕、空格提示，以及定位后不切换面板。
const { _electron } = require('@playwright/test');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  assert = require('node:assert/strict');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-window-find-'));
  if (process.env.LOGCATCH_LANGUAGE)
    fs.writeFileSync(
      path.join(dir, 'settings.json'),
      JSON.stringify({ language: process.env.LOGCATCH_LANGUAGE }),
    );
  const file = path.join(dir, 'source.txt');
  fs.writeFileSync(
    file,
    Array.from({ length: 6000 }, (_, n) => {
      const id = n + 1;
      if (id === 41) return 'drop excluded needle connection timeout  trace=313671';
      if (id === 5500) return 'keep connection timeout  trace=313678';
      if (id === 5998) return 'keep connection timeout  trace=313679';
      return (id % 2 === 0 ? 'keep' : 'drop') + ' ordinary ' + id;
    }).join('\n'),
  );
  const app = await _electron.launch({
    executablePath: process.env.LOGCATCH_EXECUTABLE,
    args: [...(process.env.LOGCATCH_EXECUTABLE ? [] : ['.']), file, '--user-data-dir=' + dir],
  });
  try {
    const p = await app.firstWindow();
    await p.waitForFunction(() => typeof views !== 'undefined' && views.all.data?.count === 6000);
    await p.click('#all-find-toggle');
    assert.equal(
      await p.locator('#all-find-query').evaluate((node) => node.nextElementSibling.id),
      'all-find-search',
    );
    assert.equal(
      await p.locator('#all-find-search svg').evaluate((node) => node.outerHTML),
      await p.locator('#apply svg').evaluate((node) => node.outerHTML),
    );
    await p.fill('#all-find-query', 'onnection timeout trace=313678');
    await p.waitForTimeout(450);
    assert.equal(
      await p.locator('#all-find-count').textContent(),
      await p.evaluate(() => L('findReady')),
    );
    assert.equal(await p.evaluate(() => views.all.page), 1);
    await p.click('#all-find-search');
    await p.waitForFunction(() => $('all-find-count').textContent === L('findSpacingMismatch'));
    assert.equal(
      await p.locator('#all-find-count').getAttribute('title'),
      await p.evaluate(() => L('findSpacingHint')),
    );
    await p.fill('#all-find-query', 'onnection timeout  trace=313678');
    await p.check('#all-find-case');
    await p.waitForTimeout(450);
    assert.equal(
      await p.locator('#all-find-count').textContent(),
      await p.evaluate(() => L('findReady')),
    );
    assert.equal(await p.evaluate(() => views.all.page), 1);
    await p.press('#all-find-query', 'Enter');
    await p.waitForFunction(
      () =>
        $('all-find-count').textContent === L('text0517') &&
        $('all-body').querySelector('.find-current')?.closest('.log-row').dataset.id === '5500',
    );
    assert.ok(await p.evaluate(() => views.all.page > 1));
    await p.click('#all-find-close');
    await p.fill('#keyword', 'keep');
    await p.press('#keyword', 'Enter');
    await p.waitForFunction(() => views.hit.data?.count === 3000 && !views.hit.data.indexing);
    await p.click('#hit-find-toggle');
    await p.fill('#hit-find-query', 'onnection timeout  trace=31367');
    await p.press('#hit-find-query', 'Enter');
    const located = async (id) =>
      p.waitForFunction(
        (id) =>
          $('hit-find-count').textContent === L('text0517') &&
          $('hit-body').querySelector('.find-current')?.closest('.log-row').dataset.id ===
            String(id),
        id,
      );
    await located(5500);
    assert.equal(await p.evaluate(() => displayOptions.layout), 'hit');
    assert.equal(
      await p.evaluate(() => views.hit.page),
      await p.evaluate(() => Math.ceil(2750 / pageSizes.hit)),
    );
    await p.click('#hit-find-next');
    await located(5998);
    await p.click('#hit-find-prev');
    await located(5500);
    await p.click('#hit-find-next');
    await located(5998);
    await p.click('#hit-find-next');
    await located(5500);
    await p.fill('#hit-find-query', 'excluded needle');
    await p.press('#hit-find-query', 'Enter');
    await p.waitForFunction(() => $('hit-find-count').textContent === L('text0516'));
    assert.equal(await p.evaluate(() => displayOptions.layout), 'hit');
    assert.equal(
      await p.locator('#hit-find-count').evaluate((node) => node.classList.contains('find-busy')),
      false,
    );
    console.log(
      'PASS all-page find, late-page navigation, filtered ranks, next/previous/wrap, literal spacing and stable panel',
    );
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
