# KK Design 界面控制与能力下钻图

> **正式图名（给其他 Agent）**：`KK-CONTROL-FLOW-MAP`  
> **中文名**：界面控制与能力下钻图  
> **路径**：`docs/architecture/KK-CONTROL-FLOW-MAP.md`  
> **状态口径**：实线/「完整」= 已通；虚线/「进行中」= 未完成；未连 = 未完成或仅计划/原型  
> **数量真源**：`docs/features/features.registry.json`（下方快照由 `npm run features:write` 刷新）  
> **读法**：先看「当前进度快照」→ 再看主图「谁控制谁」；生成类经执行→网关→渠道后**结果回到界面**；对比等本地能力**不经网关**。

## 0. Agent 读写契约（必遵守）

首页创建项目时从归档原件读取 CSV 或 XLSX。附产品参考图时，能力组合解析需求、约束不可见视角并编译首图构图。连续 A+ 模块在同一母画布规划，画布保留构图卡。供应商任务绑定母图构图节点，收到成品原图后按实际像素自动裁切归档。重新打开项目从原有任务回执恢复，主 Agent 可单独重试本地归档。

桌面设置页可从 Microsoft Learn 发现三个工具，经原生确认执行文档搜索。FEAT-012 的通用 Agent 自动调用仍在验收中。Desktop 画布反推已用 12AI 实际分析归档母图，FEAT-045 的多阶段交付仍待验收。

1. **必读**：涉及产品进度、能力是否可用、或改 FEAT/界面/网关链路时，先读本文件（再读目标 `MODULE.md`）。
2. **必更 registry**：能力状态变更只改 `docs/features/features.registry.json` + 对应 `feat-*.md`（既有门禁）。
3. **必刷快照**：改完 registry 后执行 `npm run features:write`（同时刷新功能看板与本文件进度块）；`features:check` / `lint` / `verify` 会拦过期快照。
4. **必改主图标签**：若某 FEAT 从 PARTIAL→REAL（或反向），同步改下方 Mermaid 中「完整 / 进行中」与实线/虚线，使图与 registry 一致。
5. **新 FEAT**：必须出现在主图或「旁路表」；门禁校验本文件是否包含每个 `FEAT-xxx` ID。

<!-- CONTROL-FLOW-PROGRESS:START -->

> 本块由 `npm run features:write` 从 `docs/features/features.registry.json` 自动刷新（2026-12-01）。手改会被门禁打回。

## 当前进度快照（打开本文件先看这里）

| 状态 | 含义 | 数量 |
| --- | --- | ---: |
| REAL | 完整/已通 | 10 |
| PARTIAL | 进行中 | 37 |
| PROTOTYPE | 原型/勿当真 | 2 |
| PLANNED | 仅计划 | 1 |
| **合计** | | **50** |

### 全量 FEAT 一览

| ID | 功能 | 状态 | 区域 |
| --- | --- | --- | --- |
| FEAT-001 | 创作画布（节点/连线/编辑） | REAL（完整/已通） | canvas |
| FEAT-002 | BYOK 图片生成与持久任务宿主 | PARTIAL（进行中） | creation |
| FEAT-003 | 图片比例与清晰度参数 | PARTIAL（进行中） | creation |
| FEAT-004 | ComfyUI 本地出图链 | REAL（完整/已通） | creation |
| FEAT-005 | ComfyUI 工作流库（本地管理） | REAL（完整/已通） | creation |
| FEAT-006 | 视频生成节点 | PARTIAL（进行中） | creation |
| FEAT-007 | 音频生成节点 | PARTIAL（进行中） | creation |
| FEAT-008 | 文本创作节点 | PARTIAL（进行中） | creation |
| FEAT-009 | 对话与模型聊天 | PARTIAL（进行中） | creation |
| FEAT-010 | 语音输入 | PARTIAL（进行中） | creation |
| FEAT-011 | 本地技能 Skills | REAL（完整/已通） | intelligence |
| FEAT-012 | MCP 客户端 | PARTIAL（进行中） | intelligence |
| FEAT-013 | 连接器目录 | PARTIAL（进行中） | intelligence |
| FEAT-014 | 素材库与资产管理 | REAL（完整/已通） | system |
| FEAT-015 | 项目与项目包 | REAL（完整/已通） | system |
| FEAT-016 | 任务工作台与审批 | PARTIAL（进行中） | system |
| FEAT-017 | 账号与登录 | PARTIAL（进行中） | platform |
| FEAT-018 | 积分、订阅与平台额度 | PARTIAL（进行中） | platform |
| FEAT-019 | 云端保存与多端同步 | PARTIAL（进行中） | platform |
| FEAT-020 | 长期记忆服务 | PARTIAL（进行中） | platform |
| FEAT-021 | 应用内代理 | PARTIAL（进行中） | platform |
| FEAT-022 | 设置中心 | PARTIAL（进行中） | system |
| FEAT-023 | 导航、侧栏与多创作页 | PARTIAL（进行中） | system |
| FEAT-024 | Generation Gateway/Worker（持久后端） | PARTIAL（进行中） | backend |
| FEAT-025 | 生产生成去演示与显式离线夹具 | PARTIAL（进行中） | system |
| FEAT-026 | Windows 启动器与分享包 | PARTIAL（进行中） | system |
| FEAT-027 | Astra 研究助手 | PLANNED（仅计划） | future |
| FEAT-028 | Mobile 适配 | PARTIAL（进行中） | future |
| FEAT-029 | 提示词库 | PARTIAL（进行中） | creation |
| FEAT-030 | Agent 编排与画布交付契约 | PARTIAL（进行中） | intelligence |
| FEAT-031 | 统一任务态契约 | PARTIAL（进行中） | creation |
| FEAT-032 | 多供应商接入与多目标配置 | PARTIAL（进行中） | intelligence |
| FEAT-035 | 图片蒙版编辑 | PARTIAL（进行中） | creation |
| FEAT-036 | 画布图片对比 | REAL（完整/已通） | canvas |
| FEAT-037 | Web 本机伴随服务 | PARTIAL（进行中） | platform |
| FEAT-038 | 多平台 AI 模型网关 | PARTIAL（进行中） | backend |
| FEAT-039 | 画布喜欢、标签与分类搜索 | PARTIAL（进行中） | canvas |
| FEAT-040 | 扩图 | REAL（完整/已通） | creation |
| FEAT-041 | 高清修复 | REAL（完整/已通） | creation |
| FEAT-042 | 图层拆分 | REAL（完整/已通） | creation |
| FEAT-043 | 进阶画布操作 | PARTIAL（进行中） | canvas |
| FEAT-044 | 分镜、光学与逐帧拉片 | PARTIAL（进行中） | creation |
| FEAT-045 | 反推提示词流程编排 | PARTIAL（进行中） | intelligence |
| FEAT-046 | 视觉反推 vision.caption | PROTOTYPE（原型/勿当真） | intelligence |
| FEAT-047 | Agent 调度注册表与预算门 | PROTOTYPE（原型/勿当真） | intelligence |
| FEAT-048 | 配置代理工具 kk_config_* | PARTIAL（进行中） | platform |
| FEAT-049 | 功能开关体系 | PARTIAL（进行中） | system |
| FEAT-050 | 设置三层导航 | PARTIAL（进行中） | system |
| FEAT-051 | 软件更新页 | PARTIAL（进行中） | system |
| FEAT-052 | 本地模型商店与统一网关路由 | PARTIAL（进行中） | backend |

<!-- CONTROL-FLOW-PROGRESS:END -->











## 1. 主图（控制流 + 回流）

```mermaid
flowchart TB
  U[用户] --> SHELL
  subgraph SHELL["⓪ 壳层入口"]
    DESK["Desktop 壳 Tauri · 进行中加固"]
    WEB["Web Vite · 进行中"]
  end
  SHELL --> UI

  subgraph UI["① 界面层：各自管什么"]
    direction LR
    CV["画布 001<br/>节点/连线/图层<br/>小地图/右键/历史"]
    CH["对话 009<br/>模型聊天<br/>Agent 030<br/>语音 010"]
    ST["设置 022/050<br/>渠道·Key·本地店<br/>代理·账号·积分<br/>功能开关 049"]
    TK["任务台 016<br/>小窗卡片 → 画布内查看所选任务<br/>重试/审批"]
    HOME["桌面首页 023<br/>上新速递 · 创作草稿入口"]
  end

  CV -->|控制| CARDS
  CV -->|画布任务按钮打开小窗| TK
  CV -->|双击图片打开灯箱，退出回原位| CV
  CH -.->|控制| CHPATH
  ST -.->|只配置网关/渠道/Key<br/>不直接控画布| GW
  TK -.->|只观察/操作任务| EXE
  ST -.->|配置代理工具 048| ST
  HOME -->|上新速递入口| ST
  ST -.->|051 公开记录已接，签名升级待验| UPDATE["软件更新"]

  subgraph CARDS["② 画布上的功能卡片"]
    subgraph LOCAL["不经网关 · 本地算完回画布"]
      L1["图片对比 036 · 完整<br/>A/B 连接两张画布图 · 原位拉帘"]
      L2["喜欢/标签/搜索 039 · 进行中"]
      L3["进阶画布操作 043 · 进行中"]
      L4["画布历史/图层定位 · 随 001 完整"]
    end
    subgraph NEED["要经执行 + 网关"]
      N1["Comfy出图 004 · 完整"]
      N2["Comfy工作流库 005 · 完整"]
      N3["扩图 040 · 完整"]
      N4["高清 041 · 完整"]
      N5["图层拆分 042 · 完整"]
      N6["蒙版重绘 035 · 进行中"]
      N7["比例清晰度参数 003 · 进行中"]
      N8["BYOK生图 002 · 进行中"]
      N9["文本节点 008 · 进行中"]
      N10["视频节点 006 · 进行中"]
      N11["音频节点 007 · 进行中"]
      N12["分镜/光学/拉片 044 · 进行中"]
      N13["反推编排 045 · 进行中"]
      N14["KVIS 视觉插件 / vision.caption 046 · 原型"]
    end
  end

  L1 -->|回画布| CV
  L2 -.->|回画布| CV
  L3 -.->|回画布| CV
  L4 -->|回画布| CV

  N1 --> EXE
  N2 --> EXE
  N3 --> EXE
  N4 --> EXE
  N5 --> EXE
  N6 -.-> EXE
  N7 -.-> EXE
  N8 -.-> EXE
  N9 -.-> EXE
  N10 -.-> EXE
  N11 -.-> EXE
  N12 -.-> EXE
  N13 -.-> EXE
  N13 -.->|确认发送原图| N14
  N14 -.->|成功结果可回填| CV

  subgraph CHPATH["②b 对话侧能力"]
    C1["对话聊天 009 · 进行中"]
    C2["Agent编排 030 · 进行中"]
    C3["本地 Skills 011 · 完整"]
    C4["MCP 012 · 进行中"]
    C5["连接器 013 · 进行中"]
    C6["提示词库 029 · 进行中"]
    C7["KVIS 方向比选 / 完整审核 / 选定后精绘 · 进行中"]
    C8["KVIS 产品档案版本 / 当前画布用途 / 隔离试稿 · 进行中"]
    C9["KVIS 验收候选 / 本机留白测量 / 受控晋升与回退 · 进行中"]
    C10["KVIS 视觉分工 / 构图预览 / 角色校验 · 进行中"]
    C11["KVIS 标准图分析 / 人工核对并保存 · 进行中"]
    C12["KVIS 本地构图示意 / 画布参考卡 · 进行中"]
    C13["KVIS 产品档案 / 蒙版保真 / 独立审核 · 进行中"]
    C14["KVIS 15项动态视觉技能 / 多尺寸与多模型适配 · 进行中"]
    C1 --> C2
    C2 -->|本地指令到草稿| C3
    C2 -.-> C4
    C2 -.-> C5
    C1 -.-> C6
    C2 -.-> C7
    C8 --> C2
    C9 --> C2
    C2 --> C10
    C11 --> C8
    C10 --> C12
    C2 -->|批准构图准备阶段| C12
    C8 --> C13
    C10 --> C14
  end
  C1 -.-> EXE
  C2 -.-> EXE
  C12 -->|归档本地参考图| CV
  C13 -.->|核验已有编辑结果并审批审核| EXE

  subgraph EXE["③ 执行层"]
    E1["TaskHost 派活/排队/成败"]
    E2["九态 031"]
    E3["素材回写 → 素材库 014 · 完整"]
    E4["项目包落盘 015 · 完整"]
    E1 --- E2
    E1 --> E3
    E3 --> E4
    C8 -.-> E4
  end

  EXE --> GW

  subgraph GW["④ 网关层 · 由什么组成"]
    G0["Generation Gateway/Worker 024 · 进行中"]
    G1["统一路由 038 / 052 · 进行中"]
    G2["四渠道选择器 · 进行中"]
    G3["多供应商 032 + Key池 credentialRef · 进行中"]
    G4["本地商店 + 硬件 fitTier · 进行中"]
    G5["去演示门禁 025 · 进行中"]
    G0 --- G1
    G1 --- G2
    G1 --- G3
    G1 --- G4
    G1 --- G5
  end

  GW --> CHN
  subgraph CHN["⑤ 渠道层"]
    H1[官方 API]
    H2[中转]
    H3[Ollama]
    H4[Comfy 本地]
  end

  CHN -->|完整生成链 → 画布节点| CV
  CHN -.->|聊天/Agent → 对话面板| CH
  E3 -->|素材进库后挂画布| CV
  E3 -.->|候选和重绘原件| C7
  C7 -.->|逐候选结论和结果审批| TK
  E2 -.->|进度 → 任务台| TK

  subgraph EXT["外部参考 · 仅借鉴不嵌入"]
    X1["FastVideo → 视频方向"]
    X2["Codex++ → 网关思路 · 禁 AGPL"]
  end
  X1 -.-> N10
  X2 -.-> G1
```

## 2. 平台 / 账号 / 未完成旁路（易遗漏）

这些**不挂在画布卡片主链**上，但 registry 有，Agent 不得当不存在：

| 归类         | FEAT                                 | 状态      | 挂在哪理解                                  |
| ------------ | ------------------------------------ | --------- | ------------------------------------------- |
| 账号积分     | FEAT-017 账号登录、FEAT-018 积分订阅 | 进行中    | 设置侧；不经画布生成链                      |
| 云与记忆     | FEAT-019 云同步、FEAT-020 长期记忆   | 进行中    | 平台旁路；结果可回项目/对话，非网关出图主链 |
| 代理         | FEAT-021 应用内代理                  | 进行中    | 设置 → 影响渠道可达性                       |
| 导航         | FEAT-023 导航侧栏与多创作页          | 进行中    | 界面壳，配合设置/画布切换                   |
| Web 伴随     | FEAT-037 Web 本机伴随服务            | 进行中    | Web 壳旁路，协助本机能力                    |
| 启动分发     | FEAT-026 Windows 启动器与分享包      | 进行中    | 安装/分发，不进创作主链                     |
| Mobile       | FEAT-028 Mobile 适配                 | 进行中/弱 | 另一端界面，主链仍 Desktop→Web              |
| 视觉反推     | FEAT-046 vision.caption              | 原型      | 未当真；勿当完整能力                        |
| Agent 调度门 | FEAT-047 调度注册表与预算门          | 原型      | 未当真                                      |
| 软件更新页 | FEAT-051 | 进行中 | 可查公开记录，签名安装与回退待验 |
| Astra        | FEAT-027                             | 仅计划    | 无线 = 未做                                 |

## 3. 界面控制速查

| 界面   | 控制什么                                                           | 不控制什么         |
| ------ | ------------------------------------------------------------------ | ------------------ |
| 画布   | 功能卡片（对比/Comfy/高清/拆层/扩图/蒙版/节点…）                   | 渠道 Key、账号积分 |
| 对话   | 聊天、Agent、可挂 Skills/MCP/提示词                                | 直接改网关池配置   |
| 扩展   | 技能、已安装插件与插件工具服务目录。连接设置打开设置中的 MCP 详情 | 插件安装、MCP 配置、供应商连接 |
| 设置   | 网关路由、四渠道、Key(credentialRef)、本地店、代理、账号积分、开关 | 不直接改画布节点图 |
| 任务台 | TaskHost/九态进度、重试审批                                        | 不替代画布编辑     |

Desktop 设置的「模型接入」打开连接与供应商，主 Agent 身份单独管理。「扩展与工具」下的插件与 MCP 各自直达管理详情。

Desktop 工作台按 `H4PEvk` 原位呈现。收起侧栏保留创作、项目库和扩展，资产从画布底栏进入。任务图标与保存状态共用 `z9RB4A`，图片操作栏优先排在卡片上方，右栏输入按 `cmpf_3y` 布局。

## 4. 网关组成（固定五块）

1. **统一路由**（038/052，含 024 Worker 方向）
2. **四渠道选择**（官方 / 中转 / Ollama / Comfy）
3. **供应商 + Key 池**（032；只存 `credentialRef`）
4. **本地商店 + fitTier**
5. **去演示门禁**（025）

## 5. 给其他 Agent 的引用话术

> 先读 `docs/architecture/KK-CONTROL-FLOW-MAP.md`（图名：**KK Design 界面控制与能力下钻图** / `KK-CONTROL-FLOW-MAP`）。  
> 先看文首「当前进度快照」，再看主图控制流。  
> 按「界面→画布卡片或对话→（可选）执行→网关→渠道→回界面」理解；对比等本地能力不经网关。  
> 改 FEAT 状态后必须 `npm run features:write`，并同步主图实线/虚线标签。

## 6. 覆盖与门禁

- 每个 `FEAT-xxx` 必须出现在本文件（主图、旁路或自动快照表）；`features:check` 校验。
- 进度块与 registry 不一致 → `npm run features:write`。
- 规则入口：`AGENTS.md` `R-ENTRY-01` / `R-ENTRY-03` / `R-DOC-02`；`docs/README.md` 阅读顺序第 4 步。
