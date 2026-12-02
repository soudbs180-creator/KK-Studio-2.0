# 本地账号（module: account）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module account`

## 定位（≤3 行）

本地优先的账号抽象与 Provider 实现。提供 `AccountProvider` 接口与唯一的 `LocalAccountProvider`（设备本地资料 + 本地用量预算），不依赖任何远程登录后端。

## 对外接口（index.ts 导出的核心符号与职责）

- 类型 `AccountProvider`（AccountProvider.ts）：账号能力的 Port 契约。
- `LocalAccountProvider` 实现 + 工厂 `getLocalAccountProvider`；辅助 `detectOsUsername`、`initialsFromName`、`resetLocalAccountStateForTests`。
- 常量：`LOCAL_ACCOUNT_STORAGE_KEY`（`kk:local-account-profile`）、`LOCAL_BUDGET_STORAGE_KEY`（`kk:local-account-budget`）、`LOCAL_ACCOUNT_CHANGED_EVENT`（`kk:local-account-changed`）。
- 类型：`AccountKind`、`AccountProfile`、`AccountProfilePatch`、`AccountSession`、`LocalUsageBudget`。

## 依赖（仅列消费的契约、Port、事件或能力）

仅自身 `accountTypes.ts` 类型；浏览器 `localStorage`（被沙箱禁用时回退到模块内 `Map` 内存存储）；通过 `LOCAL_ACCOUNT_CHANGED_EVENT` 自定义事件通知外部刷新。不消费网络、Tauri 凭据保险库或其它 feature 模块。

## 当前状态（≤5 行，结合 feat 卡片与近期变更）

- FEAT-017「账号与登录」为 PROTOTYPE：卡片代码位置仍是 `src/components/AccountPopup.tsx`（本地写死 UID），界面须显式标注 Prototype。
- 2026-11-11 `f62c7b4e`：R2 格式门禁归零；2026-11-09 `0469a819`：PR84 快进同步快照。
- 本模块提供本地资料/预算能力，但真实登录、订阅与云端身份仍未接通（ADR-019：账号可选）。

## 决策与坑（≤10 条，提炼长期有效的设计约束）

1. 账号是可选的（ADR-019）；任何功能不得因未登录而阻断本地创作与本地仓库。
2. `AccountProvider` 是 Port，替换成远程实现时不得改动调用方，只能换注入。
3. 存储键 `kk:local-account-*` 是既有用户数据，改名等于丢数据；新增字段走 `AccountProfilePatch`。
4. `localStorage` 在沙箱/隐私模式可能抛异常，读写必须保留内存回退（现有 `EMPTY_CATCH` 注释是刻意保留的）。
5. 变更必须派发 `LOCAL_ACCOUNT_CHANGED_EVENT`，否则设置页与账号弹窗状态不同步。
6. 本地用量预算只是本地记账，不能投影成平台额度或真实扣费；FEAT-018 仍 PROTOTYPE。
7. `resetLocalAccountStateForTests` 只供测试清理单例，禁止在生产路径调用。
8. 不得在本模块内联 API Key、Token 或任何凭据；凭据只存引用（见 domain/configTools.ts）。
9. `detectOsUsername` 只用于生成默认显示名，不视为身份凭据或已验证用户。
10. 无自有 Figma 节点；UI 侧 `AccountPopup` 视觉遵循 `docs/FIGMA-SYNC.md` 单向真值链。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-017-account.md`、`feat-018-credits.md`；ADR-008 / ADR-019 / ADR-020；`src/features/account/LocalAccountProvider.ts`。Figma 权威文件：`https://www.figma.com/design/ZiadpErDoFweCjG3uHjkM3/KK-Studio?node-id=91-2`（本模块无自有节点）。
