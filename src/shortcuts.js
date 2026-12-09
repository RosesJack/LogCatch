// 中文说明：可配置快捷键：命令目录、录入、冲突检查、持久化和默认绑定。
(() => {
  const commands = [
    {
      id: 'switch-log-view',
      label: '交替切换日志窗口',
      run: () => $(displayOptions.layout === 'hit' ? 'hit-switch-view' : 'all-switch-view').click(),
    },
  ];
  const ids = [
    'feedback',
    'process-filter',
    'open-files',
    'device-toggle',
    'refresh',
    'start',
    'stop',
    'pause',
    'clear',
    'project-cache-manager',
    'apply',
    'add',
    'reset-rules',
    'search-history',
    'favorites-toggle',
    'theme-toggle',
    'fullscreen',
    'reading-focus',
    'demo',
    'adb',
    'hdc',
    'discover-tools',
    'about-toggle',
    'history-oldest',
    'history-go',
    'history-back',
    'match-prev',
    'match-next',
    'all-find-toggle',
    'hit-find-toggle',
    'all-find-prev',
    'all-find-next',
    'hit-find-prev',
    'hit-find-next',
    'all-find-regex',
    'all-find-case',
    'all-find-word',
    'hit-find-regex',
    'hit-find-case',
    'hit-find-word',
    'note-sidebar-toggle',
    'note-sidebar-toggle-all',
    'all-prev',
    'all-next',
    'all-last',
    'hit-prev',
    'hit-next',
    'hit-last',
    'all-copy',
    'hit-copy',
    'all-export',
    'hit-export',
    'all-export-all',
    'hit-export-all',
    'sensitive',
    'query-regex',
    'query-word',
    'reading-wrap',
    'reading-layout',
    'mode',
    'query-level',
    'all-follow',
    'hit-follow',
  ];
  for (const id of ids) {
    const node = $(id);
    if (!node) continue;
    commands.push({
      id,
      label:
        node.getAttribute('aria-label') ||
        node.title ||
        node.closest('label')?.textContent.trim() ||
        node.textContent.trim() ||
        id,
      run: () => {
        if (node.disabled) return;
        if (node.tagName === 'SELECT') {
          node.focus();
          try {
            node.showPicker();
          } catch {}
        } else node.click();
      },
    });
  }
  commands.push({
    id: 'focus-search',
    label: '聚焦关键词输入框',
    run: () => {
      $('keyword').focus();
      $('keyword').select();
    },
  });
  const defaults = { 'switch-log-view': 'Alt+Q' };
  let bindings = { ...defaults },
    recording = null;
  const overlay = document.createElement('div');
  overlay.className = 'shortcut-overlay';
  overlay.hidden = true;
  overlay.innerHTML =
    '<section class="shortcut-dialog" role="dialog" aria-modal="true" aria-label="快捷键设置"><div class="shortcut-heading"><strong>快捷键设置</strong><button id="shortcut-close" aria-label="关闭快捷键设置">×</button></div><input id="shortcut-search" placeholder="搜索功能"><p>点击按键栏后按组合键；Delete 清除。支持 Ctrl、Alt、Shift 或功能键。设置自动保存。</p><div id="shortcut-list"></div><div id="shortcut-status" role="status"></div><button id="shortcut-reset">恢复默认快捷键</button></section>';
  document.body.append(overlay);
  const entry = document.createElement('button');
  entry.id = 'shortcut-settings';
  entry.textContent = '快捷键设置';
  entry.setAttribute('role', 'menuitem');
  const about = document.querySelector('.compact-menu [data-target="about-toggle"]');
  about.before(entry);
  const close = () => {
    recording = null;
    overlay.hidden = true;
    $('toolbar-more').focus();
  };
  entry.onclick = () => {
    $('toolbar-more').click();
    overlay.hidden = false;
    render();
    $('shortcut-search').focus();
  };
  $('shortcut-close').onclick = close;
  overlay.onpointerdown = (e) => {
    if (e.target === overlay) close();
  };
  function render() {
    const root = $('shortcut-list');
    root.replaceChildren();
    const query = $('shortcut-search').value.trim().toLowerCase();
    for (const command of commands.filter((c) =>
      (c.label + ' ' + c.id).toLowerCase().includes(query),
    )) {
      const row = document.createElement('label'),
        text = document.createElement('span'),
        input = document.createElement('input');
      text.textContent = command.label;
      input.readOnly = true;
      input.value = bindings[command.id] || '';
      input.placeholder = '未设置';
      input.setAttribute('aria-label', command.label + ' 快捷键');
      input.onfocus = () => {
        recording = command.id;
        input.placeholder = '按下快捷键';
      };
      input.onblur = () => {
        if (recording === command.id) recording = null;
      };
      row.append(text, input);
      root.append(row);
    }
  }
  function key(e) {
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return '';
    let value = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (value === ' ') value = 'Space';
    return [
      e.ctrlKey ? 'Ctrl' : '',
      e.altKey ? 'Alt' : '',
      e.shiftKey ? 'Shift' : '',
      e.metaKey ? 'Meta' : '',
      value,
    ]
      .filter(Boolean)
      .join('+');
  }
  async function save(next) {
    try {
      await api.shortcuts({ bindings: next });
      bindings = next;
      $('shortcut-status').textContent = '已保存';
      render();
    } catch (error) {
      $('shortcut-status').textContent = error.message;
    }
  }
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing) return;
      if (!overlay.hidden) {
        if (e.key === 'Escape') {
          e.preventDefault();
          close();
          return;
        }
        if (!recording) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        const id = recording,
          combo = key(e);
        if (!combo) return;
        if (['Delete', 'Backspace'].includes(e.key) && !e.ctrlKey && !e.altKey) {
          save({ ...bindings, [id]: '' });
          return;
        }
        if (!e.ctrlKey && !e.altKey && !e.metaKey && !/^F\d{1,2}$/.test(e.key)) {
          $('shortcut-status').textContent = '请使用 Ctrl / Alt 组合键或功能键';
          return;
        }
        const conflict = commands.find((c) => c.id !== id && bindings[c.id] === combo);
        if (conflict) {
          $('shortcut-status').textContent = '与「' + conflict.label + '」冲突';
          return;
        }
        save({ ...bindings, [id]: combo });
        return;
      }
      const combo = key(e),
        command = commands.find((c) => bindings[c.id] === combo);
      if (command) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) command.run();
      }
    },
    true,
  );
  $('shortcut-search').oninput = render;
  $('shortcut-reset').onclick = () => save({ ...defaults });
  api
    .shortcuts()
    .then((saved) => {
      bindings = { ...defaults, ...saved };
    })
    .catch((error) => notice(error.message));
})();
