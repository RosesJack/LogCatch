# LogCatch v1.15.0

- 发布日期：2026-12-03（北京时间）
- 平台：Windows x64
- 形式：免安装 EXE
- 大小：358.89 MiB
- 源码提交：`07676914ee72df84efe218693c9f534fd101dc6a`

[下载 LogCatch 1.15.0 Windows x64](https://github.com/RosesJack/LogCatch/releases/download/v1.15.0/LogCatch-1.15.0-win-x64.exe)

[版本清单](manifest.json) · [SHA-256 校验值](SHA256SUMS.txt)

本地文件：`LogCatch-1.15.0-win-x64.exe`。EXE 由 GitHub Releases 托管，不直接提交到源码仓库。

校验下载文件：

```powershell
Get-FileHash .\LogCatch-1.15.0-win-x64.exe -Algorithm SHA256
```

预期 SHA-256：`b15310715b6f1191483a66a70ff09c9a19bd5ff295b6cc3ee9e29d726369f0d5`

## 本版更新

- 升级交接：从本版发起后续升级，新版确认启动后旧版退出，新版校验并尝试删除旧包。失败保留并提示；旧版首次更新仍需手动清理旧包。
- 选中文本可右键替换搜索，或按 AND / OR 追加到全局筛选。
- 阅读主题支持字体、10–28px 字号、背景与配色，保存到本地。
- 两个窗口独立页内查找，支持正则、大小写、整词/整行、前后定位及 Ctrl+F。
