// 中文说明：等待主题和布局初始化后显示最终界面，避免启动闪烁。
// Reveal only the fully assembled chrome. Log loading and device scans stay in the background.
(async () => {
  try {
    await window.initialLayoutReady;
  } catch (error) {
    document.getElementById('notice').textContent = '初始化配置失败：' + error.message;
  }
  await new Promise((resolve) => requestAnimationFrame(resolve));
  document.documentElement.removeAttribute('data-starting');
  await new Promise((resolve) => requestAnimationFrame(resolve));
  performance.mark('logcatch-ui-ready');
  window.logcatch.uiReady();
})();
