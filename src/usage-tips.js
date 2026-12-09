// 中文说明：空日志页面的功能技巧目录及淡入淡出轮播；功能变更时需同步维护目录。
// Maintain this feature catalogue alongside README whenever workflows change.
(() => {
  const tips = [
    '点击放大镜查看最近 50 条搜索，选择历史可回填关键词。',
    'Enter 搜索；多个条件可以使用 AND 全部匹配或 OR 任一匹配。',
    '正则、全词和大小写作用于每个条件，进程和级别作为额外限制。',
    '右键条件可以包含或排除、暂时禁用、修改文字和颜色。',
    '右键选中的日志文字，可指定颜色并追加 AND / OR 条件。',
    '选择设备后开始采集；暂停显示不会停止后台接收。',
    '进程框可以搜索包名或 PID，选择后筛选对应日志。',
    '本地日志支持多文件；恢复项目会复用完整索引及查询结果。',
    '搜索有进度且可取消，搜索中仍可切回全部日志。',
    'Alt+Q 交替切换窗口；更多菜单中可以自定义快捷键。',
    '拖动分隔条调整分屏比例，交替按钮交换两块面板。',
    '页内查找从当前显示位置附近定位，支持正则、大小写和全词。',
    '点击命中行号查看原始上下文，支持行号定位和返回上一处。',
    '上下滚动衔接相邻页，每页行数可以直接输入。',
    '日志可选中复制，也可复制本页、导出本页或全部页。',
    '行标注支持浮动气泡、拖动和样式设置，侧栏可定位及编辑。',
    '常用条件可收藏、填写描述，并通过导入导出分享。',
    '主题支持界面及日志字体、字号、级别颜色、背景和导入导出。',
    '清理项目会停止任务并清空日志、索引、标注及条件，保留源文件。',
    '项目管理可以打开历史项目，查看并清理磁盘占用。',
    '收起工具区域或全屏日志，可以获得更大的阅读空间。',
    '更多菜单中可手动反馈问题，分享前请检查敏感信息。',
    '更新下载可取消，安装新版成功后会清理更新安装包。',
  ];
  let index = 0;
  const seen = new WeakSet();
  function update() {
    for (const node of document.querySelectorAll('.log-body .empty small')) {
      const text = tips[index % tips.length];
      if (node.textContent !== text) node.textContent = text;
      seen.add(node);
    }
  }
  new MutationObserver(update).observe(document.querySelector('.panels'), {
    childList: true,
    subtree: true,
  });
  setInterval(() => {
    const nodes = [...document.querySelectorAll('.log-body .empty small')];
    for (const node of nodes)
      node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'forwards' });
    setTimeout(() => {
      index++;
      update();
      for (const node of nodes) {
        node.getAnimations().forEach((a) => a.cancel());
        node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 650 });
      }
    }, 450);
  }, 7000);
  update();
})();
