# LogCatch v1.18.3

- 发布日期：2026-12-06（北京时间）
- 平台：Windows x64
- 形式：免安装 EXE
- 大小：359.58 MiB
- 源码提交：`ef87776956087ba85cb9ff16e8abc782984d820f`

[下载 LogCatch 1.18.3 Windows x64](https://github.com/RosesJack/LogCatch/releases/download/v1.18.3/LogCatch-1.18.3-win-x64.exe)

[版本清单](manifest.json) · [SHA-256 校验值](SHA256SUMS.txt)

本地文件：`LogCatch-1.18.3-win-x64.exe`。EXE 由 GitHub Releases 托管，不直接提交到源码仓库。

校验下载文件：

```powershell
Get-FileHash .\LogCatch-1.18.3-win-x64.exe -Algorithm SHA256
```

预期 SHA-256：`1484b03d655a24ff472f223b654d6ba8ba6d7e496658524d19cad8b900cf5c73`

[下载安装版](https://github.com/RosesJack/LogCatch/releases/download/v1.18.3/LogCatch-Setup-1.18.3.exe)

## v1.18.3 · 2026-12-06

- 修复文件模式清理后残留标注，持久化数据、标记点、浮动气泡与侧栏同步清空，源日志保留。
- 顶部新增项目缓存管理，展示启动时间、文件名、占用、文件明细与使用状态，支持逐项、勾选和全部可清理项目。
- 每个新实例的日志索引与标注独立存放在 %APPDATA%\logcatch\projects\<项目 ID>；设置和收藏仍共用。旧版共享缓存单列，升级不自动删除。
- 清理当前项目会停止采集/加载并清空视图；其他使用中的项目需先关闭对应窗口。已关闭项目清理后移除记录；当前项目清理后若未再使用，关闭后自动移除。旧版遗留的已关闭条目可再清理一次移除。
- 设备、AND/OR 和级别下拉框不参与 Dock 放大。
- 安装版更新自动下载到 %APPDATA%\logcatch\updates；校验后运行安装向导，新版启动且版本达到目标后校验并删除安装 EXE。安装取消或未启动新版时保留，占用导致删除失败时重试；免安装版保留原交接流程。

清理只针对应用生成的日志缓存、索引和标注，不删除原日志、主题设置及收藏。普通文件右键请求仍合并转交主实例，再次启动应用可新开项目窗口。
