// 中文说明：图标工具入口、设备区布局增强和主题一致的清理确认框。
(() => {
  const device = [...headerActions.children].find(
    (n) => n.tagName === 'BUTTON' && n.textContent === '设备连接',
  );
  if (device) device.id = 'device-toggle';
  const icons = {
    'theme-toggle': '<path d="m4 14 9-10 7 7-10 9H4Z"/><path d="m10 7 7 7M4 14l6 6"/>',
    fullscreen: '<path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5"/>',
    'device-toggle': '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 18h4"/>',
    'open-files': '<path d="M14 2H5v20h14V7Z M14 2v6h5M8 12h8M8 16h8"/>',
    'open-directory': '<path d="M3 6h7l2 3h9l-2 12H3ZM3 6V3h7l2 3h7v3"/>',
    demo: '<path d="m9 4 11 8-11 8ZM3 5v14"/>',
    adb: '<path d="M5 8h14v12H5ZM7 8 5 4M17 8l2-4M8 12h1M15 12h1M9 20v2M15 20v2"/>',
    hdc: '<path d="M5 3v18M19 3v18M5 12h14M9 5h6M9 19h6"/>',
    'discover-tools': '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M10 7v6M7 10h6"/>',
    'about-toggle': '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/>',
    'favorites-toggle': '<path d="m12 2 3 6 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1Z"/>',
  };
  const labels = {
    'theme-toggle': '主题',
    fullscreen: '全屏日志',
    'device-toggle': '设备连接',
    'open-files': '打开日志文件',
    'open-directory': '打开日志目录',
    demo: '体验演示',
    adb: 'ADB 路径',
    hdc: 'HDC 路径',
    'discover-tools': '自动查找工具',
    'about-toggle': '关于',
    'favorites-toggle': '关键词收藏',
  };
  window.updateHeaderIcons = () => {
    for (const [id, path] of Object.entries(icons)) {
      const button = $(id);
      if (!button) continue;
      const label =
        id === 'fullscreen' && document.body.classList.contains('focus-mode')
          ? '退出全屏（Esc）'
          : labels[id];
      button.classList.add('header-icon');
      button.title = label;
      button.setAttribute('aria-label', label);
      if (id === 'hdc') {
        if (!button.querySelector('img.hmos-icon'))
          button.innerHTML =
            '<img class="hmos-icon" src="assets/hmos.svg" alt="" width="18" height="18">';
        continue;
      }
      if (button.dataset.headerIcon !== path) {
        button.dataset.headerIcon = path;
        button.innerHTML =
          '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          path +
          '</svg>';
      }
    }
  };
  window.updateHeaderIcons();
  const canvas = document.createElement('canvas'),
    context = canvas.getContext('2d');
  function fit() {
    for (const id of ['reading-layout']) {
      const select = $(id),
        style = getComputedStyle(select);
      context.font = style.font;
      select.classList.add('content-select');
      select.style.width =
        Math.ceil(
          context.measureText(select.selectedOptions[0]?.textContent || '').width +
            parseFloat(style.paddingLeft) +
            parseFloat(style.paddingRight) +
            25,
        ) + 'px';
    }
  }
  document.addEventListener('change', fit);
  new MutationObserver(fit).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['style'],
  });
  new ResizeObserver(fit).observe(document.documentElement);
  const old = window.updateDeviceIcons;
  window.updateDeviceIcons = (stats) => {
    old(stats);
    fit();
  };
  fit();
  const overlay = document.createElement('div');
  overlay.className = 'cache-confirm-overlay';
  overlay.hidden = true;
  overlay.innerHTML =
    '<section class="cache-confirm" role="alertdialog" aria-modal="true" aria-labelledby="cache-confirm-title"><strong id="cache-confirm-title"></strong><p id="cache-confirm-detail"></p><div><button id="cache-confirm-cancel">取消</button><button id="cache-confirm-accept">确认清理</button></div></section>';
  document.body.append(overlay);
  let resolve = null,
    previous = null;
  function close(value) {
    if (!resolve) return;
    overlay.hidden = true;
    const done = resolve;
    resolve = null;
    previous?.focus({ preventScroll: true });
    done(value);
  }
  window.confirmCacheClear = (fileMode) => {
    if (resolve) return Promise.resolve(false);
    previous = document.activeElement;
    $('cache-confirm-title').textContent = '清理当前项目缓存？';
    $('cache-confirm-detail').textContent =
      '将停止当前采集、加载和查询，清除当前项目的日志缓存、文件索引及标注，并从项目列表移除。原始日志文件、设置和收藏保留。此操作不可撤销。';
    overlay.hidden = false;
    $('cache-confirm-cancel').focus();
    return new Promise((done) => {
      resolve = done;
    });
  };
  $('cache-confirm-cancel').onclick = () => close(false);
  $('cache-confirm-accept').onclick = () => close(true);
  overlay.onclick = (event) => {
    if (event.target === overlay) close(false);
  };
  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close(false);
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      (document.activeElement === $('cache-confirm-cancel')
        ? $('cache-confirm-accept')
        : $('cache-confirm-cancel')
      ).focus();
    }
  });
})();
