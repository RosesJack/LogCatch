# LogCatch v1.18.1

- 发布日期：2026-12-06（北京时间）
- 平台：Windows x64
- 形式：免安装 EXE
- 大小：359.48 MiB
- 源码提交：`482a0267908af0948a6f62422769cf669cd61942`

[下载 LogCatch 1.18.1 Windows x64](https://github.com/RosesJack/LogCatch/releases/download/v1.18.1/LogCatch-1.18.1-win-x64.exe)

[版本清单](manifest.json) · [SHA-256 校验值](SHA256SUMS.txt)

本地文件：`LogCatch-1.18.1-win-x64.exe`。EXE 由 GitHub Releases 托管，不直接提交到源码仓库。

校验下载文件：

```powershell
Get-FileHash .\LogCatch-1.18.1-win-x64.exe -Algorithm SHA256
```

预期 SHA-256：`4ffd9153f7926d06e9e2404b6e78eeafdbd182232debb1c7e1719af89606a395`

[下载安装版](https://github.com/RosesJack/LogCatch/releases/download/v1.18.1/LogCatch-Setup-1.18.1.exe)

## v1.18.1 · 2026-12-06

- 更新下载支持取消；中断后清理未完成文件，可重新下载。安装版使用安装包和安装向导更新，关于页面分别说明安装版与免安装版行为。
- 页内查找的大小写与正则图标、排列顺序与顶部一致，新增全词匹配图标；保留整行匹配选项。
- 应用、窗口与 EXE 图标在现有字母元素上新增金色简笔捞网。

- 顶部筛选新增全词匹配，支持正则与 Unicode 单词边界；顶部及页内选项均以灰色/绿色图标表示未选/选中。
- 标注默认使用约 45° 斜直线，自动布局优先斜向放置并避让相邻气泡，保留手动设置。
