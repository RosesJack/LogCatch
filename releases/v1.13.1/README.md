# LogCatch v1.13.1

- 发布日期：2026-12-01（北京时间）
- 平台：Windows x64
- 形式：免安装 EXE
- 大小：358.86 MiB
- 源码提交：`ffe6126c4503f169e2d7ed7e85a1dae74f64f3ad`

[下载 LogCatch 1.13.1 Windows x64](https://github.com/RosesJack/LogCatch/releases/download/v1.13.1/LogCatch-1.13.1-win-x64.exe)

[版本清单](manifest.json) · [SHA-256 校验值](SHA256SUMS.txt)

本地文件：`LogCatch-1.13.1-win-x64.exe`。EXE 由 GitHub Releases 托管，不直接提交到源码仓库。

校验下载文件：

```powershell
Get-FileHash .\LogCatch-1.13.1-win-x64.exe -Algorithm SHA256
```

预期 SHA-256：`da048ea46ced615be91685fc3318a700e07507f8eb7d61324a1d2d9584f66c29`

## 修复内容

- 修复右键复制菜单及操作面板动画结束后没有隐藏的问题。
- 关闭状态独立于动画完成事件，并提供暂停或取消动画时的关闭兜底。
- 验证 Esc、点击外部、菜单操作、关闭按钮和快速重开。
