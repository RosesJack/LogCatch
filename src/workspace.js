// 中文说明：主题配置、选中文字追加条件及独立页内查找；页内查找从可见位置附近开始。
(() => {
  // 中文说明：二级菜单独立挂载到 body，避免一级菜单的滚动、边框和动画造成裁剪。
  const colorMenu = document.createElement('div');
  colorMenu.className = 'selection-color-menu';
  colorMenu.setAttribute('role', 'menu');
  colorMenu.hidden = true;
  document.body.append(colorMenu);
  let colorTimer = null,
    activeColorButton = null;
  const hideColors = () => {
    clearTimeout(colorTimer);
    colorMenu.hidden = true;
    activeColorButton?.setAttribute('aria-expanded', 'false');
    activeColorButton = null;
  };
  window.closeSelectionColors = hideColors;
  window.isSelectionColorTarget = (node) => colorMenu.contains(node);
  const scheduleHide = () => {
    clearTimeout(colorTimer);
    colorTimer = setTimeout(hideColors, 220);
  };
  colorMenu.onpointerenter = () => clearTimeout(colorTimer);
  colorMenu.onpointerleave = scheduleHide;
  window.addEventListener('resize', hideColors);
  window.appendSelectionSearch = (menu, text) => {
    hideColors();
    for (const [label, mode] of [
      ['用选中文本搜索', 'replace'],
      ['追加为 AND 条件', 'all'],
      ['追加为 OR 条件', 'any'],
    ]) {
      const button = document.createElement('button');
      button.className = 'selection-search-action';
      button.textContent = label + ' ›';
      button.setAttribute('role', 'menuitem');
      button.setAttribute('aria-haspopup', 'menu');
      button.setAttribute('aria-expanded', 'false');
      button.disabled =
        !text ||
        text.length > 200 ||
        text.includes(String.fromCharCode(10)) ||
        text.includes(String.fromCharCode(13));
      const execute = (selectedColor) => {
        hideColors();
        closeCopyMenu();
        action(async () => {
          let value = text;
          if (mode === 'replace') {
            $('query-regex').checked = false;
            rules = [];
          } else if ($('query-regex').checked)
            value = [...text]
              .map((char) =>
                ('.*+?^$()|[]{}' + String.fromCharCode(92)).includes(char)
                  ? String.fromCharCode(92) + char
                  : char,
              )
              .join('');
          if (value.length > 200 || rules.length >= 20) throw Error('关键词长度或数量超过上限');
          rules.push({ text: value, color: selectedColor });
          await api['search-history']({ text }).then(window.updateSearchHistory);
          if (mode !== 'replace') $('mode').value = mode;
          $('keyword').value = '';
          getSelection().removeAllRanges();
          selecting = false;
          renderRules();
          await apply();
        });
      };
      const open = () => {
        if (button.disabled) return;
        clearTimeout(colorTimer);
        activeColorButton?.setAttribute('aria-expanded', 'false');
        activeColorButton = button;
        button.setAttribute('aria-expanded', 'true');
        colorMenu.replaceChildren();
        for (const color of [
          '#fbbf24',
          '#fb7185',
          '#60a5fa',
          '#5eead4',
          '#c4b5fd',
          '#f97316',
          '#22c55e',
          '#e879f9',
        ]) {
          const swatch = document.createElement('button');
          swatch.type = 'button';
          swatch.className = 'selection-swatch';
          swatch.style.setProperty('--swatch', color);
          swatch.setAttribute('aria-label', '使用颜色 ' + color);
          swatch.title = color;
          swatch.onclick = () => execute(color);
          colorMenu.append(swatch);
        }
        const custom = document.createElement('input');
        custom.type = 'color';
        custom.value = $('color').value;
        custom.setAttribute('aria-label', '自定义条件颜色');
        const customLabel = document.createElement('label');
        customLabel.textContent = '自定义 ';
        customLabel.append(custom);
        colorMenu.append(customLabel);
        const use = document.createElement('button');
        use.textContent = '使用此颜色';
        use.onclick = () => execute(custom.value);
        colorMenu.append(use);
        colorMenu.hidden = false;
        const bounds = button.getBoundingClientRect(),
          parent = menu.getBoundingClientRect(),
          width = colorMenu.offsetWidth,
          height = colorMenu.offsetHeight;
        const left =
          parent.right + width < innerWidth - 8 ? parent.right - 1 : parent.left - width + 1;
        colorMenu.style.left = Math.max(8, Math.min(left, innerWidth - width - 8)) + 'px';
        colorMenu.style.right = 'auto';
        colorMenu.style.top = Math.max(8, Math.min(bounds.top, innerHeight - height - 8)) + 'px';
      };
      button.onpointerenter = open;
      button.onfocus = open;
      button.onclick = open;
      button.onpointerleave = (e) => {
        if (!colorMenu.contains(e.relatedTarget)) scheduleHide();
      };
      button.onkeydown = (e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          open();
          colorMenu.querySelector('button').focus();
        }
      };
      menu.append(button);
    }
  };
  const themeButton = document.createElement('button');
  themeButton.id = 'theme-toggle';
  themeButton.textContent = '主题';
  readingTools.append(themeButton);
  const panel = document.createElement('section');
  panel.className = 'theme-panel';
  panel.id = 'theme-panel';
  panel.hidden = true;
  panel.innerHTML =
    '<div class="about-head"><strong>字体与主题</strong><button id="theme-close">×</button></div><label>界面字号 <input id="theme-uiSize" type="number" min="10" max="22" value="13"> px</label><label>界面字体 <select id="theme-uiFont"><option>Segoe UI</option><option>Microsoft YaHei</option><option>Consolas</option><option>Cascadia Mono</option><option>monospace</option></select></label><label>日志字号 <input id="theme-size" type="number" min="10" max="28" value="12"> px</label><label>日志字体 <select id="theme-font"><option>Consolas</option><option>Cascadia Mono</option><option>Microsoft YaHei</option><option>Segoe UI</option><option>monospace</option></select></label><label>配色 <select id="theme-preset"><option value="dark">深色</option><option value="light">浅色</option><option value="midnight">午夜蓝</option></select></label><label>日志背景 <input id="theme-background" type="color" value="#0e151f"></label><p>界面字体用于工具栏、弹框和状态栏等；日志字体独立设置。设置自动保存。</p><button id="theme-reset">重置为默认主题</button><div id="theme-status" role="status"></div>';
  document.body.append(panel);
  const sharing = document.createElement('div');
  sharing.className = 'theme-share';
  for (const type of ['export', 'import']) {
    const button = document.createElement('button');
    button.id = 'theme-' + type;
    button.textContent = type === 'export' ? '导出主题' : '导入主题';
    button.onclick = () =>
      action(async () => {
        const result = await api['theme-share']({ type });
        if (result && type === 'import') applyTheme(result);
        if (result)
          $('theme-status').textContent = type === 'export' ? '主题已导出' : '主题已导入并保存';
      });
    sharing.append(button);
  }
  panel.querySelector('#theme-reset').before(sharing);
  const severityLevels = ['V', 'D', 'I', 'W', 'E', 'F'];
  const colorGroup = document.createElement('fieldset');
  colorGroup.className = 'level-colors';
  colorGroup.innerHTML =
    '<legend>日志级别颜色</legend><div class="level-color-grid"></div><button id="theme-level-reset" type="button">重置级别颜色</button><small>默认配色随背景明暗适配；自定义后保持所选颜色。</small>';
  panel.querySelector('p').before(colorGroup);
  for (const [index, level] of severityLevels.entries()) {
    const label = document.createElement('label');
    label.textContent =
      level + ' · ' + ['Verbose', 'Debug', 'Info', 'Warn', 'Error', 'Fatal'][index];
    const input = document.createElement('input');
    input.type = 'color';
    input.id = 'theme-level-' + level;
    input.setAttribute('aria-label', level + ' 级别颜色');
    input.onchange = () => {
      theme = { ...theme, levelColors: { ...theme.levelColors, [level]: input.value } };
      saveTheme();
    };
    label.append(input);
    colorGroup.querySelector('.level-color-grid').append(label);
  }
  $('theme-level-reset').onclick = async () => {
    try {
      applyTheme(await api.theme({ ...theme, levelColors: {} }));
      $('theme-status').textContent = '已恢复默认级别颜色并保存';
    } catch (error) {
      $('theme-status').textContent = error.message;
    }
  };
  let theme = { size: 12, font: 'Consolas', preset: 'dark', background: '#0e151f' };
  function applyTheme(data) {
    const oldHeight = logRowHeight();
    const positions = {};
    for (const name of ['all', 'hit']) positions[name] = $(`${name}-body`).scrollTop / oldHeight;
    theme = data;
    const root = document.documentElement;
    root.style.setProperty('--ui-font-size', (data.uiSize || 13) + 'px');
    root.style.setProperty(
      '--ui-font',
      JSON.stringify(data.uiFont || 'Segoe UI') + ', "Microsoft YaHei", sans-serif',
    );
    root.style.backgroundColor = data.palette.surface;
    root.style.colorScheme = data.palette?.scheme || 'dark';
    for (const [key, value] of Object.entries(data.palette || {}))
      root.style.setProperty('--ui-' + key, value);
    root.style.setProperty('--log-font-size', data.size + 'px');
    root.style.setProperty('--log-font', JSON.stringify(data.font) + ', monospace');
    root.style.setProperty('--log-row-height', Math.ceil(data.size * 1.6) + 5 + 'px');
    root.style.setProperty('--log-line-height', Math.ceil(data.size * 1.6) + 4 + 'px');
    root.style.setProperty('--log-background', data.background);
    root.style.setProperty(
      '--log-foreground',
      parseInt(data.background.slice(1, 3), 16) * 0.299 +
        parseInt(data.background.slice(3, 5), 16) * 0.587 +
        parseInt(data.background.slice(5, 7), 16) * 0.114 >
        145
        ? '#263445'
        : '#a8bed4',
    );
    document.body.dataset.theme = data.preset;
    for (const level of severityLevels)
      $('theme-level-' + level).value = data.palette['level' + level];
    for (const key of ['size', 'font', 'uiSize', 'uiFont', 'preset', 'background'])
      $('theme-' + key).value = data[key];
    for (const name of ['all', 'hit']) {
      const body = $(name + '-body');
      if (body.classList.contains('virtual-page') && views[name].data) {
        body.scrollTop = positions[name] * logRowHeight();
        delete body.dataset.virtualWindow;
        renderView(name, views[name].data, true);
      }
      if ($(name + '-follow').checked) body.scrollTop = body.scrollHeight;
    }
  }
  async function saveTheme() {
    try {
      const data = {
        levelColors: theme.levelColors || {},
        uiSize: Number($('theme-uiSize').value),
        uiFont: $('theme-uiFont').value,
        size: Number($('theme-size').value),
        font: $('theme-font').value,
        preset: $('theme-preset').value,
        background: $('theme-background').value,
      };
      if (!Number.isInteger(data.uiSize) || data.uiSize < 10 || data.uiSize > 22)
        throw Error('界面字号范围 10–22 px');
      if (!Number.isInteger(data.size) || data.size < 10 || data.size > 28)
        throw Error('字号范围 10–28 px');
      applyTheme(await api.theme(data));
      $('theme-status').textContent = '已保存';
    } catch (error) {
      $('theme-status').textContent = error.message;
    }
  }
  themeButton.onclick = () =>
    panel.hidden || panel.dataset.uxClosing ? ux.open(panel) : ux.close(panel);
  $('theme-close').onclick = () => ux.close(panel);
  $('theme-reset').onclick = async () => {
    try {
      applyTheme(await api.theme({}));
      $('theme-status').textContent = '已恢复默认主题并保存';
    } catch (error) {
      $('theme-status').textContent = error.message;
    }
  };
  for (const key of ['size', 'font', 'uiSize', 'uiFont', 'background'])
    $('theme-' + key).onchange = saveTheme;
  $('theme-preset').onchange = () => {
    $('theme-background').value = { dark: '#0e151f', light: '#f6f8fb', midnight: '#0b1730' }[
      $('theme-preset').value
    ];
    saveTheme();
  };
  api.settings().then((settings) => {
    if (settings.theme) applyTheme(settings.theme);
  });
  const finds = { all: {}, hit: {} };
  window.localFindHold = (name) => !!finds[name].pinned;
  function clearMarks(content) {
    for (const mark of content.querySelectorAll('.page-find-hit'))
      mark.replaceWith(...mark.childNodes);
    content.normalize();
  }
  window.decorateFindRow = (name, row, content) => {
    clearMarks(content);
    const state = finds[name],
      ranges = state.byId?.get(row.id);
    if (!ranges) return;
    const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT),
      nodes = [];
    let node;
    while ((node = walker.nextNode()))
      if (!node.parentElement.closest('.file-source')) nodes.push(node);
    let offset = 0;
    for (const text of nodes) {
      const value = text.nodeValue,
        start = offset,
        end = start + value.length;
      offset = end;
      const overlaps = ranges.filter((range) => range.start < end && range.end > start);
      if (!overlaps.length) continue;
      const fragment = document.createDocumentFragment();
      let at = 0;
      for (const range of overlaps) {
        const from = Math.max(0, range.start - start),
          to = Math.min(value.length, range.end - start);
        fragment.append(document.createTextNode(value.slice(at, from)));
        const mark = document.createElement('mark');
        mark.className = 'page-find-hit' + (range.index === state.index ? ' find-current' : '');
        mark.dataset.findIndex = range.index;
        mark.textContent = value.slice(from, to);
        fragment.append(mark);
        at = to;
      }
      fragment.append(document.createTextNode(value.slice(at)));
      text.replaceWith(fragment);
    }
  };
  window.refreshFindDecorations = () => {
    for (const name of ['all', 'hit']) {
      const state = finds[name];
      if (!state.pinned) continue;
      for (const node of $(name + '-body').querySelectorAll('.log-row')) {
        const row = views[name].data?.rows.find((row) => String(row.id) === node.dataset.id);
        if (row) decorateFindRow(name, row, node.querySelector('.log-text'));
      }
    }
  };
  function release(name) {
    const state = finds[name];
    state.token = (state.token || 0) + 1;
    state.pinned = false;
    state.byId = null;
    state.matches = [];
    state.index = -1;
    for (const content of $(name + '-body').querySelectorAll('.log-text')) clearMarks(content);
    $(name + '-find-count').textContent = '当前页查找';
  }
  async function runFind(name) {
    const state = finds[name],
      query = $(name + '-find-query').value;
    if (!query) {
      release(name);
      lastFetchKey = '';
      scheduleRefresh();
      return;
    }
    const token = (state.token = (state.token || 0) + 1);
    state.pinned = true;
    state.matches = [];
    state.index = -1;
    state.byId = null;
    state.snapshot = views[name].data;
    $(name + '-find-count').textContent = '查找中…';
    try {
      const result = await api['find-page']({
        rows: (state.snapshot?.rows || []).map(({ id, text }) => ({ id, text })),
        query,
        options: {
          regex: $(name + '-find-regex').checked,
          sensitive: $(name + '-find-case').checked,
          scope: $(name + '-find-scope').value,
        },
      });
      if (token !== state.token) return;
      state.matches = result.matches;
      state.index = -1;
      state.byId = new Map();
      for (let i = 0; i < result.matches.length; i++) {
        const range = { ...result.matches[i], index: i };
        if (!state.byId.has(range.id)) state.byId.set(range.id, []);
        state.byId.get(range.id).push(range);
      }
      state.truncated = result.truncated;
      const body = $(name + '-body'),
        bounds = body.getBoundingClientRect(),
        visible = [...body.querySelectorAll('.log-row')].find(
          (row) => row.getBoundingClientRect().bottom >= bounds.top,
        );
      const anchor = Number(visible?.dataset.id || 0);
      // Start near the visible row rather than jumping back to the first page match.
      const nearest = state.matches.reduce(
        (best, match, index, rows) =>
          best < 0 || Math.abs(match.id - anchor) < Math.abs(rows[best].id - anchor) ? index : best,
        -1,
      );
      state.index = (nearest < 0 ? 0 : nearest) - 1;
      moveFind(name, 1);
    } catch (error) {
      if (token === state.token) {
        state.byId = null;
        $(name + '-find-count').textContent = error.message;
        refreshFindDecorations();
      }
    }
  }
  function moveFind(name, direction) {
    const state = finds[name],
      matches = state.matches || [];
    if (!matches.length) {
      $(name + '-find-count').textContent = '0 个匹配';
      refreshFindDecorations();
      return;
    }
    state.index = (state.index + direction + matches.length) % matches.length;
    const match = matches[state.index],
      body = $(name + '-body');
    if (body.classList.contains('virtual-page')) {
      const index = views[name].data.rows.findIndex((row) => row.id === match.id);
      body.scrollTop = Math.max(0, index * logRowHeight() - body.clientHeight / 2);
      renderView(name, views[name].data, true);
    }
    refreshFindDecorations();
    const mark = body.querySelector('[data-find-index="' + state.index + '"]');
    if (mark) mark.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    $(name + '-find-count').textContent =
      state.index +
      1 +
      ' / ' +
      matches.length +
      (state.truncated ? '（前 10000 个）' : '') +
      ' · 本窗口已固定';
  }
  for (const name of ['all', 'hit']) {
    const state = finds[name],
      bar = document.createElement('div');
    bar.className = 'page-find';
    bar.id = name + '-find';
    bar.hidden = true;
    bar.innerHTML =
      '<input id="' +
      name +
      '-find-query" placeholder="在本窗口当前页查找" maxlength="200"><label><input id="' +
      name +
      '-find-regex" type="checkbox">正则</label><label><input id="' +
      name +
      '-find-case" type="checkbox">Aa</label><select id="' +
      name +
      '-find-scope"><option value="contains">包含</option><option value="word">整词</option><option value="line">整行匹配</option></select><button id="' +
      name +
      '-find-prev" title="上一个">↑</button><button id="' +
      name +
      '-find-next" title="下一个">↓</button><button id="' +
      name +
      '-find-close">×</button><span id="' +
      name +
      '-find-count">当前页查找</span>';
    $(name + '-panel')
      .querySelector('.column-head')
      .before(bar);
    const button = document.createElement('button');
    button.className = 'find-toggle';
    button.id = name + '-find-toggle';
    button.textContent = '页内查找';
    $(name + '-panel')
      .querySelector('.panel-head>div')
      .append(button);
    button.onclick = () => {
      if (bar.hidden) {
        ux.open(bar);
        $(name + '-find-query').focus();
      } else {
        release(name);
        ux.close(bar);
        lastFetchKey = '';
        scheduleRefresh();
      }
    };
    $(name + '-find-close').onclick = () => {
      release(name);
      ux.close(bar);
      lastFetchKey = '';
      scheduleRefresh();
    };
    let timer;
    $(name + '-find-query').oninput = () => {
      state.token = (state.token || 0) + 1;
      state.matches = [];
      state.byId = null;
      clearTimeout(timer);
      timer = setTimeout(() => runFind(name), 220);
    };
    $(name + '-find-query').onkeydown = (event) => {
      if (event.key === 'Enter') {
        clearTimeout(timer);
        if (state.matches?.length) moveFind(name, event.shiftKey ? -1 : 1);
        else runFind(name);
      }
      if (event.key === 'Escape') $(name + '-find-close').click();
    };
    for (const suffix of ['regex', 'case', 'scope'])
      $(name + '-find-' + suffix).onchange = () => runFind(name);
    $(name + '-find-next').onclick = () =>
      state.matches?.length ? moveFind(name, 1) : runFind(name);
    $(name + '-find-prev').onclick = () =>
      state.matches?.length ? moveFind(name, -1) : runFind(name);
  }
  window.releaseLocalFind = () => {
    release('all');
    release('hit');
  };
  for (const input of document.querySelectorAll('.page-jump'))
    input.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Enter') releaseLocalFind();
      },
      true,
    );
  for (const id of [
    'apply',
    'add',
    'reset-rules',
    'open-files',
    'demo',
    'start',
    'clear',
    'history-go',
    'history-back',
    'history-oldest',
    'match-next',
    'match-prev',
    'clean-run',
  ])
    $(id).addEventListener(
      'click',
      () => {
        release('all');
        release('hit');
      },
      true,
    );
  for (const name of ['all', 'hit']) {
    for (const suffix of ['prev', 'next', 'last'])
      $(name + '-' + suffix).addEventListener('click', () => release(name), true);
    for (const suffix of ['size', 'follow'])
      $(name + '-' + suffix).addEventListener('change', () => release(name), true);
  }
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (!panel.hidden && !panel.contains(event.target) && !themeButton.contains(event.target))
        ux.close(panel);
    },
    true,
  );
  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      const name = focusedLog || 'all';
      ux.open($(name + '-find'));
      $(name + '-find-query').focus();
    }
    if (event.key === 'Escape') ux.close(panel);
  });
})();
