# Agent 多光标 Presence 未来需求

- 状态：PLANNED / TODO
- 记录日期：2026-11-10
- 来源：用户提出“同一画布显示多个 Agent、分配名字和鼠标”的需求，并要求先沉淀为未来发展路线。

## 目标

在 KK Studio 画布中显示多个 AI Agent 的虚拟光标。每个 Agent 具有稳定的名字、颜色、角色和工作状态，光标跟随画布世界坐标移动，用户可以识别谁正在处理哪个区域。

## 当前事实

- 画布入口是 `src/components/Canvas.tsx`。
- `CanvasNodeLayer` 使用 `transform: translate(x, y) scale(scale)` 渲染世界空间节点。
- `useCanvasPointer` 已处理选择、拖动、平移、框选和指针捕获。
- `shadowEventBus` 是本机事件审计/SQLite 队列，不是远程 presence 通道。
- `vendor/canvas-agent` 已有本机 SSE/HTTP 会话、客户端 scope 和 Agent 状态广播。
- 当前依赖没有 Yjs、WebSocket、Liveblocks 等多人协作库。

## 核心决定

1. 第一版实现虚拟光标覆盖层，不创建多个操作系统原生鼠标。
2. 光标状态使用临时 presence，和 `ProjectCanvas`、撤销历史、导出文件、事件审计分开。
3. Agent 真正修改画布时调用现有 Canvas Operation；不通过伪造多个 `PointerEvent` 驱动画布。
4. 坐标统一保存为画布世界坐标，由每个客户端根据自己的 viewport 转换到屏幕位置。
5. 先做当前页面内的本地多 Agent，再复用现有 SSE 支持同机多标签，最后才考虑跨设备房间。

## 非目标

- 本任务不实现跨设备账号、房间服务、权限系统或 CRDT。
- 本任务不把 Agent 光标写入项目持久化数据。
- 本任务不替换现有画布底座，也不重构节点拖动和撤销系统。

## 设计依据

交互参考 Figma 的 Multiplayer Cursors、Follow 和 Spotlight：光标旁显示名字与颜色，presence 可隐藏或清理，跟随视图属于独立的用户行为。外部参考链接记录在 `spec.md`。

