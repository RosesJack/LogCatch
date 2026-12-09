// 中文说明：项目缓存管理弹框：统计、打开历史项目、确认清理及同步反馈。
(() => {
  const button = document.createElement('button');
  button.id = 'project-cache-manager';
  button.title = '项目管理与缓存';
  button.setAttribute('aria-label', button.title);
  button.textContent = button.title;
  button.setAttribute('role', 'menuitem');
  const moreMenu = document.querySelector(
    '.compact-menu [data-target="about-toggle"]',
  ).parentElement;
  const aboutItem = moreMenu.querySelector('[data-target="about-toggle"]');
  moreMenu.insertBefore(button, aboutItem);
  moreMenu.append(aboutItem);
  const overlay = document.createElement('div');
  overlay.className = 'project-cache-overlay';
  overlay.hidden = true;
  overlay.innerHTML =
    '<section class="project-cache-dialog" role="dialog" aria-modal="true" aria-labelledby="project-cache-title"><div class="project-cache-head"><strong id="project-cache-title">项目管理与缓存</strong><button id="project-cache-close" aria-label="关闭缓存管理">×</button></div><p>已关闭的项目可在新窗口打开；文件项目优先复用已完成的索引与查询结果，源文件变化时更新，标注保留。清理项目会删除日志缓存、索引和标注，不删除原日志、设置或收藏。</p><div id="project-cache-total"></div><div id="project-cache-list"></div><div id="project-cache-confirm" hidden><p id="project-cache-warning"></p><button id="project-cache-accept">确认清理</button><button id="project-cache-cancel">取消</button></div><div class="project-cache-actions"><button id="project-cache-refresh">刷新占用</button><button id="project-cache-selected">清理所选项目</button><button id="project-cache-all">清理全部可清理项目</button></div><div id="project-cache-state" role="status"></div></section>';
  document.body.append(overlay);
  let rows = [],
    busy = false,
    pending = [];
  const size = (bytes) =>
    bytes < 1048576
      ? (bytes / 1024).toFixed(1) + ' KiB'
      : bytes < 1073741824
        ? (bytes / 1048576).toFixed(1) + ' MiB'
        : (bytes / 1073741824).toFixed(2) + ' GiB';
  async function load() {
    rows = await api['project-caches']();
    const list = $('project-cache-list');
    list.replaceChildren();
    $('project-cache-total').textContent =
      rows.length + ' 个项目 · 缓存合计 ' + size(rows.reduce((n, r) => n + r.bytes, 0));
    for (const row of rows) {
      const card = document.createElement('article'),
        heading = document.createElement('label'),
        check = document.createElement('input');
      check.type = 'checkbox';
      check.value = row.id;
      check.disabled = row.active && !row.current;
      const title = document.createElement('strong');
      title.textContent =
        (row.createdAt ? new Date(row.createdAt).toLocaleString() + ' · ' : '') +
        (row.files.length
          ? row.files
              .map((f) => f.split(/[\\/]/).at(-1))
              .slice(0, 2)
              .join('、') + (row.files.length > 2 ? ' 等 ' + row.files.length + ' 个文件' : '')
          : row.source);
      heading.append(check, title);
      const info = document.createElement('div');
      info.textContent =
        size(row.bytes) +
        (row.current ? ' · 当前窗口' : row.active ? ' · 其他窗口使用中' : ' · 已关闭');
      const details = document.createElement('details'),
        summary = document.createElement('summary');
      summary.textContent = '文件与缓存明细';
      const text = document.createElement('pre');
      text.textContent =
        [...row.files, ...row.breakdown.map((f) => f.name + '  ' + size(f.bytes))].join('\n') ||
        '暂无缓存';
      details.append(summary, text);
      const open = document.createElement('button');
      open.textContent = row.current ? '当前窗口' : row.active ? '切换到窗口' : '打开项目';
      open.disabled = row.current || row.id === 'legacy';
      open.dataset.open = 'true';
      open.onclick = async () => {
        open.disabled = true;
        open.textContent = '正在打开…';
        try {
          let result = await api['project-open']({ id: row.id });
          const requestId = result.requestId;
          $('project-cache-state').textContent =
            result.state === 'current'
              ? '该项目就是当前窗口。'
              : '正在显示项目窗口，日志在目标窗口内加载…';
          while (result.state === 'opening') {
            await new Promise((resolve) => setTimeout(resolve, 150));
            result = await api['project-window-state']({
              requestId: result.requestId || requestId,
            });
            if (result.state === 'failed') throw Error(result.message);
          }
          $('project-cache-state').textContent =
            result.state === 'current'
              ? '该项目就是当前窗口。'
              : '项目窗口已显示，日志将在目标窗口内加载。';
          await load();
        } catch (e) {
          $('project-cache-state').textContent = e.message;
          open.disabled = false;
          open.textContent = row.active ? '切换到窗口' : '打开项目';
        }
      };
      const clear = document.createElement('button');
      clear.textContent = '清理此项目';
      clear.disabled = check.disabled;
      clear.onclick = () => confirm([row.id]);
      card.append(heading, info, details, open, clear);
      list.append(card);
    }
  }
  function confirm(ids) {
    if (busy) return;
    pending = ids;
    if (!ids.length) {
      $('project-cache-state').textContent = '请选择可清理的项目。';
      return;
    }
    $('project-cache-warning').textContent =
      '清理 ' +
      ids.length +
      ' 个项目的缓存和标注？' +
      (ids.some((id) => rows.find((r) => r.id === id)?.current)
        ? '当前项目将停止采集或文件加载，日志视图会清空。'
        : '') +
      '原始日志文件保留。';
    $('project-cache-confirm').hidden = false;
    $('project-cache-accept').focus();
    $('project-cache-confirm').scrollIntoView({ block: 'nearest' });
  }
  const close = () => {
    if (busy) return;
    overlay.hidden = true;
    $('toolbar-more').focus();
  };
  button.onclick = async () => {
    $('toolbar-more').click();
    overlay.hidden = false;
    $('project-cache-state').textContent = '正在统计…';
    try {
      await load();
      $('project-cache-state').textContent = '';
    } catch (e) {
      $('project-cache-state').textContent = e.message;
    }
  };
  $('project-cache-close').onclick = close;
  $('project-cache-refresh').onclick = () =>
    load().catch((e) => ($('project-cache-state').textContent = e.message));
  $('project-cache-cancel').onclick = () => {
    $('project-cache-confirm').hidden = true;
    pending = [];
  };
  $('project-cache-selected').onclick = () =>
    confirm([...overlay.querySelectorAll('input:checked')].map((n) => n.value));
  $('project-cache-all').onclick = () =>
    confirm(rows.filter((r) => !r.active || r.current).map((r) => r.id));
  $('project-cache-accept').onclick = async () => {
    if (busy) return;
    busy = true;
    $('project-cache-state').textContent = '正在清理项目缓存…';
    overlay.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      await api['project-cache-clear']({ ids: pending, confirmed: true });
      await window.reloadAnnotations?.();
      $('project-cache-confirm').hidden = true;
      await load();
      $('project-cache-state').textContent = '已清理所选项目。';
    } catch (e) {
      $('project-cache-state').textContent = e.message;
    } finally {
      busy = false;
      overlay.querySelectorAll('button').forEach((b) => (b.disabled = false));
      for (const card of $('project-cache-list').children) {
        const id = card.querySelector('input')?.value;
        const row = rows.find((r) => r.id === id);
        card
          .querySelector('[data-open]')
          ?.toggleAttribute('disabled', !!row?.active || id === 'legacy');
        if (card.querySelector('input')?.disabled)
          card.querySelectorAll('button:not([data-open])').forEach((b) => (b.disabled = true));
      }
    }
  };
  overlay.addEventListener('pointerdown', (e) => {
    if (e.target === overlay) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !overlay.hidden) close();
  });
})();
