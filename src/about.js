// 中文说明：关于窗口的版本、更新状态、下载取消和启动安装交互。
(() => {
  const button = document.createElement('button');
  button.id = 'about-toggle';
  button.textContent = '关于';
  headerActions.append(button);
  const panel = document.createElement('section');
  panel.id = 'about-panel';
  panel.className = 'about-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', '关于 LogCatch');
  panel.innerHTML =
    '<div class="about-head"><strong>关于 LogCatch</strong><button id="about-close" title="关闭关于">×</button></div><h2>LogCatch</h2><div id="about-version">正在读取版本…</div><p>Android / HarmonyOS NEXT 日志工作台 · Apache License 2.0</p><p class="about-policy">启动时自动检查新版；自动提醒按电脑本地日期，每天最多一次。手动检查不受限制。</p><div id="update-status" role="status"></div><div id="update-last-check"></div><div id="update-progress" hidden><progress id="update-progress-bar" max="100" value="0"></progress><span id="update-progress-text"></span></div><div class="update-actions"><button id="update-check">检查更新</button><button id="update-download" class="primary" hidden>下载并升级</button><button id="update-cancel" hidden>取消下载</button><button id="update-run" class="primary" hidden>运行新版</button><button id="update-release" hidden>发布说明</button></div><small id="update-policy"></small><pre id="update-notes" hidden></pre>';
  document.body.append(panel);
  const banner = document.createElement('section');
  banner.id = 'update-banner';
  banner.hidden = true;
  banner.className = 'update-banner';
  banner.setAttribute('role', 'status');
  banner.innerHTML =
    '<strong id="update-banner-title"></strong><div><button id="update-banner-open">查看更新</button><button id="update-banner-dismiss">今天不再提醒</button></div>';
  document.body.append(banner);
  let state = {},
    checking = false,
    startingDownload = false;
  function render(info) {
    state = info;
    const installed = info.channel === 'installer';
    $('update-policy').textContent = installed
      ? '安装版：自动下载到更新缓存，校验后启动安装向导；新版启动成功后自动清理安装包。取消安装或未启动新版时保留，下次启动新版再清理。下载可随时取消。'
      : '免安装版：下载校验后启动新版，启动成功后退出旧版并尝试清理旧包。下载过程中可随时取消。';
    $('update-run').textContent = installed ? '安装新版' : '运行新版';
    $('update-download').textContent = installed ? '下载安装更新' : '下载更新';
    $('update-cancel').hidden = info.downloadStatus !== 'downloading';
    $('about-version').textContent = '当前版本 v' + info.currentVersion + ' · Windows x64';
    const status =
      info.status === 'checking'
        ? '正在检查更新…'
        : info.status === 'error'
          ? info.error
          : info.available
            ? '发现新版本 v' + info.latestVersion
            : info.status === 'current'
              ? '当前已是最新正式版本'
              : '打开应用时会自动检查更新。';
    $('update-status').textContent =
      info.downloadStatus === 'ready'
        ? '新版已下载，SHA-256 校验通过。'
        : info.downloadStatus === 'cancelled'
          ? '下载已取消，可重新下载。'
          : info.downloadStatus === 'error'
            ? info.downloadError
            : status;
    $('update-check').disabled =
      checking || info.status === 'checking' || info.downloadStatus === 'downloading';
    $('update-check').setAttribute('aria-busy', String(info.status === 'checking'));
    $('update-download').hidden =
      !info.available || !info.downloadUrl || !info.sha256 || info.downloadStatus === 'ready';
    $('update-download').disabled = startingDownload || info.downloadStatus === 'downloading';
    $('update-run').hidden = info.downloadStatus !== 'ready';
    $('update-release').hidden = !info.releaseUrl;
    $('update-notes').hidden = !info.available || !info.notes;
    $('update-notes').textContent = info.notes || '';
    if (info.cleanupMessage) $('update-status').textContent = info.cleanupMessage;
    $('update-last-check').textContent = info.checkedAt
      ? '上次检查：' + new Date(info.checkedAt).toLocaleString()
      : '';
    const downloading = info.downloadStatus === 'downloading';
    $('update-progress').hidden = !downloading;
    $('update-progress-bar').value = info.downloadProgress || 0;
    $('update-progress-text').textContent =
      (info.downloadProgress || 0) +
      '% · ' +
      ((info.downloadedBytes || 0) / 1048576).toFixed(1) +
      ' MiB';
  }
  function open() {
    ux.open(panel);
    api['update-info']()
      .then(render)
      .catch((error) => ($('update-status').textContent = error.message));
  }
  button.onclick = () => (panel.hidden || panel.dataset.uxClosing ? open() : ux.close(panel));
  $('about-close').onclick = () => ux.close(panel);
  $('update-check').onclick = async () => {
    if (checking) return;
    checking = true;
    render(state);
    try {
      render(await api['update-check']());
    } finally {
      checking = false;
      render(state);
    }
  };
  $('update-download').onclick = async () => {
    if (startingDownload) return;
    startingDownload = true;
    render(state);
    let failure;
    try {
      if (await api['update-download']()) await api['update-run']();
    } catch (error) {
      failure = error.message;
    } finally {
      startingDownload = false;
      render(await api['update-info']());
      if (failure) $('update-status').textContent = failure;
    }
  };
  $('update-cancel').onclick = () => api['update-cancel']();
  $('update-run').onclick = () =>
    api['update-run']().catch((error) => ($('update-status').textContent = error.message));
  $('update-release').onclick = () =>
    api['update-release']().catch((error) => ($('update-status').textContent = error.message));
  $('update-banner-open').onclick = () => {
    ux.close(banner);
    open();
  };
  $('update-banner-dismiss').onclick = () => ux.close(banner);
  api.onUpdateState(render);
  api.onUpdateReminder((info) => {
    render(info);
    $('update-banner-title').textContent = '发现 LogCatch v' + info.latestVersion + '，可更新';
    ux.open(banner);
  });
  api['update-info']()
    .then(render)
    .catch(() => {});
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (
        !panel.hidden &&
        !panel.contains(event.target) &&
        !button.contains(event.target) &&
        !banner.contains(event.target)
      )
        ux.close(panel);
    },
    true,
  );
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      ux.close(panel);
      ux.close(banner);
    }
  });
})();
