// 中文说明：扩展工具入口：枚举设备进程、发起 PID 筛选及打开手动反馈页面。
(() => {
  const select = document.createElement('select');
  select.id = 'process-filter';
  select.title = '应用进程筛选（包名 / PID）';
  select.setAttribute('aria-label', select.title);
  select.add(new Option('全部进程', ''));
  $('pause').after(select);
  api
    .settings()
    .then((settings) => {
      if (settings.pid) {
        select.add(new Option('PID ' + settings.pid, settings.pid));
        select.value = settings.pid;
      }
    })
    .catch(() => {});
  let loading = false;
  async function refresh() {
    const device = devices[$('devices').value];
    if (!device || loading) return;
    loading = true;
    try {
      const rows = await api.processes(device),
        previous = select.value;
      select.replaceChildren(new Option('全部进程', ''));
      for (const row of rows) select.add(new Option(row.name + ' · ' + row.pid, row.pid));
      if (rows.some((row) => row.pid === previous)) select.value = previous;
    } catch (error) {
      notice('进程列表加载失败：' + error.message);
    } finally {
      loading = false;
    }
  }
  select.onpointerdown = refresh;
  select.onfocus = refresh;
  select.onkeydown = (e) => {
    if (e.key === 'ArrowDown' && e.altKey) refresh();
  };
  select.onchange = () => action(apply);
  $('devices').addEventListener('change', () => {
    select.value = '';
    refresh();
  });
  const feedback = document.createElement('button');
  feedback.id = 'feedback';
  feedback.textContent = '发送问题反馈';
  feedback.setAttribute('role', 'menuitem');
  document.querySelector('.compact-menu [data-target="about-toggle"]').before(feedback);
  feedback.onclick = () => {
    $('toolbar-more').click();
    api.feedback().catch((error) => notice(error.message));
  };
  const explain = document.createElement('small');
  explain.id = 'query-logic-help';
  explain.title =
    '先对每个启用条件应用正则、全词和大小写，再执行包含/不包含；AND 要求全部条件成立，OR 任一成立。进程和级别始终作为额外 AND 限制。';
  explain.textContent = 'ⓘ';
  $('mode').after(explain);
})();
