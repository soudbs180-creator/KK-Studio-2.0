# Verification

- ui:check PASS; tokens:check PASS; typecheck PASS; build PASS.
- lint BLOCKED by inherited missing output evidence for UI runtime, storage security and desktop native tasks.
- settings + Figma 04/05: 23/23 PASS.
- conversation rewind: 1/1 PASS.
- project lifecycle: 390px trash-menu hit test FAIL.
- canvas composer: 390px and 320px blocked before editor due recovery notice/pointer interception.
- Task Workbench: multiple Provider setup failures because tests expect visible official API fields; Plan tab expectation is absent.
- Pixel baselines: BLOCKED; baselines directory empty and 04 inventory 168/168 lacks paired JSON/PNG.
- Six-state, Native, full-window and physical-device: NOT VERIFIED.

## 2026-11-27 现场验收补证

源码 `9976efc480a336e9d9b44021adbe205155f43c97`。Edge 运行 `323c4214-bbc7-4697-bcee-55ad5bc3bc4a`、`c0dab42e-134f-492e-b939-14f6a27b7822` 和 `0eb7b302-9393-43a6-bd55-d912fb3e7827` 提供实际范围内的报告。后者相邻图片裁切模式用例另有失败，不计入本轮。旧 Figma 04/05 像素库存、完整 Native 窗口及物理设备保留原边界。

[本轮场景与附件](acceptance/round-1.json)。
