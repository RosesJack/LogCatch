# 代码结构与查询约定

- `main.cjs`：Electron 窗口、IPC、设备命令、项目生命周期。`workerEpoch` 区分重建前后的工作线程；旧线程消息与错误不得改变新项目状态。
- `store.cjs`：SQLite 所有者、实时入库、任务版本与分批重建。查询响应携带 revision，界面还用 ruleGeneration / sizeGeneration 排除过期响应。
- `core.cjs` / `query.cjs`：共享条件语义，实时查询、文件查询与高亮以此为准。禁用条件跳过；每个条件先处理大小写/正则/全词，再执行包含或不包含，最后 AND/OR 组合；级别与 PID 在组合之外作 AND 约束。
- `files.cjs` / `file-cache.cjs`：原文偏移索引与可恢复缓存。完成后才保存有效元数据，取消或错误不得发布为完整缓存。
- `file-query.cjs` / `file-query-parallel.cjs`：有界批次扫描。每一代查询固定自己的匹配器；不能在运行中读取其他任务替换后的匹配器。
- `renderer.js`：查询、分页、动画与交互状态。`workspace.js` 负责主题、选中查询与页内查找，`extended-controls.js` 提供进程和反馈入口。
- `processes.cjs`：纯函数解析进程列表与明确日志格式的 PID；消息正文中的任意数字不能被认定为 PID。

运行 `npm run format` 格式化代码，`npm run format:check` 检查格式，`npm test` 执行核心回归。界面回归脚本位于 `test/*-ui.cjs`。设备命令必须以参数数组调用，不能把设备名、包名或 PID 拼成 shell 命令。

使用技巧轮播集中维护在 `src/usage-tips.js`。新增、移除或调整用户功能时，同步更新技巧目录、README 产品说明和对应 Release 差异说明。`process-search.js` 负责可搜索进程框，`responsive-toolbar.js` 在窄窗口迁移原控件到更多菜单，禁止克隆带状态的控件。
