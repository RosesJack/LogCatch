# LogCatch v1.16.0

- 发布日期：2026-12-04（北京时间）
- 平台：Windows x64
- 形式：免安装 EXE
- 大小：359.03 MiB
- 源码提交：`32626974e521724ee6f9ae1bb26e6ddea6125c7a`

## 本次更新

- 采用 Apache License 2.0，源码与 Windows 包均附许可证和版权声明。
- 主题配色覆盖弹框、复选框、日志计数、滚动条和状态栏，支持一键重置。
- 界面字号与字体独立可调，日志字体设置继续独立保存。
- 收藏支持描述、描述搜索、编辑和导入导出；卡片布局更紧凑。
- 查询、匹配、显示、数据操作按功能分组并对齐，支持大字号换行。
- 可靠识别结构化日志级别，V/D/I/W/E/F 分色显示；支持自定义颜色及单独重置，关键词高亮优先。普通文本和无级别堆栈不推断级别。
- 移除操作动效和命中动画的勾选项，保留轻量反馈并遵循系统减少动态效果设置。

## 验证

22 项单元测试，以及主题、收藏、字体、级别着色、虚拟滚动、弹框和动效检查通过。正式包启动、升级交接与旧测试包清理验证通过。

[下载 LogCatch 1.16.0 Windows x64](https://github.com/RosesJack/LogCatch/releases/download/v1.16.0/LogCatch-1.16.0-win-x64.exe)

[版本清单](manifest.json) · [SHA-256 校验值](SHA256SUMS.txt)

本地文件：`LogCatch-1.16.0-win-x64.exe`。EXE 由 GitHub Releases 托管，不直接提交到源码仓库。

校验下载文件：

```powershell
Get-FileHash .\LogCatch-1.16.0-win-x64.exe -Algorithm SHA256
```

预期 SHA-256：`e6afab4c1166d88f0f4ab225b2b86b4ca7f21745fadf8ef06dbde6e466012e0a`
