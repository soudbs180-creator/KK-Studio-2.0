# Scope

- Candidate SHA: `866515b6`.
- Root cause: `.creation-storage-notice` is an absolute overlay with z-index 60 and captures pointer events across its empty area.
- Fix: container `pointer-events: none`; notice buttons `pointer-events: auto`.
- Separate remaining blocker: `.image-composer` controls are still absent at 390/320 after opening; this lane does not change canvas layout or tests.
