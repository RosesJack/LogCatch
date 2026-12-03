# LogCatch v1.16.1

- 发布日期：2026-12-04（北京时间）
- 平台：Windows x64
- 形式：免安装 EXE
- 大小：359.03 MiB
- 源码提交：`84c840464e2be61418c96e9a93e0dcf3ae56c82c`

## 本次更新

- 左右分屏：拖动中间分隔条调整两窗宽度。
- 上下分屏：拖动中间分隔条调整两窗高度。
- 两种布局分别保存比例，重启后恢复；限制最小可用尺寸。
- 双击或 Enter 恢复均分；方向键微调，Shift 加大步幅，Home / End 调整到边界，Esc 取消拖动。
- 拖动只更新布局，不重建日志行；释放后才保存配置，兼顾大量日志的性能。

## 验证

23 项单元测试通过。正式包验证覆盖横纵拖动、尺寸边界、比例持久化、键盘与取消操作、日志节点复用、阅读与查找，以及真实免安装包升级交接。

[下载 LogCatch 1.16.1 Windows x64](https://github.com/RosesJack/LogCatch/releases/download/v1.16.1/LogCatch-1.16.1-win-x64.exe)

[版本清单](manifest.json) · [SHA-256 校验值](SHA256SUMS.txt)

本地文件：`LogCatch-1.16.1-win-x64.exe`。EXE 由 GitHub Releases 托管，不直接提交到源码仓库。

校验下载文件：

```powershell
Get-FileHash .\LogCatch-1.16.1-win-x64.exe -Algorithm SHA256
```

预期 SHA-256：`a6c598a13ccd86c1f4202a543cfa3a0096635a4e48e419ff384e0b28bbb9a25d`
