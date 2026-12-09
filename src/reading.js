// 中文说明：日志阅读扩展：行标注编辑及相邻页面的有界连续滚动缓存。
(() => {
  const directory = document.createElement('button');
  directory.id = 'open-directory';
  directory.textContent = '打开日志目录';
  directory.onclick = () => {
    window.openLogDirectory = true;
    $('open-files').click();
  };
  $('open-files').after(directory);
  const focus = document.createElement('button');
  focus.id = 'reading-focus';
  focus.textContent = '收起工具区';
  focus.title = '隐藏或展开上下功能区（Ctrl+Shift+H）';
  document.body.append(focus);
  const toggle = () => {
    const hidden = document.body.classList.toggle('reading-focus');
    window.updateControlIcons?.();
    focus.setAttribute('aria-expanded', String(!hidden));
  };
  focus.onclick = toggle;
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.code === 'KeyH') {
      e.preventDefault();
      toggle();
    }
  });
  let notes = {},
    editing = null;
  const panel = document.createElement('section');
  panel.id = 'annotation-panel';
  panel.className = 'annotation-panel';
  panel.hidden = true;
  panel.innerHTML =
    '<div class="about-head"><strong>行标注</strong><button id="annotation-close">×</button></div><pre id="annotation-line"></pre><textarea id="annotation-text" maxlength="2000" rows="4" placeholder="为这行日志写标注…"></textarea><div class="annotation-actions"><button id="annotation-save">保存标注</button><button id="annotation-remove">删除标注</button></div>';
  document.body.append(panel);
  const open = (row) => {
    if (!row?.noteKey) return;
    editing = row;
    $('annotation-line').textContent = row.text.slice(0, 500);
    $('annotation-text').value = notes[row.noteKey] || '';
    ux.open(panel);
    $('annotation-text').focus();
  };
  window.decorateAnnotation = (row, line) => {
    const text = notes[row.noteKey];
    line.classList.toggle('annotated', !!text);
    line.querySelector('.annotation-badge')?.remove();
    if (!text) return;
    const badge = document.createElement('button');
    badge.className = 'annotation-badge';
    badge.textContent = '';
    badge.dataset.note = text;
    badge.dataset.key = row.noteKey;
    badge.title = '标注：' + text;
    badge.setAttribute('aria-label', '编辑行标注');
    badge.onclick = (event) => {
      event.stopPropagation();
      open(row);
    };
    line.append(badge);
  };
  api.onAnnotationsChanged(() => window.reloadAnnotations?.());
  window.editAnnotation = open;
  window.reloadAnnotations = async () => {
    notes = await api.annotations();
    if (editing && !notes[editing.noteKey]) {
      editing = null;
      ux.close(panel);
    }
    refresh();
  };
  const refresh = () => {
    for (const badge of document.querySelectorAll('.annotation-badge'))
      if (!notes[badge.dataset.key]) {
        badge.closest('.log-row')?.classList.remove('annotated');
        badge.remove();
      }
    for (const bubble of document.querySelectorAll('.annotation-float'))
      if (!notes[bubble.dataset.noteKey]) bubble.remove();
    if (!Object.keys(notes).length) {
      for (const layer of document.querySelectorAll('.annotation-floats')) layer.replaceChildren();
    }
    window.dispatchEvent(new Event('annotations-updated'));
    for (const name of ['all', 'hit'])
      for (const line of $(name + '-body').querySelectorAll('.log-row')) {
        const row = views[name].data?.rows.find((r) => String(r.id) === line.dataset.id);
        if (row) window.decorateAnnotation(row, line);
      }
  };
  api
    .annotations()
    .then((value) => {
      notes = value;
      refresh();
    })
    .catch((e) => notice(e.message));
  window.appendAnnotationAction = (menu, row) => {
    if (!row?.noteKey) return;
    const button = document.createElement('button');
    button.textContent = notes[row.noteKey] ? '编辑此行标注' : '标注此行';
    button.setAttribute('role', 'menuitem');
    button.onclick = () => {
      closeCopyMenu();
      open(row);
    };
    menu.append(button);
  };
  $('annotation-close').onclick = () => ux.close(panel);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) ux.close(panel);
  });
  const save = (text) =>
    action(async () => {
      if (!editing) return;
      notes = await api.annotations({ key: editing.noteKey, text, row: editing });
      refresh();
      ux.close(panel);
      notice('标注已保存；翻页、筛选和重新打开同一文件时仍跟随原始行。');
    });
  $('annotation-save').onclick = () => save($('annotation-text').value);
  $('annotation-remove').onclick = () => save('');
  const buffers = {},
    loading = {};
  window.resetContinuousPages = () => {
    for (const name of ['all', 'hit']) {
      delete buffers[name];
      delete loading[name];
    }
  };
  window.continuousPage = (name, data) => {
    const buffer = buffers[name];
    if (!buffer) return data;
    if (
      buffer.page !== data.page ||
      buffer.revision !== data.revision ||
      buffer.orderVersion !== data.orderVersion
    ) {
      delete buffers[name];
      return data;
    }
    const rows = data.pageRows || data.rows;
    return { ...data, pageRows: rows, rows: [...buffer.prefix, ...rows, ...buffer.suffix] };
  };
  async function advance(name, event) {
    if (!event.deltaY || loading[name] || paused || selectionHeld() || window.localFindHold?.(name))
      return;
    const body = $(name + '-body'),
      old = views[name].data,
      down = event.deltaY > 0;
    if (
      !old ||
      (down ? old.page >= old.pages : old.page <= 1) ||
      (down ? body.scrollHeight - body.scrollTop - body.clientHeight : body.scrollTop) > 160
    )
      return;
    loading[name] = true;
    try {
      const generation = ruleGeneration,
        size = pageSizes[name];
      const next = await api.page({ page: old.page + (down ? 1 : -1), filtered: name === 'hit' });
      if (
        views[name].page !== old.page ||
        views[name].data?.revision !== old.revision ||
        generation !== ruleGeneration ||
        size !== pageSizes[name] ||
        next.revision !== old.revision ||
        selectionHeld()
      )
        return;
      const current = old.pageRows || old.rows,
        prefix = down ? current.slice(-100) : [],
        suffix = down ? [] : current.slice(0, 100);
      const rect = body.getBoundingClientRect();
      const anchor = [...body.querySelectorAll('.log-row')].find(
        (n) => n.getBoundingClientRect().bottom > rect.top,
      );
      const id = anchor?.dataset.id,
        offset = anchor ? anchor.getBoundingClientRect().top - rect.top : 0;
      const combined = [...prefix, ...next.rows, ...suffix];
      const index = combined.findIndex((row) => String(row.id) === id);
      buffers[name] = {
        page: next.page,
        revision: next.revision,
        orderVersion: next.orderVersion,
        prefix,
        suffix,
      };
      views[name].page = next.page;
      $(name + '-follow').checked = false;
      body.scrollTop =
        index >= 0 ? Math.max(0, index * logRowHeight() - offset) : down ? 0 : body.scrollHeight;
      delete body.dataset.virtualWindow;
      renderView(name, next, true);
      const retained = id && body.querySelector('[data-id="' + id + '"]');
      if (retained)
        body.scrollTop +=
          retained.getBoundingClientRect().top - body.getBoundingClientRect().top - offset;
      window.refreshFindDecorations?.();
    } catch (error) {
      notice(error.message);
    } finally {
      loading[name] = false;
    }
  }
  for (const name of ['all', 'hit']) {
    const body = $(name + '-body');
    body.addEventListener('wheel', (event) => advance(name, event), { passive: true });
    body.addEventListener('keydown', (event) => {
      if (['PageDown', 'ArrowDown', 'PageUp', 'ArrowUp', ' '].includes(event.key))
        advance(name, {
          deltaY:
            ['PageUp', 'ArrowUp'].includes(event.key) || (event.key === ' ' && event.shiftKey)
              ? -1
              : 1,
        });
    });
  }
})();
