parent: TASK-KKD-PEN-HOME-CANVAS-20261129

# 主应用共享字体对接

按既有首页顺序，先完成灵感卡局部实际验收与 Pen00 标注，再应用字体。当前 Pen 主稿的 `kk-font=Noto Sans SC` 已通过会话 MCP 实读；不是旧 Figma 字族。采用 Noto Sans SC 2.004-H2 完整可变 WOFF2，100–900 字重，保留原 SourceHan face 和全部资源作为回退。只调整共享 family 优先级，保留字号、行高、字重角色及交互。

正式白名单共11路径：`src/styles/fonts.css`、`src/styles/tokens.css`、`public/fonts/noto-sans-sc/NotoSansSC-VF.woff2`、同目录 `README.md`、`public/licenses/noto-sans-sc/OFL.txt`、`public/licenses/THIRD-PARTY-NOTICES.txt`、`public/licenses/release-notices.json`、`design/figma-component-map.json`、`DESIGN.md`、`tests/unit/designMarkdown.test.ts`、`tests/browser/figma-current-sync.spec.ts`。映射复用 `home-visual-assets`，其余48对象与37历史绑定、5个SYNCED保持；不将资产整项提升为运行完成。

固定上游来源、完整转换和许可证证据在 `.tmp/output/2026-11-30-pen-font-candidate/`。新增 WOFF2 为7,782,072字节；这是新增总资源负载，不是安装包减小。保留原 SourceHan 3资源、fonts.css 原完整前缀与原 notices 前缀。字体 family 一致不证明 Pen 编辑器的字体二进制版本或精确字宽相同。

应用后按项目静态门禁和许可证检查，再冻结实际源及驱动。Native→私有生产构建→Web复用18格真实UI矩阵及完整草稿/41项目保全，另在冷刷新中校验实际字体响应字节、loaded FontFace、中文/Latin与400/500/600/700实际绘制字体。原三spec45项保持，再运行既有字体/四图spec10项，共55项；通过后执行完整verify、独审、Pen00和最终证据索引。

范围为主应用共享字体；director独立stage、Inter快捷键键帽、代码mono及Canvas/SVG/导出内容字体单独保留。输入框760×140/80编辑区/44工具栏的当前Pen来源冲突另项处理，不借本次字体迁移改几何。保留日常安装、用户数据与并行改动；整体UI任务继续进行。

完整工程回归补充白名单：tests/browser/ui-full-pages.spec.ts，仅将Home第一灵感卡strict圆角旧20px期望改为当前Pen16px；不改生产UI、不放宽断言。原161运行源保持精确，新增测试输入在最终完整verify前另冻，历史失败完整保留。
