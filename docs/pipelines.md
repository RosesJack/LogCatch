# GitHub Actions 流水线使用说明

## 已提供的流程

1. **Windows CI**：向 main 提交或创建 PR 后执行依赖安装、格式检查、核心测试及不依赖真实设备的界面回归。失败会阻止本次检查通过，不上传正式版本。
2. **Build Windows package**：在 Actions 中手动运行，Windows 云端构建安装版及兼容运行包，生成 SHA-256 与在线更新清单，产物可在该次运行的 Artifacts 下载，保留 14 天。
3. **可选 Release 草稿**：手动构建时勾选 create_draft。必须从与 package.json 版本一致的 Git 标签运行，且预先存在 docs/release-notes/v版本.md。自动上传产物到草稿，维护者检查后再手动发布。

## 怎么启用

把 .github/workflows、相关脚本及代码提交并推送到 GitHub 仓库。在仓库 Settings → Actions → General 中允许 GitHub Actions 运行。进入 Actions 可查看 CI 或选择手动构建。当前仅准备了本地配置，尚未推送、未在 GitHub 上运行。

普通检查使用只读权限；手动打包流程为可选草稿步骤声明 contents:write，使用 GitHub 自动提供的 GITHUB_TOKEN，不需要保存个人令牌。若组织策略限制写权限，应由仓库管理员允许创建草稿。此配置不会自动公开 Release。

## 发布准备

- 修改 package.json 和 package-lock.json 的版本，更新 README 中唯一最新版本下载及产品功能说明。
- 在 docs/release-notes/v版本.md 写本次差异，README 不追加更新日志。
- 提交源码并创建对应标签，再从该标签手动构建并选择创建草稿。
- 检查安装包、协议中英文、校验值与界面；人工公开草稿后应用即可发现更新。
- 未配置代码签名证书时，CI 构建产物仍为未签名版本。

## 可以继续扩展

- 定时依赖检查、安全扫描与许可证检查。
- 专用自托管 Windows 机器上的大日志性能基准，避免普通云主机磁盘差异造成误报。
- 连接 Android/HarmonyOS 设备的自托管回归：ADB/HDC 枚举、进程筛选、采集和重连。
- 具有证书及签名服务时接入安装包代码签名。

云端无法访问本机 D:\xxxxx\xxxx；性能流水线需要脱敏测试数据或配置自托管 runner。Actions 用量和存储额度以仓库套餐及 GitHub 当前规则为准。
