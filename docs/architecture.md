# 工程结构与开发约定

仓库根目录管理前端和构建命令，`src-tauri/` 是 Rust 工程根目录。Windows 是当前开发目标。

## 依赖与自研取舍

优先查找项目已有实现和平台 API。通用能力先评估成熟库的维护情况、许可证、包体、跨平台支持和接入成本。业务规则、交互细节或现有方案明显不合适的部分可以自研。比较时同时考虑可读性、测试成本、功能和视觉效果。性能优化以实际测量为依据。

## 前端

- `src/main.tsx` 启动 React，注册窗口关闭前的保存流程。应用布局由 `app/App.tsx` 组合，`app/persistence.ts` 负责加载、延迟保存和退出前写入。
- `layouts/` 放顶栏和左栏。浮窗放在 `dialogs/`。尚未确定的页面保留标题，待设计确认后再添加页面组件。
- `features/agent/` 分开管理聊天面板、会话列表、服务配置和消息处理。`features/study/` 放题目与学习规则，`features/plugins/` 放内置插件逻辑。
- `stores/workspace.ts` 声明应用状态。`contracts/desktop.ts` 声明跨模块接口。`services/desktop.ts` 集中封装 Tauri 调用，界面组件不直接拼接 IPC 命令。
- `styles/` 中的 `base.css` 管理主题和基础控件，`layout.css` 管理窗口与导航，`dialogs.css` 和 `agent.css` 分别管理浮窗与聊天。

## Rust

- `src-tauri/Cargo.toml` 定义一个桌面可执行目标和一个库目标。Cargo 默认从 `src/main.rs` 编译桌面程序，库入口为 `src/lib.rs`。目前只有一个主程序，不需要额外的 `src/bin/`。库代码按模块分布在源码目录中。
- `lib.rs` 负责初始化应用、注册共享状态和命令。桌面入口仅调用 `q_to_fool_lib::run()`。保留移动端入口标记，尚未配置 Android 工程。
- `commands/` 是前后端通信边界。`workspace.rs` 处理工作区读写，`agent.rs` 转发请求、取消和配置操作。
- `agent/mod.rs` 管理模型配置和请求生命周期。`agent/provider.rs` 负责地址校验、协议转换和 HTTP 通信。
- `database.rs` 负责 SQLite 存取。`credentials.rs` 单独访问 Windows 凭据管理器，密钥不写入工作区。

## 应用命令与 Agent

每个可独立执行的新功能都应留出带类型的调用入口。界面、快捷键、Agent 和后续插件可共用相同的业务实现。拖动中的指针坐标、输入焦点等临时交互状态由组件维护。

1. 在 `src/contracts/desktop.ts` 声明操作名和最小输入。具体实现放在对应功能模块，使用 `src/app/commands.ts` 或 `src/app/workspaceCommands.ts` 注册。组件通过 `commands.invoke` 调用。未实现的操作仅保留类型声明，可用 `commands.has` 判断是否已接入。
2. `src/services/commands.ts` 负责应用内注册、调用和注销。动态功能停用时调用注册返回的注销函数。插件 SDK 后续再设计，内部注册表只交给宿主。
3. 开放给模型时，在 Rust 的 `agent/provider.rs` 的 `ACTIONS` 清单添加操作说明。Chat Completions 和 Responses 使用同一清单生成工具参数并过滤返回值。前端在 `src/features/agent/actions.ts` 校验目标、生成中文预览并映射到明确的应用命令。学习规则由 `features/study/study.ts` 负责。
4. 确认时重新检查服务地址、工具开关、回执和当前状态，再执行命令，将结果写回原会话。模型返回的文本不能直接传给 Tauri 命令或命令注册表。新操作应覆盖合法参数、非法参数、重复确认和状态变化测试。

例如，界面切换主题和 Agent 确认切换主题都调用 `view.theme`。模型可以提议打开数据库设置页，数据库切换和备份恢复仍待实现。模型服务配置和密钥管理走本地专用接口。

## 构建与测试

根目录的 `scripts/tauri.mjs` 调用项目锁定的 Tauri CLI。构建时由 `src-tauri/tauri.conf.json` 先运行 `npm run build:web`，再由 Cargo 编译并嵌入前端资源。Windows 默认目标构建成功后，脚本从 Cargo 元数据定位 EXE，通过临时文件更新 `bin/windows/<profile>/`。指定其他目标或自定义 Cargo 参数时保留 Tauri 原生输出。

| 目录 | 内容 |
| --- | --- |
| `bin/` | Windows 正式版与调试版 EXE |
| `dist/` | Vite 生成的前端静态资源 |
| `node_modules/` | npm 安装的依赖 |
| `src-tauri/gen/` | Tauri 生成的配置描述文件 |
| `src-tauri/target/` | Cargo 编译缓存、库、调试符号和原始 EXE |

以上目录均由工具生成，已从 Git 排除。保留并提交 `package-lock.json` 和 `src-tauri/Cargo.lock`。应用数据独立存放在 Windows 用户应用数据目录，不使用工程目录。

前端测试放在根目录 `tests/`，运行 `npm test`。Rust 单元测试与对应模块放在一起，运行 `npm run test:rust`。提交前在根目录运行 `npm run check`。
