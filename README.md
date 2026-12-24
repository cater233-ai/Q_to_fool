# Q_to_fool

Windows 刷题应用，采用 Tauri 2、Rust、React 和 TypeScript，按 MIT 协议开源。当前阶段集中调整顶栏、侧栏和浮窗。内容区暂时只显示页面名称，未定稿的练习界面已撤下，原有学习数据保留。

## 启动与构建

Windows 正式版在 `bin/windows/release/q-to-fool.exe`，调试版在 `bin/windows/debug/q-to-fool.exe`。两者均可直接启动。成品由本机构建生成，不提交到 Git。

首次从源码开发需要 Rust MSVC、Windows SDK、WebView2 和 Node.js 24 或更新版本。在项目根目录执行 `npm ci`，再按需运行下列命令。

| 命令 | 用途 |
| --- | --- |
| `npm run dev:desktop` | 启动带前端热更新的 Windows 开发窗口 |
| `npm run build` | 构建正式版并更新 `bin/windows/release/` |
| `npm run build:debug` | 构建内嵌前端的调试版并更新 `bin/windows/debug/` |
| `npm run dev` | 仅启动 Vite 前端预览，无法使用桌面接口 |
| `npm run build:web` | 检查 TypeScript 并编译前端到 `dist/` |
| `npm run check` | 检查类型、前端测试、Rust 测试、格式和 Clippy |

构建时请先关闭正在使用的同名成品。已有的 `npm run tauri -- dev` 和 `npm run tauri -- build --no-bundle` 仍可用。当前不生成安装包。

## 源码导航

| 要修改的内容 | 从这里开始 |
| --- | --- |
| 应用入口和启动流程 | [src/main.tsx](src/main.tsx)、[src/app/](src/app/) |
| 顶栏与左侧导航 | [src/layouts/](src/layouts/) |
| 浮窗和分类管理 | [src/dialogs/](src/dialogs/) |
| Agent、学习逻辑和内置插件 | [src/features/](src/features/) |
| 状态、接口类型和桌面通信 | [src/stores/](src/stores/)、[src/contracts/](src/contracts/)、[src/services/](src/services/) |
| 配色、布局和组件样式 | [src/styles/](src/styles/) |
| Rust 桌面入口和应用初始化 | [main.rs](src-tauri/src/main.rs)、[lib.rs](src-tauri/src/lib.rs) |
| Rust 命令、存储和模型服务 | [commands/](src-tauri/src/commands/)、[database.rs](src-tauri/src/database.rs)、[agent/](src-tauri/src/agent/) |

更多说明见[工程结构与开发约定](docs/architecture.md)。

## 配置 Agent

1. 打开「设置 → Agent」，选择兼容 Chat Completions 或 Responses 的接口。
2. 填入服务商提供的 API 基础地址和模型名称。基础地址一般以 `/v1` 结尾。支持 HTTPS 及回环地址的 HTTP 服务。
3. 按需填写 API Key。选「保存配置」仅保存到本机，选「保存并测试」会额外向服务商发送一次测试请求，可能产生费用。
4. 点顶栏 Agent 打开聊天。点击「会话」可切换、重命名和删除会话。Enter 发送，Shift + Enter 换行，Esc 收起。

Agent 可提议导航、练习、收藏、复习、打开浮窗或指定设置页、切换主题、调整左栏和启停内置记忆卡片。每项操作均需本人确认。若服务不支持工具，请在 Agent 设置中关闭操作提议。

## 数据边界

- 答题、会话和草稿明文保存在应用数据目录的 SQLite 文件中。Windows 凭据管理器按规范化后的服务地址保管密钥。切换地址不会迁移旧会话。清理旧密钥时请切回对应地址。
- 发送时会携带当前会话最近最多 24 条有效消息。默认勾选「附带学习数据」，包括所在页面、题目、选项、所选答案、题库主题与编号、错题和收藏等编号及汇总。提交后还会包含答案和解析。取消勾选可停止附加学习数据，仍会发送本会话的对话文本。
- 模型只能提议已开放的操作。打开设置页不会读出配置。密钥、服务地址修改、会话删除、文件操作和退出程序均未开放给模型。
- 题库导入导出、备份恢复、第三方插件 SDK 和其他数据库尚未实现。
