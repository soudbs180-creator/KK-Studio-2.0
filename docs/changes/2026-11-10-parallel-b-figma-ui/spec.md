# Evidence matrix scope

| Area | Status | Evidence / blocker |
|---|---|---|
| 04 desktop mapping | PARTIAL | Current file `ZiadpErDoFweCjG3uHjkM3`; settings nodes read; `ui-dialog` map still points unavailable `399:27506`, actual shell candidate `127:2` needs dedicated confirmation. |
| 05 mobile mapping | PARTIAL | `106:5650` light and `770:97841` dark read; mobile parity, full states and physical-device evidence incomplete. |
| Six states | NOT VERIFIED | Static definitions read; focus variants `940:22614/22640` lack visible 2px outline; no root disabled reactions; runtime states are not equivalent to static variants. |
| Pixel baselines | BLOCKED | `design/preview/baselines/` empty; 04 visible scenarios 168/168 lack paired JSON/PNG baselines. |
| Browser runtime | PASS (bounded) | 23/23 focused 04/05/mobile tests pass on exact R2 SHA. |
| Native/full-window/real device | NOT VERIFIED | Requires separate Desktop/Native/physical-device evidence. |
