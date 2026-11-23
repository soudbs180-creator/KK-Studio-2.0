# Wave N 规格

## 基线与边界

- 基线：`6400b2e1b85e169220def637777dd6ceefb52ca1`
- 分支：`fix/TASK-WAVE-N-FLAGS-CANVAS-20261111`
- 目标文件：`src/app/featureFlags.ts`、`scripts/testing/task-workbench-browser.mjs`、`package.json`
- 不允许修改：Canvas 产品 UI、恢复提示、Provider 表单、Canvas 旧测试契约。

## 验收

1. `VITE_KK_FF_TASK_WORKBENCH_PLANNER/EXPORT=1` 只由显式 runner 注入，生产默认值仍为关闭。
2. Planner 场景在显式 harness 下通过；旧 Export 场景若被 Provider 字段契约阻断，必须保留原始断言和阻塞分类。
3. Canvas 390/320 失败必须绑定当前 Figma 读回；没有支持控件的设计证据时保持 BLOCKED。
