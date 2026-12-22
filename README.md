# hermes-quiet-theme

Hermes Desktop 的八个小东西（单文件 ESM，无构建步骤）：

| 目录 | 是什么 | 作用 |
|---|---|---|
| `quiet/` | **Quiet** 主题 | 极简灰阶 + 克制的 emerald 点缀；JetBrains Mono；亮/暗双模式（`THEMES_AREA` 注册） |
| `auto-fold/` | **auto-fold** 侧栏折叠插件 | 任何时刻只展开「当前对话所属 agent」的卡片，其它 agent 卡片折叠（手动点开别的会立刻折回） |
| `work-fold/` | **work-fold** 过程折叠插件 | 一个 turn 的思考 + 工具等过程行折成一行 `Working`（点开看灰色过程），只留正文；运行中/已完成都生效；组内有工具失败 → `· N failed`（红），等太久/卡住 → `· stalled 1:23`（橙）标在折叠行上 |
| `machine-icons/` | **machine-icons** 设备 emoji 插件 | 侧栏机器名前面加 emoji（本机 💻 / SSH 远程 ☁️ / Remote 🌐 / Cloud ☁️），点 emoji 可改自己的 |
| `items-fold/` | **items-fold** 列表折叠插件 | Overview 的「项目」列表默认只显示 10 行，点「显示全部 N」展开（可滚动）；分类 chip 最多 4 个，多的收进「…」 |
| `agent-pulse/` | **agent-pulse** 头像脉冲插件 | 侧栏 agent 头像：打开的对话数徽标 + 状态灯（绿=处理中 / 黄=等你输入 / 红=出错）；最左侧栏看板项正下方（分割线隔开）给有对话的 agent 显示头像，点击聚焦该 agent 的对话 |
| `panel-width/` | **panel-width** 侧面板宽度插件 | 右侧面板（Overview / Browser / 文件预览 / …）：默认最窄 280px；出现任意 preview 标签（`preview-tile:*`：Browser、文件 / Markdown 预览、artifact 预览）或 terminal / review 在最前时加宽到 820px；都关掉只剩 Overview 时缩回最窄 |
| `quiet-toggle/` | **quiet-toggle** 安静模式快捷键 | 一个全局热键（默认 `⌘⌥Q`）在「折叠（默认）」⇄「全部展开（app 原生）」之间切换：OFF 时 work-fold / auto-fold / items-fold 全停 |

## 安装（从 GitHub）

Hermes Desktop：**Capabilities → Plugins → Install from Git**，填仓库 + 子目录：

- 主题：`chenweil/hermes-quiet-theme#quiet`
- 侧栏折叠：`chenweil/hermes-quiet-theme#auto-fold`
- 过程折叠：`chenweil/hermes-quiet-theme#work-fold`
- 设备 emoji：`chenweil/hermes-quiet-theme#machine-icons`
- 项目列表折叠：`chenweil/hermes-quiet-theme#items-fold`
- 头像脉冲：`chenweil/hermes-quiet-theme#agent-pulse`
- 侧面板宽度：`chenweil/hermes-quiet-theme#panel-width`
- 安静模式快捷键：`chenweil/hermes-quiet-theme#quiet-toggle`

或一键链接（Deep Link，会弹确认对话框，Desktop 组件打勾确认后才装）：

- `hermes://plugin/install?repo=chenweil/hermes-quiet-theme%23quiet`
- `hermes://plugin/install?repo=chenweil/hermes-quiet-theme%23auto-fold`
- `hermes://plugin/install?repo=chenweil/hermes-quiet-theme%23work-fold`
- `hermes://plugin/install?repo=chenweil/hermes-quiet-theme%23machine-icons`
- `hermes://plugin/install?repo=chenweil/hermes-quiet-theme%23items-fold`
- `hermes://plugin/install?repo=chenweil/hermes-quiet-theme%23agent-pulse`
- `hermes://plugin/install?repo=chenweil/hermes-quiet-theme%23panel-width`
- `hermes://plugin/install?repo=chenweil/hermes-quiet-theme%23quiet-toggle`

装完落在 `~/.hermes/desktop-plugins/<name>/`（热加载）。

也可以手动（会失去 Git 安装来源记录）：

```bash
cp -R quiet auto-fold work-fold machine-icons items-fold agent-pulse panel-width quiet-toggle ~/.hermes/desktop-plugins/
```

然后 ⌘K → **Reload desktop plugins**（新文件夹通常也会被目录 watch 自动发现）。

- 主题：设置 → 外观 → 主题 → 选 **Quiet**。
- auto-fold / work-fold / machine-icons / items-fold / agent-pulse / panel-width / quiet-toggle 默认启用（`defaultEnabled` 默认 true），无需额外设置。

## 兼容性

- **测试环境**：Hermes Desktop（`hermes` v1.0.8 · git `a6a705983d` · Electron 44，2026-12-19）· macOS。
- **版本范围**：`hermes >=1.0.8 <2.0.0`。Hermes 的 `HermesPlugin` 导出没有版本字段，SDK 也没有 `engines` / 版本门槛，所以范围写在每个 `plugin.js` 的 `HERMES_COMPAT` 常量 + 这段 README 里。每个插件 `register()` 会用 `window.hermesDesktop.getVersion()` 读 `appVersion`，不在范围里就在 console 打一条 `console.error`（进 `~/.hermes/logs/desktop.log`，前缀 `[<plugin id>] built for Hermes Desktop >=1.0.8 <2.0.0, this is …`）——只警告，不自动停用。
- **依赖的 DOM 契约**（Hermes Desktop 前端重构可能改动；失效时先是「某块效果没了」，不会崩）：

  | 插件 | 依赖的契约 |
  |---|---|
  | auto-fold | `[data-slot="agent-group"]`（`aria-current`）+ `[data-slot="agent-heading"]` 内 `button[aria-expanded]:not([aria-haspopup])` |
  | work-fold | `[data-slot="aui_response-group"]`、`aui_thinking-disclosure`、`tool-block`、`aui_response-loading`、`aui_turn-activity`、`aui_turn-work-summary`、`data-message-streaming`、`data-prolonged`、`aui_error-card`、`activity-timer`、`text-destructive` |
  | items-fold | `section.portal-overview-section[data-section="items"]` 的 `.portal-overview-card` / `.portal-overview-row` / `.portal-overview-filter-chip` |
  | machine-icons | `[data-slot="gateway-heading"]` 的 `.portal-machine-name` |
  | agent-pulse | `[data-slot="agent-group"]` 卡片、`[data-slot="rail-plugins"]`、`[data-slot="collapsed-live-rollup"]`、侧栏 session-status 标记 |
  | panel-width | localStorage `hermes.desktop.layoutTree.v2*`、`--developer-tool-panel-width`、`preview-tile:*`、`portal-overview` / `terminal` / `review` |
  | quiet-toggle | `KEYBINDS_AREA` / `PALETTE_AREA`（SDK 正式接口）+ 其它插件读的 `<html data-quiet-off>` |
  | quiet（主题） | `THEMES_AREA`（SDK 正式接口，不依赖 DOM） |

- **升级后自检**：看 `~/.hermes/logs/desktop.log` 有没有 `[...] built for Hermes Desktop` 或 `[plugins] ... failed to register`；或直接看效果还在不在。
- **回退**：Capabilities → Plugins 里关掉对应插件就回到 app 原生样子（插件只加 DOM 属性 / 样式，关掉即撤）；要回旧版就按旧 release 的 sha 重装（`install_desktop_plugin('chenweil/hermes-quiet-theme#<name>', ref='<旧 sha>', force=True)`），历史版本见 Releases。

## auto-fold 行为

- **不变式**：带 `aria-current="true"` 的 agent 卡片（当前对话 / 草稿所属的 agent）保持展开；其它卡片的折叠开关若开着就点掉。手动展开别的卡片会被立即折回。
- **当前 agent 也可以自己折叠**：点它的折叠箭头（`button.portal-agent-collapse`）或者点它自己的卡片行（`.portal-agent-chat`）→ 折叠/展开切换，折叠后 auto-fold 不会把它弹回来；换到别的 agent 后这个「手折」标记清掉。切回它时再展开。
- **只有当前 agent 的卡片显示折叠/展开箭头**，其它卡片的箭头用 CSS 隐藏（`html:not([data-quiet-off]) [data-slot="agent-group"]:not([aria-current="true"]) … button.portal-agent-collapse { display: none }`）。安静模式关掉时这条 CSS 不生效。
- 搜索时卡片被强制展开（开关 `disabled`），插件跳过 —— 不影响搜索。
- 切换对话 → 焦点变化 → 自动对齐。
- 实现：`host.state.focusedStoredSessionId` 订阅 + `MutationObserver`，通过侧栏的 `data-slot` 契约（`agent-group` / `agent-heading` 内 `button[aria-expanded]:not([aria-haspopup])`，即折叠开关，不是 Radix 的菜单触发器）点按钮，走 app 自己的 onToggle → 持久化到 `$sidebarAgentExpanded`。用户自己的点击（`event.isTrusted`）才记录折叠意图，插件自己的 `.click()` 不算；点当前卡片行时在 capture 阶段拦下来换成 `toggle.click()`（不然那一下会开一个新对话）。

## work-fold 行为

- **一行 `Working ▸`，所有 process 行收进去**，三种状态都管：
  - **运行中**（group 内有 `data-message-streaming="true"`、`aui_response-loading` 或 active 的 `aui_turn-activity`）：把 `aui_thinking-disclosure`（思考）、`tool-block`（工具/命令行）、`aui_response-loading`（正在等待…）、`aui_turn-activity`（正在运行 …）折叠，整组变成一行 `Working ▸`。**等首 token 阶段也显示 Working**。
  - **已完成、app 有自带折叠**（`aui_turn-work-summary` 那一行「工作了 X」）：app 那行用 CSS 藏掉，我们的 `Working ▸` 顶替它；点击时调用 app 折叠按钮的 `.click()`，展开/收起状态仍以 app 的 `aria-expanded` 为准（单一行看着没变）。
  - **已完成、app 没折**（没调用工具 → 没有 TurnWorkSummary，只剩 `思考了 Xs` 行）：只要还有 thinking/tool 行，插件自己藏 → `Working ▸`，点开还原。
  - 纯文字（没有过程行）的 turn 不动。
- 点 `Working` → 展开，灰色过程行原样显示；再点折回。展开状态记在内存 WeakSet（运行中/自折叠）或 app 的 aria-expanded（代理折叠）。
- 用户要操作的卡片（审批、clarify、图片、delegate、set_theme…）用的是各自的 data-slot，不隐藏。
- **失败 / 卡住标注**（`data-wf-alert` 写在总结行上）：
  - **fail（红）**：组里有失败的工具行 — 叶子 `tool-block` 内含 `[class*="text-destructive"]`（app 的错误图标 / 标题染红）→ `Working · 1 failed`；或组里有 `aui_error-card`（没失败工具行时显示 `Working · failed`）。已完成的 turn 也会标。
  - **stall（橙）**：还在跑，但 app 自己的「等太久」信号出现 — `[data-prolonged="true"]`（`aui_turn-activity` / `aui_response-loading`，45s）或 pending 工具的 `activity-timer` ≥ 45s → `Working · stalled 1:23`（跟最大那个计时器）。
  - 轮询：MutationObserver 之外加了 1s tick（计时器/等待时间自己会变）；`alertFor(group, running)` 每次 sync 重算；属性监听加了 `data-prolonged`。
- 实现：`MutationObserver`（childList + 监听 `data-message-streaming`、`data-state`、`aria-expanded` 属性）；点击用 document 捕获阶段的委托监听；样式 `<style id="work-fold-style">` 注入；`aui_turn-work-summary` 被 `[data-work-fold] > …` 规则隐藏。

## machine-icons 行为

- 在侧栏机器行（`[data-slot="gateway-heading"]` 的 `.portal-machine-name` 前面）插一个 emoji span（`[data-machine-emoji]`）。
- 默认按 connection 的 kind：`local` → 💻、`ssh` → ☁️、`remote` → 🌐、`cloud` → ☁️；查不到 connection 时 `This device` → 💻，其余 → 🖥️。（connection 列表通过 `host.connections()` 拿。）
- **点 emoji** 弹出小面板：输入新 emoji → 回车 / 保存；或点「默认」清掉自定义。配置存 ctx.storage（localStorage `hermes.plugin.machine-icons.emojis`，`{ "<设备名>": "emoji" }`）。
- 点击 emoji 时 `stopPropagation`，不会触发机器行的折叠。
- 实现：`MutationObserver`（childList）+ document 捕获阶段委托点击；`React` 重渲染丢了 span 会补回。

## items-fold 行为

- 针对 Overview 右栏的 `section.portal-overview-section[data-section="items"]`（「项目」区）。
- **列表 10 行封顶**：`data-items-fold="collapsed"` 时 CSS 隐藏 `.portal-overview-card > .portal-overview-row:nth-child(n+11)`；卡片下出现一行 `显示全部 N`。点它 → `expanded`（全部展开，卡片 `max-height: 55vh; overflow-y: auto` 可滚动）；再点 `收起` 折回。
- **分类 chip（含「全部」）只切 filter**：点任何 chip → `expanded.delete` → 回到 10 行折叠态；列表展开只有「显示全部 N」这一条路。换 filter/换对话时行集签名变了也会自动折回。
- **分类 chip 最多 4 个**：`span` 计数的 kind chip 超过 4 个时，其余打 `data-items-fold-extra` 隐藏，末尾出现 `…` chip；点它切 `data-items-fold-chips="open"` 显示全部（按钮变 `收起`）。
- 实现：`MutationObserver`（childList + `aria-pressed` 属性）+ document 捕获阶段委托点击；注入的按钮/属性都在 dispose 时清掉。

## agent-pulse 行为

- **侧栏 agent 卡片**：头像右上角是「打开的对话数」pill（该 agent 未关闭的 session tab 数 + workspace 主对话），右下角一颗状态灯：绿=有会话在运行（working）、黄=有会话在等你输入（waiting）、红=该会话收到 error 事件（5 分钟 TTL）、灰=空闲。
- **agent 身份 = `connectionId::profile`**（卡片 agent prop 里的 connectionId + profile）：本机 `local::default`（Mac）和 `tx-vm::default`（tx-vm 机器的 default agent）是两个 agent，不能按 profile 名合并。tab 归属读 tiles 记录（tile 的 `ownerRoute`，没有则看 bucket：`conn:<cid>::<profile>` 或本机 `default` 桶）；workspace 主对话的归属依次查 tiles → owner hints（`hermes.desktop.sessionOwnerHints.v1`）→ `host.state.focusedSessionOwner`。最左栏 rail 也按这个 key 出行，所以两个机器的 default agent 各有各的头像和数字。
- **最左侧栏看板项正下方**（插在看板所在的 `[data-slot="rail-plugins"]` 滚动区末尾，紧贴看板、上面一条 `.portal-rail-divider` 分割线）：**只有「有对话（count > 0）」的 agent 才出现头像按钮，没对话的跳过**；同样的数量徽标 + 状态灯。点击 → 聚焦该 agent 的对话：当前焦点属于它就按 tab 顺序循环到下一个，否则打开第一个开放的 tab（`host.openSession(id, { route: { connectionId, mode: local|remote, profile, targetProfile } })` —— 必须带 route，远端连接的会话才不会开错 backend）。
- 数据来源：localStorage 布局树（`session-tile:` 列表 + `workspace` 主对话）、session tiles（bucket → profile）、`host.request('session.active_list')` 2.5s 轮询（runtime id ↔ stored id、status）、`host.onEvent('error' | 'message.start')`、`host.state.focusedStoredSessionId / focusedSessionProfile`；agent 的 `{ profile, connectionId, label }` 从卡片按钮的 React fiber 读。
- 头像 artwork 直接 clone 自侧栏卡片的 `AgentOrb` DOM（`outerHTML`）；卡片未挂载（机器列表折叠）时用上次记下的快照，没有快照则显示首字母圆片。
- 实现：`MutationObserver` + document 捕获阶段委托点击；diag 写 `hermes.plugin.agent-pulse.diag`（`{ agents, rail, summary }`）。

### 注意

- 两个折叠插件都依赖 Hermes Desktop 的 DOM 契约（`data-slot` / `aria-current` / `aria-expanded` / `data-message-streaming`），app 升级后若改动可能失效。
- 想临时展开别的 agent 的旧对话：用搜索 / Pinned 区，或点该 agent 的卡片头（开新对话即切换焦点）。想要「只在切换对话时对齐」的宽松模式，把 `sync()` 里的 `shouldBeOpen` 目标改成仅响应 focus 变化的批量折叠即可。

## panel-width 行为

- 右侧面板（Overview / Browser 标签的那个 tool panel）宽度就是 CSS 变量 `--developer-tool-panel-width`（`app/redesign/developer-tool-panel.ts` 的 `DEVELOPER_TOOL_PANEL_WIDTH`，app 自己把持久化的 `$developerToolPanelWidth` 镜像到根元素上）。
- 插件每 500ms 读一次 `hermes.desktop.layoutTree.v2*.portal.simple`，任一条件成立 → 把变量设成 `820px`（并写 localStorage `hermes.desktop.developerToolPanelWidth`），否则 → `280px`（17.5rem，Overview 面板的 minWidth，也就是能拖到的最窄值）：
  - 树的任何 group 的 `panes` 里有 `preview-tile:*`：Browser（`preview-tile:url:*`）、文件 / Markdown 预览（`preview-tile:file:*`）、artifact 预览（`preview-tile:artifact:*`）；
  - 或者面板组的 `active` 是 `terminal` / `review`（这两个工具在 simple 模式下也一直挂在 tree 的 panes 里，所以只看是不是当前最前的那个；`files` 文件树不算，窄一点没关系）。
- 只在「模式」变化（narrow ↔ wide）时写一次；用户手动拖过的宽度在下一次模式切换前保留。
- 效果：默认最窄；开 Browser、开文件预览（Markdown 等）、开 artifact、把 terminal / review 调到最前 → 自动 820px；它们都关掉只剩 Overview → 自动缩回 280px。
- 宽度变化带 450ms ease-in-out 动画：插件注入 CSS `[style*="--developer-tool-panel-width"] { transition: flex-basis 450ms cubic-bezier(0.65, 0, 0.35, 1) }`（track 的 inline style 就是 `flex: 0 1 var(--developer-tool-panel-width, …)`，改 CSS 变量即自动过渡）；`prefers-reduced-motion` 下禁用动画。
- 丝滑的关键：过渡期间把聊天区（flex:1 的 workspace group）宽度「冻住」（`width/minWidth/maxWidth = 当前 px`，track `overflow: hidden`），否则每帧都要重排整个聊天 → 帧耗时 ~100ms，动画只剩 3 帧（顿挫）。动画结束（ANIM_MS+80ms）后解冻，聊天一次性重排到新宽度。

## quiet-toggle 行为

- **全局安静模式**：一个快捷键在「折叠（默认）」⇄「全部展开（app 原生）」之间切换。
  - 安静 ON：work-fold / auto-fold / items-fold 照常折叠；
  - 安静 OFF：这三个插件停止折叠——过程行原样显示、侧栏按 app 自己的状态（不强制）、Overview 项目列表全量（没有「显示全部」按钮）。
- 状态 = localStorage `hermes.quiet.off`（`'1'` = off）+ `<html data-quiet-off>` 属性（其它插件 sync 时读这个属性）。quiet-toggle 在 register 时从 localStorage 画出属性，切换时写 localStorage + 画属性 + `window.dispatchEvent(new CustomEvent('hermes-quiet-change'))`；三个折叠插件监听 `hermes-quiet-change` 立刻 resync。所有窗口共享同一份 localStorage，还用 `storage` 事件跟着同步。
- 注册：`KEYBINDS_AREA`（id `quiet-toggle.toggle`，默认 `mod+alt+q`，设置 → 键盘快捷键 → view 里可改）＋ `PALETTE_AREA`（命令面板搜 `quiet mode`）；切换时 `host.notify` 弹 toast：`安静模式：开 — 折叠` / `安静模式：关 — 全部展开`。
- 不影响：quiet 主题、machine-icons、agent-pulse、panel-width（它们不改信息量，只改样式/宽度/提示点）。
