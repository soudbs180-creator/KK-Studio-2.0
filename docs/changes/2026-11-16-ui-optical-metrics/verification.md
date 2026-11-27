# 运行验证

任务 `TASK-UI-OPTICAL-METRICS-20261116`，在 M2 基线 `2adacd21` 上收尾。

| 验证     | 范围                                                                   |
| -------- | ---------------------------------------------------------------------- |
| 六门禁   | `typecheck`、`lint`、`test`、`ui:check`、`tokens:check`、`rules:check` |
| 生产 Web | 1440、1024、390 下断言画布图标线宽、尺寸与中心，以及图片按钮字阶       |
| 移动     | 类型检查、移动单测及实施阶段 Expo Web 逐屏和 Android/iOS 导出          |

实施和提交级日志位于 `D:/kk-studio/output/pencil-product-metrics-2026-11-16/`，协调台账的 `SUBMIT` 记录绑定完整 SHA 与报告。Windows 安装端和 Android/iOS 真机逐屏显示仍待验证。

[审查](review.md)

## 2026-11-27 现场验收补证

源码 `9976efc480a336e9d9b44021adbe205155f43c97`。生产 Edge 光学规格 3/3，报告 `c0dab42e-134f-492e-b939-14f6a27b7822` SHA-256 为 `05f770541b8e70dbbd4d2f47454780e5aa2c15854aa3ad4b84f924408f559939`。组合站移动 Web 运行 `bac355be-c2c6-49bd-ab1a-1026ec03372c` 含 49 项，全部通过，SHA-256 为 `56abf18a78c966ac4a3ca12241ed8f2c29a4f481e0e82b023809fc86f2331107`。Pencil 复核记录仅覆盖当前仍可定位的组件；Windows 安装端和物理 Android/iOS 仍待实测。

[本轮场景与附件](acceptance/round-1.json)。
