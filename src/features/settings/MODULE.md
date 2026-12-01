# 应用快捷键与设置逻辑（module: settings）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module settings`

## 定位

管理全局、画布与输入框作用域快捷键的注册表、按键组合规范化、系统保留键与业务冲突检测以及本地自定义持久化。

## 对外接口

- 快捷键注册与冲突检测（`shortcutsRegistry.ts`）：`SHORTCUTS_STORAGE_KEY`、`DEFAULT_SHORTCUTS`、`normalizeKey`、`normalizeKeys`、`serializeKeyCombo`、`isModifierOnly`、`checkConflict`、`getShortcuts`、`getShortcut`、`updateShortcut`、`resetShortcut`、`resetToDefaults`。
- 类型导出：`ShortcutScope`（`global` | `canvas` | `composer`）、`ShortcutDefinition`、`ConflictCheckResult`。

## 依赖

- 零外部源码依赖（纯 TypeScript 状态与 `localStorage` 读写，无 React/Tauri 强耦合）。

## 当前状态

- 2026-12-01：Desktop 设置与模型接入浮层对齐 `dutBI` / `GPi92`，插件与 MCP 深链接进入「扩展与工具」下各自的详情。
- 2026-12-01：窄窗 Web 默认进入分类 `JoDyB`，通用详情 `V5y4V` 独立滚动，明确目标链接仍直达详情。
- 2026-11-30：设置侧栏 `BnwUr`/`jBDjR` 保持唯一当前项；渠道分段导航不再误绑 `S0tP2`。
- 2026-11-29：模型接入及渠道详情共用唯一当前导航项，选中底色随分类立即切换。

- 2026-10-16：设置中心整体（FEAT-022）处于 `PARTIAL`，本切片已接入 `ShortcutsManagementPage.tsx` 与 `KeystrokeRecorder.tsx`。
- 2026-11-11：模块卡初始化，内部结构极简稳定（2 个文件）。

- U2E：接入已有入站配置引擎、六个目标及安全撤销；首启和设置共用四个接入渠道，开源致谢消费正式清单。

- 视觉基因支持按范围查看，显示验收候选与本机留白估算，用户批准后记录修订。

- 首次接入的 API 详情复用日常连接配置、测试与系统凭据。返回时保留本次填写，完成引导仅保留已保存连接。日常设置仍使用独立的连接列表。

## 决策与坑

- 快捷键系统保留拦截：`SYSTEM_RESERVED_COMBOS`（如 `CTRL+C`、`CTRL+V`）与跨作用域冲突由 `checkConflict` 拦截，修改注册逻辑时严禁放行系统剪切板热键。
- 修饰键排序规范：`MODIFIER_ORDER` 固定为 `ctrl(1) < alt(2) < shift(3) < meta(4)`，持久化与比对前必须经过 `serializeKeyCombo` 规范化，避免键序差异导致漏判冲突。
- 职责边界提醒：大部分设置页 UI 组件目前位于 `src/components/settings/`，本切片仅承载设置域逻辑与快捷键注册；未来插件化时可作为统一 Settings Schema 协调入口。

## 参考

- 功能卡：`docs/features/feat-022-settings.md`
- UI 消费方：`src/components/settings/ShortcutsManagementPage.tsx`、`src/components/settings/KeystrokeRecorder.tsx`
