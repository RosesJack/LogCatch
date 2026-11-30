# LogCatch v1.13.0

- 发布日期：2026-11-30（北京时间）
- 平台：Windows x64
- 形式：免安装 EXE
- 大小：358.86 MiB
- 源码提交：`09cf8475c9db1e4364cdbfb49405af993737e498`

[下载 LogCatch 1.13.0 Windows x64](https://github.com/RosesJack/LogCatch/releases/download/v1.13.0/LogCatch-1.13.0-win-x64.exe)

[版本清单](manifest.json) · [SHA-256 校验值](SHA256SUMS.txt)

本地文件：`LogCatch-1.13.0-win-x64.exe`。EXE 由 GitHub Releases 托管，不直接提交到源码仓库。

校验下载文件：

```powershell
Get-FileHash .\LogCatch-1.13.0-win-x64.exe -Algorithm SHA256
```

预期 SHA-256：`f3dc0db703023967534246d21ace5d23a4518567051fb95050180e23c3b875a9`

## 本版更新

- 按钮按压、面板进出、布局切换与操作完成提示。
- 查询显示真实索引状态，异步操作提供忙碌反馈。
- 操作动效独立开关，遵循系统减少动态效果设置。
- 动画不阻塞日志刷新，保持原有大页虚拟列表与分页策略。
