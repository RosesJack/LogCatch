// 中文说明：图标和控件标签同步，维护设备连接指示和布局选择的图形外观。
(() => {
  const svg = (path) =>
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    path +
    '</svg>';
  const search = '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
    wrap = '<path d="M3 6h18M3 11h14a4 4 0 0 1 0 8h-5m3-3-3 3 3 3M3 16h4"/>';
  const paths = {
    apply: search,
    add: '<path d="M12 4v16M4 12h16"/>',
    'reset-rules': '<path d="M3 4h18l-7 8v7l-4 2v-9ZM17 15l5 5M22 15l-5 5"/>',
    'match-prev': '<path d="M12 21V3M5 10l7-7 7 7"/>',
    'match-next': '<path d="M12 3v18M5 14l7 7 7-7"/>',
    'all-find-toggle': search,
    'hit-find-toggle': search,
  };
  const labels = {
    apply: '搜索',
    add: '追加关键词',
    'reset-rules': '清除条件',
    'match-prev': '上一命中',
    'match-next': '下一命中',
    'all-find-toggle': '全部日志页内查找',
    'hit-find-toggle': '命中结果页内查找',
  };
  for (const [id, path] of Object.entries(paths)) {
    const button = $(id);
    button.classList.add('control-icon');
    button.title = labels[id];
    button.setAttribute('aria-label', labels[id]);
    button.innerHTML = svg(path);
  }
  for (const [id, label, path] of [
    ['sensitive', '区分大小写', '<path d="m3 19 5-14 5 14M5 14h6M16 12c6-3 6 8 0 7-4-2 5-7 5-2"/>'],
    [
      'query-regex',
      '正则表达式',
      '<path d="M15 3v12M9 6l12 6M21 6l-12 6"/><circle cx="5" cy="20" r="1"/>',
    ],
    ['reading-wrap', '全部日志自动换行', wrap],
    ['reading-wrap-hit', '命中结果自动换行', wrap],
  ]) {
    const input = $(id),
      labelNode = input.closest('label');
    for (const node of [...labelNode.childNodes]) if (node !== input) node.remove();
    const icon = document.createElement('span');
    icon.innerHTML = svg(path);
    labelNode.append(icon);
    labelNode.title = label;
    input.setAttribute('aria-label', label);
    labelNode.classList.add('icon-check');
  }
  for (const name of ['all', 'hit']) {
    const bar = $(name + '-find'),
      scope = $(name + '-find-scope');
    for (const [suffix, source, title] of [
      ['case', 'sensitive', '区分大小写'],
      ['regex', 'query-regex', '正则表达式'],
    ]) {
      const input = $(name + '-find-' + suffix),
        label = input.closest('label'),
        original = $(source).closest('label');
      for (const node of [...label.childNodes]) if (node !== input) node.remove();
      label.append(original.querySelector('span').cloneNode(true));
      label.classList.add('icon-check');
      label.title = title;
      input.setAttribute('aria-label', title);
      bar.insertBefore(label, scope);
    }
    const word = document.createElement('label');
    word.className = 'icon-check';
    word.title = '全词匹配';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = name + '-find-word';
    input.setAttribute('aria-label', '全词匹配');
    const icon = document.createElement('span');
    icon.innerHTML = svg('<path d="M3 15v5h18v-5M7 13l3-8 3 8M8 11h4M16 5v8h2a2 2 0 0 0 0-4h-2"/>');
    word.append(input, icon);
    scope.before(word);
    input.onchange = () => {
      scope.value = input.checked ? 'word' : 'contains';
      scope.dispatchEvent(new Event('change', { bubbles: true }));
    };
    scope.addEventListener('change', () => {
      input.checked = scope.value === 'word';
    });
    scope.hidden = true;
    scope.style.display = 'none';
    const line = document.createElement('label');
    line.className = 'icon-check';
    line.title = '整行匹配';
    const exact = document.createElement('input');
    exact.type = 'checkbox';
    exact.setAttribute('aria-label', '整行匹配');
    const lineIcon = document.createElement('span');
    lineIcon.innerHTML = svg('<path d="M4 5v14M20 5v14M7 12h10"/>');
    line.append(exact, lineIcon);
    scope.before(line);
    exact.onchange = () => {
      scope.value = exact.checked ? 'line' : 'contains';
      scope.dispatchEvent(new Event('change', { bubbles: true }));
    };
    scope.addEventListener('change', () => {
      exact.checked = scope.value === 'line';
    });
  }
  const topWord = $('query-word'),
    topLabel = topWord.closest('label');
  for (const node of [...topLabel.childNodes]) if (node !== topWord) node.remove();
  topLabel.append($('all-find-word').closest('label').querySelector('span').cloneNode(true));
  topLabel.classList.add('icon-check');
  topLabel.title = '全词匹配';
  topWord.setAttribute('aria-label', '全词匹配');
  const proxies = [];
  for (const id of ['devices', 'reading-layout']) {
    const select = $(id),
      holder = document.createElement('span'),
      face = document.createElement('span');
    holder.className = 'icon-select' + (id === 'devices' ? ' device-picker' : '');
    if (id === 'devices') face.className = 'device-glyph';
    select.before(holder);
    holder.append(face, select);
    proxies.push({ id, holder, face, select });
  }
  document.querySelector('.connection .label').hidden = true;
  const state = document.querySelector('.panel-head .section-title');
  $('all-find-toggle').before(state);
  window.updateDeviceConnection = () => {
    const selected = devices[$('devices').value],
      online = !!selected;
    const picker = $('devices').closest('.device-picker');
    picker.classList.toggle('device-online', online);
    const button = $('device-toggle');
    button?.classList.toggle('device-online', online);
    if (button) {
      button.setAttribute(
        'aria-expanded',
        String(
          !document.body.classList.contains('file-mode') ||
            document.body.classList.contains('show-device'),
        ),
      );
      button.title = online ? '设备已连接：' + selected.label : '设备连接：未连接';
      button.setAttribute('aria-label', button.title);
    }
    const name = $('devices').selectedOptions[0]?.textContent || '';
    $('devices').title = name;
  };
  window.updateControlIcons = () => {
    for (const { id, holder, face, select } of proxies) {
      const stacked = select.value === 'stacked',
        path =
          id === 'devices'
            ? '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 18h4"/>'
            : stacked
              ? '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h18"/>'
              : '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18"/>';
      face.innerHTML = svg(path);
      holder.title =
        (id === 'devices' ? '选择设备' : '分屏布局') +
        '：' +
        (select.selectedOptions[0]?.textContent || '');
      select.setAttribute('aria-label', id === 'devices' ? '选择设备' : '日志阅读布局');
    }
    window.updateDeviceConnection();
    const hidden = document.body.classList.contains('reading-focus'),
      focus = $('reading-focus');
    focus.title = hidden ? '展开工具区（Ctrl+Shift+H）' : '收起工具区（Ctrl+Shift+H）';
    focus.setAttribute('aria-label', hidden ? '展开工具区' : '收起工具区');
    focus.innerHTML = svg(
      hidden ? '<path d="m6 12 6-6 6 6M6 18l6-6 6 6"/>' : '<path d="m6 6 6 6 6-6M6 12l6 6 6-6"/>',
    );
  };
  document.addEventListener('change', window.updateControlIcons);
  new MutationObserver(window.updateControlIcons).observe($('devices'), { childList: true });
  const old = window.updateDeviceIcons;
  window.updateDeviceIcons = (stats) => {
    old(stats);
    window.updateControlIcons();
  };
  window.updateControlIcons();
})();
