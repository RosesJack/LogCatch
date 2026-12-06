# LogCatch v1.18.4

- 发布日期：2026-12-06（北京时间）
- 平台：Windows x64
- 形式：免安装 EXE
- 大小：359.58 MiB
- 源码提交：`936bef29343fc060ee610ce0e71d2a5a8e9af701`

[下载 LogCatch 1.18.4 Windows x64](https://github.com/RosesJack/LogCatch/releases/download/v1.18.4/LogCatch-1.18.4-win-x64.exe)

[版本清单](manifest.json) · [SHA-256 校验值](SHA256SUMS.txt)

本地文件：`LogCatch-1.18.4-win-x64.exe`。EXE 由 GitHub Releases 托管，不直接提交到源码仓库。

校验下载文件：

```powershell
Get-FileHash .\LogCatch-1.18.4-win-x64.exe -Algorithm SHA256
```

预期 SHA-256：`68ba347e376485c57643d42fe053bb5afae23a6c91c889a65061f0d7f27d942c`

[下载安装版](https://github.com/RosesJack/LogCatch/releases/download/v1.18.4/LogCatch-Setup-1.18.4.exe)

## v1.18.4 · 2026-12-06

- 停止采集按钮改为纯图标。
- 修复快速滚动虚拟列表后空白、需要再次滚动才刷新的问题：限制渲染位置、完善虚拟窗口标识，并在滚动结束后主动校正显示。
- 全部日志与命中结果标题栏的可点击操作加入 Dock 悬停放大，去掉按钮框，兼容减少动态效果设置。
- 标注区未展开时显示左箭头，展开后显示右箭头。
