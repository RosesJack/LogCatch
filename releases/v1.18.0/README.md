# LogCatch v1.18.0

- 发布日期：2026-12-06（北京时间）
- 平台：Windows x64
- 形式：免安装 EXE
- 大小：359.46 MiB
- 源码提交：`756bac8829043417874f83123baea14dbfc1dda4`

[下载 LogCatch 1.18.0 Windows x64](https://github.com/RosesJack/LogCatch/releases/download/v1.18.0/LogCatch-1.18.0-win-x64.exe)

[版本清单](manifest.json) · [SHA-256 校验值](SHA256SUMS.txt)

本地文件：`LogCatch-1.18.0-win-x64.exe`。EXE 由 GitHub Releases 托管，不直接提交到源码仓库。

校验下载文件：

```powershell
Get-FileHash .\LogCatch-1.18.0-win-x64.exe -Algorithm SHA256
```

预期 SHA-256：`89ef5e493fdad80d609fba9fce64db72e366fbe1530177cea78980b5b307d998`

[下载安装版](https://github.com/RosesJack/LogCatch/releases/download/v1.18.0/LogCatch-Setup-1.18.0.exe)

## v1.18.0 · 2026-12-06

- 标注支持浮动气泡、拖动点与气泡、连接线样式和颜色设置；新增可收起的全部标注列表，支持搜索、编辑、删除和定位。
- 缓存清理同步删除失效标注；本地日志仅清理标注缓存，保留原文件和日志索引。
- 工具栏与筛选区域紧凑排列，常用功能改为图标，标注栏启动默认收起。
- 修复主题切换后的边框、外围背景与原生窗口配色，消除旧布局闪现。
- 移除启动时不必要的同步 localStorage 写入，解决实际配置下约 5.9 秒的阻塞；启动耗时因机器与系统负载而异。
- 新增可选择安装目录的安装版，默认用户目录为 %LOCALAPPDATA%\Programs\logcatch。安装版升级下载并运行安装向导，免安装版保留新版交接流程。

安装升级前建议停止采集。主题、收藏与标注等用户数据保存在 %APPDATA%\logcatch，与安装目录分开。
