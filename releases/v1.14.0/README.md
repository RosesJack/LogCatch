# LogCatch v1.14.0

- 发布日期：2026-12-02（北京时间）
- 平台：Windows x64
- 形式：免安装 EXE
- 大小：358.87 MiB
- 源码提交：`4fdc1d1148eef2ad415b68909c3a67db6b56d21e`

[下载 LogCatch 1.14.0 Windows x64](https://github.com/RosesJack/LogCatch/releases/download/v1.14.0/LogCatch-1.14.0-win-x64.exe)

[版本清单](manifest.json) · [SHA-256 校验值](SHA256SUMS.txt)

本地文件：`LogCatch-1.14.0-win-x64.exe`。EXE 由 GitHub Releases 托管，不直接提交到源码仓库。

校验下载文件：

```powershell
Get-FileHash .\LogCatch-1.14.0-win-x64.exe -Algorithm SHA256
```

预期 SHA-256：`255591dc4e9b95d1ca1c8130a1a3631fdb74b3d735dc95dc424fb045635b5bb9`

## 本版更新

- 新增关于面板，显示实际运行版本并支持手动检查更新。
- 启动后在后台检查 GitHub 最新正式版本，自动提醒每天最多一次，跨重启有效。
- 网络失败不弹窗打扰，也不占用提醒次数。
- 支持手动下载更新包并校验 SHA-256，确认后运行新版，保留收藏和设置。
