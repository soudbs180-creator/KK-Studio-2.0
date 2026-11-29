parent: TASK-KVIS-PEN-CONVERGE-20261129

# 收敛规格与验收标准

- **Pen 唯一真值与行尾保护**：唯一主稿固定为 `D:\KK Design\design\kk-design.pen`，通过 `.gitattributes` 锁定 `design/*.pen text eol=lf`，消除跨工作树检出导致的哈希漂移。
- **Pen 本地 UI 对齐**：
  - 首页 `BdD4P` 对齐 `P48e8K` 单排展区切换与分类筛选栏、`n0yZ6` 快捷场景胶囊及 `BWhZT` 精选技能卡网格；
  - 默认开放任务工作台 `Plan` 阶段页（`taskWorkbenchPlanner.enabled = true`），使已同步的 Pen `05` 节点（`ZGPKi`、`eMdJl`、`M6D0t`、`dQn1L`）在日用客户端与开发态直接可达；
  - `VisualDNA`（`yTP0W`）补充非 Tauri 环境的 `localStorage` CAS 持久化回退，双端一致可见可用。
- **KVIS 15 项动态视觉技能收口**：
  - 全量实现 `VISUAL_SKILL_IDS` 15 项技能契约描述、中文标签与按复杂度/预算/依赖解析的 `selectDynamicVisualSkills`（单次最多加载 8 项）；
  - 落地产品结构守卫、自然语言反推清洗、提示词优化、光影材质规划、品牌适配、电商主图/详情版式、海报可编辑排版区、多尺寸延展、多模型提示词适配与系列图一致性审计，并挂接 `kk.visual-intelligence` 内核插件。
- **多工作树零重复收敛**：归并 `042f58f9`、`a4de9ac4`、`7f6bb4ee`、`24ae111d`、`4b84a345` 独立修复，主目录 `D:\KK Design` 与日用桌面二进制统一对齐至同一验证提交。
