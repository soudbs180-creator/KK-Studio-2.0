# Agent 多光标 Presence 规格

## 数据模型

```ts
interface AgentProfile {
  id: string;
  name: string;
  colorToken: string;
  role: string;
}

interface AgentPresence {
  id: string;
  name: string;
  colorToken: string;
  role: string;
  kind: "human" | "ai";
  status: "idle" | "working" | "waiting" | "done";
  cursorWorld: { x: number; y: number };
  selectedNodeId?: string;
  viewport?: { x: number; y: number; scale: number };
  lastSeenAt: number;
}
```

`AgentProfile` 可持久化到 Agent 配置或项目协作角色；`AgentPresence` 只在当前会话存在。颜色使用现有设计 Token 名称，不在业务样式中新增裸色值。

## 画布渲染

新增 `CanvasPresenceLayer` 作为 `CanvasSurface` 的顶层兄弟层，放在节点层之后，使用 `pointer-events: none`。每个 presence 显示：

- 光标 SVG 或 CSS 图形；
- Agent 名字；
- 角色或当前步骤；
- idle/working/waiting/done 状态点；
- 可选的当前节点焦点标记。

世界坐标到画布表面坐标：

```ts
screenX = transform.x + cursorWorld.x * transform.scale;
screenY = transform.y + cursorWorld.y * transform.scale;
```

用户指针发布前先通过现有 `toSurfacePoint` 得到画布表面坐标，再逆变换为世界坐标：

```ts
worldX = (surfaceX - transform.x) / transform.scale;
worldY = (surfaceY - transform.y) / transform.scale;
```

光标图形保持屏幕视觉尺寸，不随画布缩放放大。presence 更新使用 requestAnimationFrame 和 20–30Hz 上限，渲染端可对相邻位置做插值。

## 生命周期

1. Agent 加入项目或任务时发送 `presence.join`。
2. 名字、角色和状态变化发送 `presence.update`。
3. 光标移动只发送坐标增量或最新位置，不发送完整画布快照。
4. 客户端每 5 秒发送 heartbeat。
5. 超过约 10 秒没有更新时间，客户端隐藏并清理 presence。
6. SSE 断开或 Agent 任务结束时发送 `presence.leave`。

## 同机 SSE 方案

第一版跨标签页实现复用 `vendor/canvas-agent`：

```text
POST /canvas/presence
GET  /events -> presence_update
```

`CanvasSession` 维护按 project/canvas scope 隔离的 presence Map。服务端验证 clientId、scope、名字长度、Token、有限坐标和消息大小，只向同 scope 客户端广播。presence 不复用 `/canvas/state`，也不写入 SQLite EventBus。

## 权限与跟随

- can view：可看到 presence、隐藏 presence、跟随 Agent。
- can edit：可执行已有画布编辑操作。
- Follow 只改变当前用户 viewport，不锁定画布，也不改变其他用户的 presence。
- Spotlight 属于后续增强项，第一版只保留数据模型中的 viewport 可选字段。

## 预期文件范围

### 第一阶段

- `src/domain/agentPresence.ts`
- `src/features/agent/presenceStore.ts` 与公开出口
- `src/components/canvas/CanvasPresenceLayer.tsx`
- `src/components/Canvas.tsx`
- `src/styles/canvas-presence.css`
- `design/figma-component-map.json`
- `tests/unit/agentPresence.test.ts`
- `tests/browser/canvas-agent-presence.spec.ts`

### 第二阶段

- `vendor/canvas-agent/src/canvas/session.ts`
- `vendor/canvas-agent/src/server/http.ts`
- `src/features/agent/agentApi.ts`
- `src/features/agent/agentConnection.ts`
- `src/features/agent/agentTypes.ts`
- SSE/生命周期单测和浏览器多标签回归

## 验收条件

- 单页面同时渲染至少 4 个带不同名字、颜色和状态的 Agent 光标。
- 平移、缩放、窗口尺寸变化后，光标仍准确锚定世界坐标。
- 当前用户拖动节点时，presence 层不拦截指针事件。
- Agent 光标不出现在 `ProjectCanvas`、Undo/Redo、导出包或历史事件中。
- Agent 状态结束、页面关闭和 heartbeat 超时后，光标会清理。
- 同机多标签只接收同一 project/canvas scope 的 presence。
- UI 变更先在当前 Figma 文件中设计/核验，再同步 Token 和组件映射。

## 外部交互参考

- [Figma：调整缩放和视图选项（含 Multiplayer Cursors）](https://help.figma.com/hc/en-us/articles/360041065034-Adjust-your-zoom-and-view-options)
- [Figma：文件参与人数限制](https://help.figma.com/hc/en-us/articles/1500006775761-How-many-people-can-be-in-a-file-at-once)
- [Figma：Spotlight](https://help.figma.com/hc/en-us/articles/360040322673-Present-to-collaborators-using-spotlight)

