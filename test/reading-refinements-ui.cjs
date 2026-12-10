// 检查空态光标、文件加载提示、条件字重和收藏卡片；两种语言共用相同交互验证。
const { _electron } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  for (const language of ['zh-CN', 'en']) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-reading-refine-'));
    const file = path.join(dir, 'plain.txt');
    fs.writeFileSync(file, 'plain log text\nsecond line\n');
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ language }));
    const app = await _electron.launch({
      executablePath: process.env.LOGCATCH_EXECUTABLE,
      args: [...(process.env.LOGCATCH_EXECUTABLE ? [] : ['.']), ...(language === 'en' ? [file] : []), '--user-data-dir=' + dir],
    });
    try {
      const p = await app.firstWindow();
      await p.waitForFunction(() => typeof views !== 'undefined' && views.all.data);
      if (language === 'en')
        assert.equal(await p.evaluate(() => window.logcatch.initialTheme.loadingFiles), true);
      await p.evaluate(() => api.clear({ confirmed: true }));
      await p.waitForFunction(() => views.all.data?.count === 0 && !projectLoading);
      assert.equal(
        await p.locator('#all-body .empty').evaluate((node) => node.isContentEditable),
        false,
      );
      assert.equal(await p.locator('#all-body').getAttribute('contenteditable'), 'false');
      await p.evaluate(() => {
        window.loadingEvents = [];
        api.onProjectLoad((state) => {
          if (state.loading)
            loadingEvents.push($('all-body').querySelector('.empty > span')?.textContent);
        });
      });
      await app.evaluate(({ dialog }, file) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] });
      }, file);
      await p.click('#toolbar-open');
      await p.waitForFunction(() => views.all.data?.count === 2);
      assert.ok(await p.evaluate(() => loadingEvents.includes(L('fileLoadingTitle'))));
      assert.equal(
        await p
          .locator('#all-body .log-text')
          .first()
          .evaluate((node) => node.isContentEditable),
        true,
      );
      assert.equal(
        await p
          .locator('#all-body .file-source')
          .first()
          .evaluate((node) => node.isContentEditable),
        false,
      );
      assert.equal(
        await p
          .locator('#all-body .line-no')
          .first()
          .evaluate((node) => node.isContentEditable),
        false,
      );
      await p.evaluate(async () => {
        await api.favorites({
          type: 'save',
          name: 'Internal favorite name',
          description: 'Description',
          rules: [
            { text: 'Alpha', color: '#ff0000' },
            { text: 'Beta', color: '#123456', join: 'all' },
          ],
          mode: 'any',
        });
        rules = [{ text: 'Alpha', color: '#ff0000' }];
        renderRules();
      });
      assert.equal(
        await p.locator('#rules .rule-text').evaluate((node) => getComputedStyle(node).fontWeight),
        '700',
      );
      await p.click('#favorites-toggle');
      await p.waitForFunction(() => !!document.querySelector('.favorite-card'));
      const card = p.locator('.favorite-card').first();
      assert.equal(
        await card.evaluate((node) => node.firstElementChild.className),
        'favorite-tags',
      );
      assert.equal(await card.locator('.favorite-item-name').isVisible(), false);
      assert.equal(await card.locator('.favorite-tags span').first().textContent(), 'Alpha');
      const aligned = await card.evaluate(
        (node) =>
          Math.abs(
            node.querySelector('.favorite-tags').getBoundingClientRect().left -
              node.querySelector('.favorite-item-description').getBoundingClientRect().left,
          ) < 1,
      );
      assert.ok(aligned);
      await card.screenshot({ path: `dist/favorite-refinement-${language}.png` });
      await card
        .locator('button')
        .filter({ hasText: language === 'en' ? /^Rename$/ : /^重命名$/ })
        .click();
      assert.equal(await card.locator('.favorite-item-name').isVisible(), true);
      await p.fill('.favorite-item-name', 'Updated name');
      await p.keyboard.press('Enter');
      await p.waitForFunction(
        () =>
          document.querySelector('.favorite-item-name')?.value === 'Updated name' &&
          document.querySelector('.favorite-item-name')?.hidden,
      );
      await p.click('#favorites-close');
      await p.evaluate(() => {
        paused = true;
        projectLoading = true;
        renderView('all', { rows: [], count: 0, pages: 1, page: 1, revision }, true);
      });
      assert.equal(
        await p.locator('#all-body .empty > span').textContent(),
        language === 'en' ? 'Loading logs…' : '正在加载日志…',
      );
      assert.equal(
        await p.locator('#all-body .empty small').getAttribute('data-loading-hint'),
        'true',
      );
      assert.equal(
        await p.locator('#all-body .empty').evaluate((node) => node.isContentEditable),
        false,
      );
      console.log('PASS reading refinements: ' + language);
    } finally {
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
