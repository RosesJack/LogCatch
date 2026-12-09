// 中文说明：搜索进度展示、取消任务及完成/错误时的加载状态复位。
(() => {
  const task = document.createElement('div');
  task.id = 'search-task';
  task.hidden = true;
  task.innerHTML =
    '<span id="search-task-label">正在搜索</span><progress id="search-task-progress" max="100"></progress><button id="search-task-cancel" title="取消搜索" aria-label="取消搜索">×</button>';
  $('notice').before(task);
  window.updateSearchProgress = (stats) => {
    const running = stats.queryRunning ?? stats.indexing;
    task.hidden = !running;
    if (!running) return;
    const total = stats.queryTotal || 0,
      done = stats.queryProcessed || 0;
    const progress = $('search-task-progress');
    if (total > 0) {
      const percent = Math.min(99, Math.floor((done / total) * 100));
      progress.value = percent;
      $('search-task-label').textContent =
        (stats.scanning ? '加载索引并筛选 ' : '正在搜索 ') + percent + '%';
    } else {
      progress.removeAttribute('value');
      $('search-task-label').textContent = '正在搜索…';
    }
  };
  $('search-task-cancel').onclick = () =>
    action(async () => {
      const result = await api['cancel-query']();
      ruleGeneration++;
      querySubmitting = false;
      queryPending = false;
      revision = result.revision;
      queryCompletedRevision = revision;
      showQueryState(false);
      task.hidden = true;
      cancelResultAnimations();
      views.hit.data = null;
      views.hit.page = 1;
      lastFetchKey = '';
      renderView('hit', { rows: [], count: 0, pages: 1, page: 1, revision });
      notice('搜索已取消，可以修改条件后重新搜索。');
    });
})();
