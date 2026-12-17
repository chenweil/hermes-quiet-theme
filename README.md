# hermes-quiet-theme

Hermes Desktop 的两个小东西（单文件 ESM，无构建步骤）：

| 目录 | 是什么 | 作用 |
|---|---|---|
| `quiet/` | **Quiet** 主题 | 极简灰阶 + 克制的 emerald 点缀；JetBrains Mono；亮/暗双模式（`THEMES_AREA` 注册） |
| `auto-fold/` | **auto-fold** 侧栏折叠插件 | 任何时刻只展开「当前对话所属 agent」的卡片，其它 agent 卡片折叠（手动点开别的会立刻折回） |

## 安装（从 GitHub）

Hermes Desktop：**Capabilities → Plugins → Install from Git**，填仓库 + 子目录：

- 主题：`chenweil/hermes-quiet-theme#quiet`
- 侧栏折叠：`chenweil/hermes-quiet-theme#auto-fold`

或一键链接（Deep Link，会弹确认对话框，Desktop 组件打勾确认后才装）：

- `hermes://plugin/install?repo=chenweil/hermes-quiet-theme%23quiet`
- `hermes://plugin/install?repo=chenweil/hermes-quiet-theme%23auto-fold`

装完落在 `~/.hermes/desktop-plugins/<name>/`（热加载）。

也可以手动（会失去 Git 安装来源记录）：

```bash
cp -R quiet auto-fold ~/.hermes/desktop-plugins/
```

然后 ⌘K → **Reload desktop plugins**（新文件夹通常也会被目录 watch 自动发现）。

- 主题：设置 → 外观 → 主题 → 选 **Quiet**。
- auto-fold 默认启用（`defaultEnabled` 默认 true），无需额外设置。

## auto-fold 行为

- **不变式**：带 `aria-current="true"` 的 agent 卡片（当前对话 / 草稿所属的 agent）保持展开；其它卡片的折叠开关若开着就点掉。手动展开别的卡片会被立即折回。
- 搜索时卡片被强制展开（开关 `disabled`），插件跳过 —— 不影响搜索。
- 切换对话 → 焦点变化 → 自动对齐。
- 实现：`host.state.focusedStoredSessionId` 订阅 + `MutationObserver`，通过侧栏的 `data-slot` 契约（`agent-group` / `agent-heading` 内 `button[aria-expanded]:not([aria-haspopup])`，即折叠开关，不是 Radix 的菜单触发器）点按钮，走 app 自己的 onToggle → 持久化到 `$sidebarAgentExpanded`。

### 注意

- `auto-fold` 依赖 Hermes Desktop 的 DOM 契约（`data-slot="agent-group"`、`aria-current`、`aria-expanded`），app 升级后若改动可能失效。
- 想临时展开别的 agent 的旧对话：用搜索 / Pinned 区，或点该 agent 的卡片头（开新对话即切换焦点）。想要「只在切换对话时对齐」的宽松模式，把 `sync()` 里的 `shouldBeOpen` 目标改成仅响应 focus 变化的批量折叠即可。
