# 把 Hermes Desktop 调安静一点：hermes-quiet-theme 改了什么

Hermes Desktop 用起来没什么毛病，就是界面有点吵。侧栏里每个 agent 的对话列表都摊开着，一个 turn 里思考、工具调用、命令行一行行往下堆，右侧面板也一直占着大块宽度。用了一阵子，我把这几处做成了七个桌面插件，放在 GitHub 上，`chenweil/hermes-quiet-theme`。

七个插件都是单文件 ESM，不用构建，也不改 app 源码，放进 `~/.hermes/desktop-plugins/` 就热加载生效。

## quiet：主题

- 灰阶为主，emerald #6ee7b7 只做点缀
- 等宽字体用 JetBrains Mono
- 亮 / 暗双模式
- 在 设置 → 外观 → 主题 里选 **Quiet**（用 app 的 `THEMES_AREA` 注册）

![Quiet 主题：整体效果](https://img.51ai.vip/20261221110630995.png)

## auto-fold：侧栏只展开当前 agent

侧栏的 agent 卡片，同一时刻只有「当前对话所属 agent」那一张是展开的，其它都折着。手动点开别的卡片，插件会直接把它折回去。搜索时 app 会强制展开卡片，插件不去碰。切换对话后自动对齐。

![auto-fold：侧栏只展开当前对话所属 agent 卡片](https://img.51ai.vip/20261221110640594.png)

## work-fold：把过程折成一行 `Working ▸`

每个 turn 里的思考、工具调用、命令行、等待响应等过程行，都收进一行 `Working ▸`，正文单独留着。运行中和已完成都管，等第一个 token 的阶段也算运行中。点一下 `Working` 就展开看灰色的过程行。没有工具调用、只剩 thinking 的 turn 也照折，纯文字的 turn 不动。

app 自带的「工作了 X」那一行，插件用 CSS 藏掉，换成 `Working ▸`。点开时调的还是 app 自己的折叠按钮。

![work-fold：思考与工具调用折成一行 Working ▸](https://img.51ai.vip/20261221110640595.png)

## machine-icons：机器名前的 emoji

侧栏机器行前面加一个 emoji，本机 💻、SSH 远程 ☁️、Remote 🌐、Cloud ☁️。点 emoji 可以改成自己喜欢的，存 localStorage。

![machine-icons：机器名前的 emoji](https://img.51ai.vip/20261221110640596.png)

## items-fold：Overview 项目列表折叠

Overview 右栏的「项目」列表默认只显示 10 行，底下有「显示全部 N」，展开后可以滚动。分类 chip 最多显示 4 个，多的收进「…」。

![items-fold：项目列表 10 行封顶，底下是「显示全部 N」](https://img.51ai.vip/20261221110640597.png)

## agent-pulse：头像上的对话数与状态灯

- 侧栏 agent 头像，右上角是打开的对话数徽标，右下角一颗状态灯（绿 = 处理中，黄 = 等你输入，红 = 出错，灰 = 空闲）。
- 最左侧的 rail 上，看板下面（一条分割线隔开）给「有对话」的 agent 显示头像，没对话的跳过，点击就跳到该 agent 的对话。
- 数据从 layout tree、`session.active_list` 轮询、host 事件和侧栏 DOM 的 live 标记这几处拿。

![agent-pulse：侧栏 agent 头像上的对话数徽标与状态灯](https://img.51ai.vip/20261221110640598.png)

![agent-pulse：最左侧 rail 上的 agent 头像（看板下面）](https://img.51ai.vip/20261221110640599.png)

## panel-width：右侧面板的宽度

- 默认 280px，这是 Overview 面板自己能拖到的最窄值。
- 只要有东西需要宽度就加宽到 820px：Browser 标签、文件预览（Markdown、代码、图片都算）、artifact 预览，还有终端和 Review 调到最前的时候。它们全关掉、只剩 Overview 时缩回 280px。文件树不算，它窄一点挺好。
- 宽度变化有 450ms ease-in-out 动画。
- 面板宽度就是一个 CSS 变量 `--developer-tool-panel-width`，插件改这个变量，顺手写进 localStorage。
- 怎么判断要不要宽：preview 类看布局树里有没有 `preview-tile:*`（`url:` 是 Browser，`file:` 是文件预览，`artifact:` 是 artifact）；终端和 Review 在 simple 模式下即使隐藏也一直挂在树的 panes 里，所以只看面板组当前 `active` 的是不是它们。
- 中间踩过一个坑，直接上 CSS transition 会卡顿。每帧都会重排整个聊天区，一帧约 100ms，280ms 的动画只渲染出 3 帧。后来改成过渡期间把聊天区宽度冻住（`width/minWidth/maxWidth` 固定为当前 px + `overflow: hidden`），动画结束再解冻，帧时间回到 8–9ms。

![panel-width：只有 Overview 标签时的最窄宽度](https://img.51ai.vip/20261221110640600.png)

![panel-width：点 + 开 Browser 标签后加宽](https://img.51ai.vip/20261221110640601.png)

## 安装

Hermes Desktop → Capabilities → Plugins → Install from Git，填 `chenweil/hermes-quiet-theme#<插件名>`，比如 `chenweil/hermes-quiet-theme#quiet`。七个插件分别是 quiet、auto-fold、work-fold、machine-icons、items-fold、agent-pulse、panel-width。

也可以手动装：

```bash
cp -R quiet auto-fold work-fold machine-icons items-fold agent-pulse panel-width ~/.hermes/desktop-plugins/
```

## 依赖和限制

整套东西都是插件，不改 Hermes Desktop 本体。折叠类插件依赖 app 的 DOM 契约（`data-slot`、`aria-current`、`aria-expanded`、`data-message-streaming` 这些），app 一升级、DOM 一改就可能失效，到时候只能跟着修。
