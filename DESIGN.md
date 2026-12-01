---
name: KK Studio
version: alpha
description: >-
  A creative workbench with quiet semantic surfaces, readable compact controls, and explicit state. Green marks selection; ordinary Primary actions use contrasting neutral surfaces.
colors:
  primary: "#21a673"
  primary-hover: "#2fbe86"
  primary-soft: "#7fd6b2"
  on-primary: "#0a0a0a"
  background: "#0a0a0a"
  surface: "#141416"
  surface-container: "#1d1d20"
  surface-container-high: "#252529"
  surface-variant: "#333333"
  outline: "#3e3e44"
  outline-control: "#858585"
  outline-variant: "#2a2a2e"
  input: "#101012"
  selected: "#2a2a2a"
  on-surface: "#dbdbdb"
  on-surface-variant: "#a0a0a0"
  text-tertiary: "#9e9e9e"
  text-accent: "#7fd6b2"
  error: "#b4233c"
  on-error: "#ff8585"
  success: "#79cda8"
  warning: "#f2ce83"
  focus: "#b8b8b8"
  button-primary: "#e9e9e9"
  button-primary-hover: "#fafafa"
  on-button-primary: "#161616"
  light-primary: "#21a673"
  light-primary-hover: "#2fbe86"
  light-primary-soft: "#7fd6b2"
  light-on-primary: "#0a0a0a"
  light-background: "#ebecee"
  light-surface: "#f4f5f7"
  light-surface-container: "#ffffff"
  light-surface-container-high: "#ffffff"
  light-surface-variant: "#eaeaea"
  light-outline: "#c2c6ce"
  light-outline-control: "#777777"
  light-outline-variant: "#dcdfe4"
  light-input: "#eef0f3"
  light-selected: "#e0e0e0"
  light-on-surface: "#252525"
  light-on-surface-variant: "#626262"
  light-text-tertiary: "#636363"
  light-text-accent: "#166443"
  light-error: "#aa263b"
  light-on-error: "#aa263b"
  light-success: "#216947"
  light-warning: "#704800"
  light-focus: "#555555"
  light-button-primary: "#252525"
  light-button-primary-hover: "#171717"
  light-on-button-primary: "#f2f2f2"
typography:
  caption:
    fontFamily: '"Noto Sans SC", "Source Han Sans CN VF", "PingFang SC", "Microsoft YaHei", Inter, system-ui, sans-serif'
    fontSize: 12px
    lineHeight: "1.3333333333333333"
    fontWeight: 400
  body:
    fontFamily: '"Noto Sans SC", "Source Han Sans CN VF", "PingFang SC", "Microsoft YaHei", Inter, system-ui, sans-serif'
    fontSize: 16px
    lineHeight: "1.5"
    fontWeight: 400
  body-strong:
    fontFamily: '"Noto Sans SC", "Source Han Sans CN VF", "PingFang SC", "Microsoft YaHei", Inter, system-ui, sans-serif'
    fontSize: 16px
    lineHeight: "1.5"
    fontWeight: 500
  subtitle:
    fontFamily: '"Noto Sans SC", "Source Han Sans CN VF", "PingFang SC", "Microsoft YaHei", Inter, system-ui, sans-serif'
    fontSize: 16px
    lineHeight: "1.5"
    fontWeight: 500
  title:
    fontFamily: '"Noto Sans SC", "Source Han Sans CN VF", "PingFang SC", "Microsoft YaHei", Inter, system-ui, sans-serif'
    fontSize: 20px
    lineHeight: "1.4"
    fontWeight: 700
  display:
    fontFamily: '"Noto Sans SC", "Source Han Sans CN VF", "PingFang SC", "Microsoft YaHei", Inter, system-ui, sans-serif'
    fontSize: 28px
    lineHeight: "1.2857142857142858"
    fontWeight: 700
rounded:
  none: 0px
  xs: 4px
  sm: 6px
  control: 8px
  menu: 12px
  lg: 16px
  panel: 20px
  card: 20px
  full: 1000px
  combo: 10px
  segment: 6px
spacing:
  space-hair: 4px
  space-1: 4px
  space-2: 8px
  space-3: 12px
  space-4: 16px
  space-5: 24px
  space-6: 40px
  layout-gutter-sm: 20px
  layout-gutter-md: 32px
  layout-gutter-lg: 48px
  layout-gutter-xl: 64px
  container-pad: 40px
  control-px-sm: 12px
  control-px-md: 12px
  control-px-lg: 16px
  control-px-xl: 20px
  control-gap-sm: 4px
  control-gap-md: 8px
  control-gap-lg: 8px
  control-gap-xl: 8px
components:
  button-primary:
    backgroundColor: "{colors.button-primary}"
    textColor: "{colors.on-button-primary}"
    rounded: "{rounded.full}"
    height: 40px
    typography: "{typography.body-strong}"
  button-primary-hover:
    backgroundColor: "{colors.button-primary-hover}"
    textColor: "{colors.on-button-primary}"
    rounded: "{rounded.full}"
    height: 40px
    typography: "{typography.body-strong}"
  button-secondary:
    backgroundColor: "{colors.surface-container-high}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.full}"
    height: 32px
    typography: "{typography.body-strong}"
  input:
    backgroundColor: "{colors.input}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.control}"
    height: 32px
    typography: "{typography.body}"
  icon-button:
    textColor: "{colors.on-surface-variant}"
    rounded: "{rounded.control}"
    height: 32px
    padding: 4px
  light-button-primary:
    backgroundColor: "{colors.light-button-primary}"
    textColor: "{colors.light-on-button-primary}"
    rounded: "{rounded.full}"
    height: 40px
    typography: "{typography.body-strong}"
  light-button-primary-hover:
    backgroundColor: "{colors.light-button-primary-hover}"
    textColor: "{colors.light-on-button-primary}"
    rounded: "{rounded.full}"
    height: 40px
    typography: "{typography.body-strong}"
  light-button-secondary:
    backgroundColor: "{colors.light-surface-container-high}"
    textColor: "{colors.light-on-surface}"
    rounded: "{rounded.full}"
    height: 32px
    typography: "{typography.body-strong}"
  light-input:
    backgroundColor: "{colors.light-input}"
    textColor: "{colors.light-on-surface}"
    rounded: "{rounded.control}"
    height: 32px
    typography: "{typography.body}"
  light-icon-button:
    textColor: "{colors.light-on-surface-variant}"
    rounded: "{rounded.control}"
    height: 32px
    padding: 4px
x-kk-studio:
  source: src/styles/tokens.css
  sha256: 37114484c655518ebe5d1677ab7ef466570e184555757e11d83c4c7349ba0faf
  hashEncoding: utf8-lf
  scopes:
    - selector: :root
      atRules: []
      declarations:
        - property: --kk-dark-1
          value: "#161616"
          important: false
        - property: --kk-dark-2
          value: "#1a1a1a"
          important: false
        - property: --kk-dark-4
          value: "#202020"
          important: false
        - property: --kk-dark-6
          value: "#292929"
          important: false
        - property: --kk-dark-7
          value: "#333333"
          important: false
        - property: --kk-dark-8
          value: "#3c3c3c"
          important: false
        - property: --kk-gold
          value: "#d98a00"
          important: false
        - property: --kk-font-sans
          value: |-
            "Noto Sans SC", "Source Han Sans CN VF", "PingFang SC", "Microsoft YaHei",
                Inter, system-ui, sans-serif
          important: false
        - property: --kk-font-mono
          value: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
          important: false
        - property: --kk-weight-regular
          value: "400"
          important: false
        - property: --kk-weight-medium
          value: "500"
          important: false
        - property: --kk-weight-semibold
          value: "600"
          important: false
        - property: --kk-weight-bold
          value: "700"
          important: false
        - property: --kk-tracking-tighter
          value: -0.4px
          important: false
        - property: --kk-tracking-tight
          value: -0.2px
          important: false
        - property: --kk-tracking-normal
          value: 0px
          important: false
        - property: --kk-tracking-wide
          value: 0.4px
          important: false
        - property: --kk-space-hair
          value: 4px
          important: false
        - property: --kk-space-1
          value: 4px
          important: false
        - property: --kk-space-2
          value: 8px
          important: false
        - property: --kk-space-3
          value: 12px
          important: false
        - property: --kk-space-4
          value: 16px
          important: false
        - property: --kk-space-5
          value: 24px
          important: false
        - property: --kk-space-6
          value: 40px
          important: false
        - property: --kk-dimension-37
          value: 37px
          important: false
        - property: --kk-dimension-19
          value: 19px
          important: false
        - property: --kk-dimension-13
          value: 13px
          important: false
        - property: --kk-dimension-56
          value: 56px
          important: false
        - property: --kk-dimension-52
          value: 52px
          important: false
        - property: --kk-dimension-134
          value: 134px
          important: false
        - property: --kk-dimension-152
          value: 152px
          important: false
        - property: --kk-dimension-158
          value: 158px
          important: false
        - property: --kk-dimension-180
          value: 180px
          important: false
        - property: --kk-dimension-288
          value: 288px
          important: false
        - property: --kk-dimension-320
          value: 320px
          important: false
        - property: --kk-dimension-488
          value: 488px
          important: false
        - property: --kk-dimension-64
          value: 4rem
          important: false
        - property: --kk-dimension-432
          value: 27rem
          important: false
        - property: --kk-dimension-816
          value: 51rem
          important: false
        - property: --kk-dimension-700
          value: 700px
          important: false
        - property: --kk-dimension-42
          value: 42px
          important: false
        - property: --kk-dimension-48
          value: 48px
          important: false
        - property: --kk-dimension-68
          value: 68px
          important: false
        - property: --kk-dimension-72
          value: 72px
          important: false
        - property: --kk-dimension-96
          value: 96px
          important: false
        - property: --kk-dimension-132
          value: 132px
          important: false
        - property: --kk-dimension-240
          value: 15rem
          important: false
        - property: --kk-dimension-360
          value: 360px
          important: false
        - property: --kk-dimension-736
          value: 736px
          important: false
        - property: --kk-radius-0
          value: "0"
          important: false
        - property: --kk-radius-xs
          value: 4px
          important: false
        - property: --kk-radius-sm
          value: 6px
          important: false
        - property: --kk-radius-segment
          value: 6px
          important: false
        - property: --kk-radius-control
          value: 8px
          important: false
        - property: --kk-radius-menu
          value: 12px
          important: false
        - property: --kk-radius-lg
          value: 16px
          important: false
        - property: --kk-radius-panel
          value: 20px
          important: false
        - property: --kk-radius-card
          value: 20px
          important: false
        - property: --kk-radius-full
          value: 1000px
          important: false
        - property: --kk-font-micro
          value: 11px
          important: false
        - property: --kk-font-caption
          value: 12px
          important: false
        - property: --kk-font-subbody
          value: 13px
          important: false
        - property: --kk-font-body
          value: 16px
          important: false
        - property: --kk-font-field-label
          value: 14px
          important: false
        - property: --kk-font-body-strong
          value: 16px
          important: false
        - property: --kk-font-subtitle
          value: 16px
          important: false
        - property: --kk-font-subtitle-lg
          value: 18px
          important: false
        - property: --kk-font-title
          value: 20px
          important: false
        - property: --kk-font-page-title
          value: 24px
          important: false
        - property: --kk-font-display
          value: 28px
          important: false
        - property: --kk-font-doc-display
          value: 40px
          important: false
        - property: --kk-line-caption
          value: 16px
          important: false
        - property: --kk-line-help
          value: 18px
          important: false
        - property: --kk-line-body
          value: 24px
          important: false
        - property: --kk-line-field-label
          value: 20px
          important: false
        - property: --kk-line-body-strong
          value: 24px
          important: false
        - property: --kk-line-subtitle
          value: 24px
          important: false
        - property: --kk-line-title
          value: 28px
          important: false
        - property: --kk-line-page-title
          value: 36px
          important: false
        - property: --kk-line-display
          value: 36px
          important: false
        - property: --kk-line-doc-display
          value: 48px
          important: false
        - property: --kk-font-weight-caption
          value: "400"
          important: false
        - property: --kk-font-weight-body
          value: "400"
          important: false
        - property: --kk-font-weight-body-strong
          value: "500"
          important: false
        - property: --kk-font-weight-subtitle
          value: "500"
          important: false
        - property: --kk-font-weight-title
          value: "700"
          important: false
        - property: --kk-font-weight-display
          value: "700"
          important: false
        - property: --kk-font-toolbar
          value: var(--kk-font-caption)
          important: false
        - property: --kk-line-toolbar
          value: var(--kk-line-caption)
          important: false
        - property: --kk-font-weight-toolbar
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-bg-app
          value: "#0a0a0a"
          important: false
        - property: --kk-bg-card
          value: "#1d1d20"
          important: false
        - property: --kk-bg-elevated
          value: "#252529"
          important: false
        - property: --kk-bg-soft
          value: "#333333"
          important: false
        - property: --kk-bg-surface
          value: "#141416"
          important: false
        - property: --kk-bg
          value: var(--kk-bg-app)
          important: false
        - property: --kk-surface
          value: var(--kk-bg-surface)
          important: false
        - property: --kk-raised
          value: var(--kk-bg-elevated)
          important: false
        - property: --kk-stage-matte
          value: var(--kk-dark-1)
          important: false
        - property: --kk-border-default
          value: "#3e3e44"
          important: false
        - property: --kk-border-control
          value: "#858585"
          important: false
        - property: --kk-border-subtle
          value: "#2a2a2e"
          important: false
        - property: --kk-bg-input
          value: "#101012"
          important: false
        - property: --kk-neutral-selected
          value: "#2a2a2a"
          important: false
        - property: --kk-control-idle-bg
          value: transparent
          important: false
        - property: --kk-control-hover-bg
          value: |-
            color-mix(
                in srgb,
                var(--kk-text-primary) 4%,
                transparent
              )
          important: false
        - property: --kk-control-selected-bg
          value: var(--kk-neutral-selected)
          important: false
        - property: --kk-control-idle-fg
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-control-selected-fg
          value: var(--kk-text-primary)
          important: false
        - property: --kk-text-primary
          value: "#dbdbdb"
          important: false
        - property: --kk-text-secondary
          value: "#a0a0a0"
          important: false
        - property: --kk-text-tertiary
          value: "#9e9e9e"
          important: false
        - property: --kk-text-disabled
          value: "#737373"
          important: false
        - property: --kk-control-bg
          value: "#1b1b1b"
          important: false
        - property: --kk-ink-near-black
          value: "#0a0a0a"
          important: false
        - property: --kk-text-accent
          value: "#7fd6b2"
          important: false
        - property: --kk-text-danger
          value: "#ff8585"
          important: false
        - property: --kk-danger
          value: "#b4233c"
          important: false
        - property: --kk-success
          value: "#79cda8"
          important: false
        - property: --kk-warning
          value: "#f2ce83"
          important: false
        - property: --kk-warning-bg
          value: "#2b2418"
          important: false
        - property: --kk-focus-ring
          value: "#b8b8b8"
          important: false
        - property: --kk-focus-ring-subtle
          value: rgba(255, 255, 255, 0.58)
          important: false
        - property: --kk-shadow-color
          value: rgba(0, 0, 0, 0.5)
          important: false
        - property: --kk-shadow-color-strong
          value: rgba(0, 0, 0, 0.7)
          important: false
        - property: --kk-overlay
          value: rgba(10, 10, 10, 0.72)
          important: false
        - property: --kk-like-start
          value: "#ef6d6d"
          important: false
        - property: --kk-like-end
          value: "#d94063"
          important: false
        - property: --kk-star-start
          value: "#e6b96a"
          important: false
        - property: --kk-star-end
          value: "#ee8b3a"
          important: false
        - property: --kk-tag-character-bg
          value: "#1458a5"
          important: false
        - property: --kk-tag-character-text
          value: "#f2f2f2"
          important: false
        - property: --kk-tag-scene-bg
          value: "#6534b0"
          important: false
        - property: --kk-tag-scene-text
          value: "#f2f2f2"
          important: false
        - property: --kk-tag-costume-bg
          value: "#a12659"
          important: false
        - property: --kk-tag-costume-text
          value: "#f2f2f2"
          important: false
        - property: --kk-tag-prop-bg
          value: "#94420c"
          important: false
        - property: --kk-tag-prop-text
          value: "#f2f2f2"
          important: false
        - property: --kk-tag-custom-bg
          value: "#252525"
          important: false
        - property: --kk-tag-custom-text
          value: "#dbdbdb"
          important: false
        - property: --kk-border-none
          value: "0"
          important: false
        - property: --kk-border-width
          value: 1px
          important: false
        - property: --kk-border-width-focus
          value: 2px
          important: false
        - property: --kk-focus-width-subtle
          value: 1px
          important: false
        - property: --kk-focus-offset-subtle
          value: 1px
          important: false
        - property: --kk-z-base
          value: "0"
          important: false
        - property: --kk-z-sticky
          value: "10"
          important: false
        - property: --kk-z-sticky-header
          value: "20"
          important: false
        - property: --kk-z-dropdown
          value: "100"
          important: false
        - property: --kk-z-canvas-editor
          value: calc(var(--kk-z-dropdown) + 1)
          important: false
        - property: --kk-z-canvas-menu
          value: calc(var(--kk-z-canvas-editor) + 1)
          important: false
        - property: --kk-z-floating-panel
          value: calc(var(--kk-z-canvas-menu) + 1)
          important: false
        - property: --kk-z-floating-panel-active
          value: calc(var(--kk-z-floating-panel) + 1)
          important: false
        - property: --kk-z-overlay
          value: "200"
          important: false
        - property: --kk-z-modal
          value: "300"
          important: false
        - property: --kk-z-popover
          value: "400"
          important: false
        - property: --kk-z-toast
          value: "500"
          important: false
        - property: --kk-elevation-0
          value: none
          important: false
        - property: --kk-elevation-1
          value: 0 1px 2px var(--kk-shadow-color)
          important: false
        - property: --kk-elevation-2
          value: 0 4px 12px var(--kk-shadow-color)
          important: false
        - property: --kk-elevation-3
          value: 0 12px 32px var(--kk-shadow-color-strong)
          important: false
        - property: --kk-layout-gutter-sm
          value: 20px
          important: false
        - property: --kk-layout-gutter-md
          value: 32px
          important: false
        - property: --kk-layout-gutter-lg
          value: 48px
          important: false
        - property: --kk-layout-gutter-xl
          value: 64px
          important: false
        - property: --kk-container-max-width
          value: 1440px
          important: false
        - property: --kk-home-content-inset
          value: 56px
          important: false
        - property: --kk-home-prompt-width
          value: 760px
          important: false
        - property: --kk-home-prompt-height
          value: 140px
          important: false
        - property: --kk-container-pad
          value: 40px
          important: false
        - property: --kk-sidebar-width
          value: 220px
          important: false
        - property: --kk-sidebar-compact-width
          value: 72px
          important: false
        - property: --kk-sidebar-desktop-width
          value: 292px
          important: false
        - property: --kk-sidebar-desktop-pad-top
          value: 28px
          important: false
        - property: --kk-sidebar-desktop-pad-x
          value: 14px
          important: false
        - property: --kk-sidebar-desktop-stack-h
          value: 148px
          important: false
        - property: --kk-panel-width
          value: 264px
          important: false
        - property: --kk-toolbar-height
          value: 52px
          important: false
        - property: --kk-topbar-height
          value: 52px
          important: false
        - property: --kk-canvas-toolbar-h
          value: 44px
          important: false
        - property: --kk-canvas-toolbar-zoom-w
          value: 100px
          important: false
        - property: --kk-canvas-toolbar-tools-width
          value: 254px
          important: false
        - property: --kk-canvas-toolbar-button-h
          value: 44px
          important: false
        - property: --kk-canvas-browser-switch-w
          value: 144px
          important: false
        - property: --kk-control-surface-idle
          value: "#1b1b1b"
          important: false
        - property: --kk-control-surface-hover
          value: "#202020"
          important: false
        - property: --kk-control-surface-selected
          value: "#252525"
          important: false
        - property: --kk-choice-selected-bg
          value: "#333333"
          important: false
        - property: --kk-generation-count-trigger-w
          value: 21px
          important: false
        - property: --kk-generation-count-trigger-h
          value: 32px
          important: false
        - property: --kk-generation-count-trigger-touch-w
          value: 52px
          important: false
        - property: --kk-generation-count-trigger-touch-h
          value: 44px
          important: false
        - property: --kk-material-panel-width
          value: 748px
          important: false
        - property: --kk-material-panel-compact-width
          value: 308px
          important: false
        - property: --kk-material-panel-h
          value: 600px
          important: false
        - property: --kk-image-operation-width
          value: 600px
          important: false
        - property: --kk-image-operation-preview-height
          value: 270px
          important: false
        - property: --kk-connection-form-width
          value: 520px
          important: false
        - property: --kk-model-picker-height
          value: 304px
          important: false
        - property: --kk-model-picker-row-height
          value: 68px
          important: false
        - property: --kk-material-range-row-compact-width
          value: 280px
          important: false
        - property: --kk-material-range-row-expanded-width
          value: 720px
          important: false
        - property: --kk-material-range-row-h
          value: 40px
          important: false
        - property: --kk-card-header-h
          value: 36px
          important: false
        - property: --kk-card-header-action-h
          value: 32px
          important: false
        - property: --kk-role-page-title-size
          value: var(--kk-font-page-title)
          important: false
        - property: --kk-role-page-title-line
          value: var(--kk-line-page-title)
          important: false
        - property: --kk-role-title-size
          value: var(--kk-font-title)
          important: false
        - property: --kk-role-title-line
          value: var(--kk-line-title)
          important: false
        - property: --kk-role-heading-weight
          value: var(--kk-font-weight-title)
          important: false
        - property: --kk-role-action-compact-line
          value: var(--kk-line-caption)
          important: false
        - property: --kk-role-action-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-control-h-sm
          value: 24px
          important: false
        - property: --kk-control-h-md
          value: 32px
          important: false
        - property: --kk-control-h-lg
          value: 40px
          important: false
        - property: --kk-control-h-xl
          value: 44px
          important: false
        - property: --kk-control-count-trigger-w
          value: 48px
          important: false
        - property: --kk-control-px-sm
          value: 12px
          important: false
        - property: --kk-control-px-md
          value: 12px
          important: false
        - property: --kk-control-px-lg
          value: 16px
          important: false
        - property: --kk-control-px-xl
          value: 20px
          important: false
        - property: --kk-control-gap-sm
          value: 4px
          important: false
        - property: --kk-control-gap-md
          value: 8px
          important: false
        - property: --kk-control-gap-lg
          value: 8px
          important: false
        - property: --kk-control-gap-xl
          value: 8px
          important: false
        - property: --kk-control-inset
          value: 2px
          important: false
        - property: --kk-control-stepper-width
          value: 160px
          important: false
        - property: --kk-control-stepper-line
          value: "1.4285714285714286"
          important: false
        - property: --kk-control-tab-px
          value: 14px
          important: false
        - property: --kk-control-tab-gap
          value: 6px
          important: false
        - property: --kk-control-tab-line
          value: 17px
          important: false
        - property: --kk-control-tab-selected-weight
          value: var(--kk-weight-semibold)
          important: false
        - property: --kk-control-filter-h
          value: 28px
          important: false
        - property: --kk-navigation-compact-height
          value: 64px
          important: false
        - property: --kk-navigation-compact-item-height
          value: 52px
          important: false
        - property: --kk-navigation-compact-reserve
          value: 76px
          important: false
        - property: --kk-navigation-compact-label-size
          value: 11px
          important: false
        - property: --kk-navigation-compact-border-width
          value: 0.5px
          important: false
        - property: --kk-home-compact-cover-height
          value: 176px
          important: false
        - property: --kk-home-compact-copy-height
          value: 136px
          important: false
        - property: --kk-recent-card-height
          value: 82px
          important: false
        - property: --kk-recent-card-inset
          value: 10px
          important: false
        - property: --kk-recent-card-end-inset
          value: 14px
          important: false
        - property: --kk-recent-thumb-width
          value: 84px
          important: false
        - property: --kk-recent-thumb-height
          value: 60px
          important: false
        - property: --kk-recent-copy-gap
          value: 5px
          important: false
        - property: --kk-recent-title-font
          value: 13px
          important: false
        - property: --kk-recent-title-line
          value: 19px
          important: false
        - property: --kk-recent-meta-font
          value: 11px
          important: false
        - property: --kk-recent-meta-gap
          value: 6px
          important: false
        - property: --kk-recent-action-height
          value: 30px
          important: false
        - property: --kk-recent-action-surface
          value: "#1b1b1b"
          important: false
        - property: --kk-recent-live-foreground
          value: "#7fd6b2"
          important: false
        - property: --kk-model-phone-max-width
          value: 140px
          important: false
        - property: --kk-search-page-width
          value: 900px
          important: false
        - property: --kk-search-page-height
          value: 696px
          important: false
        - property: --kk-search-tab-gap
          value: 6px
          important: false
        - property: --kk-settings-detail-width
          value: 680px
          important: false
        - property: --kk-extensions-page-width
          value: 1200px
          important: false
        - property: --kk-settings-general-shell-height
          value: 674px
          important: false
        - property: --kk-settings-general-shell-width
          value: 816px
          important: false
        - property: --kk-settings-desktop-shell-height
          value: 752px
          important: false
        - property: --kk-settings-desktop-provider-height
          value: 784px
          important: false
        - property: --kk-settings-desktop-top
          value: 48px
          important: false
        - property: --kk-settings-desktop-left
          value: 20px
          important: false
        - property: --kk-settings-desktop-provider-top
          value: 78px
          important: false
        - property: --kk-settings-desktop-provider-nav
          value: 224px
          important: false
        - property: --kk-extensions-settings-gap
          value: 32px
          important: false
        - property: --kk-extensions-layout-gap
          value: 20px
          important: false
        - property: --kk-extensions-library-tab-width
          value: 116px
          important: false
        - property: --kk-extensions-plugin-card-min-height
          value: 151px
          important: false
        - property: --kk-asset-manager-width
          value: 900px
          important: false
        - property: --kk-asset-manager-height
          value: 696px
          important: false
        - property: --kk-asset-card-cover-w
          value: 140px
          important: false
        - property: --kk-asset-card-cover-h
          value: 128px
          important: false
        - property: --kk-asset-card-cover-ratio
          value: 140 / 128
          important: false
        - property: --kk-asset-row-height
          value: 72px
          important: false
        - property: --kk-asset-row-thumb
          value: 40px
          important: false
        - property: --kk-asset-workspace-row-height
          value: 64px
          important: false
        - property: --kk-asset-workspace-cover-height
          value: 144px
          important: false
        - property: --kk-asset-workspace-preview-height
          value: 156px
          important: false
        - property: --kk-asset-workspace-detail-width
          value: var(--kk-dimension-288)
          important: false
        - property: --kk-asset-delete-confirm-width
          value: 440px
          important: false
        - property: --kk-asset-delete-confirm-inset
          value: var(--kk-space-5)
          important: false
        - property: --kk-asset-delete-confirm-gap
          value: var(--kk-layout-gutter-sm)
          important: false
        - property: --kk-asset-delete-confirm-title-size
          value: var(--kk-font-body)
          important: false
        - property: --kk-asset-delete-confirm-title-line
          value: 23px
          important: false
        - property: --kk-asset-delete-confirm-title-weight
          value: var(--kk-font-weight-title)
          important: false
        - property: --kk-asset-delete-confirm-copy-size
          value: var(--kk-font-field-label)
          important: false
        - property: --kk-asset-delete-confirm-copy-line
          value: |-
            calc(
                var(--kk-asset-delete-confirm-copy-size) * 1.5
              )
          important: false
        - property: --kk-asset-delete-confirm-copy-height
          value: var(--kk-dimension-42)
          important: false
        - property: --kk-asset-delete-confirm-action-height
          value: var(--kk-control-h-lg)
          important: false
        - property: --kk-asset-delete-confirm-summary-max
          value: 160px
          important: false
        - property: --kk-canvas-zoom-slot-width
          value: 48px
          important: false
        - property: --kk-canvas-view-slot-width
          value: 116px
          important: false
        - property: --kk-canvas-minimap-slot-width
          value: 76px
          important: false
        - property: --kk-canvas-add-menu-width
          value: var(--kk-dimension-360)
          important: false
        - property: --kk-canvas-add-menu-row-height
          value: var(--kk-dimension-72)
          important: false
        - property: --kk-canvas-add-menu-icon-size
          value: var(--kk-dimension-48)
          important: false
        - property: --kk-canvas-add-menu-header-height
          value: var(--kk-dimension-48)
          important: false
        - property: --kk-canvas-add-menu-radius
          value: 24px
          important: false
        - property: --kk-canvas-add-menu-row-gap
          value: 18px
          important: false
        - property: --kk-canvas-add-menu-title-size
          value: var(--kk-font-title)
          important: false
        - property: --kk-canvas-add-menu-title-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-canvas-add-menu-title-weight
          value: var(--kk-weight-semibold)
          important: false
        - property: --kk-canvas-add-menu-title-color
          value: "#f5f5f5"
          important: false
        - property: --kk-canvas-add-menu-icon-bg
          value: "#262626"
          important: false
        - property: --kk-canvas-add-menu-hover-bg
          value: var(--kk-bg-soft)
          important: false
        - property: --kk-canvas-add-menu-row-radius
          value: var(--kk-radius-menu)
          important: false
        - property: --kk-canvas-add-menu-description-size
          value: var(--kk-font-subtitle-lg)
          important: false
        - property: --kk-canvas-add-menu-description-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-canvas-empty-width
          value: 320px
          important: false
        - property: --kk-canvas-empty-body-height
          value: 180px
          important: false
        - property: --kk-canvas-empty-body-top
          value: 28px
          important: false
        - property: --kk-canvas-empty-radius
          value: 16px
          important: false
        - property: --kk-canvas-empty-surface
          value: "#141416"
          important: false
        - property: --kk-canvas-empty-border
          value: "#2a2a2e"
          important: false
        - property: --kk-canvas-empty-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-canvas-empty-content-gap
          value: var(--kk-space-3)
          important: false
        - property: --kk-canvas-empty-inset
          value: var(--kk-space-4)
          important: false
        - property: --kk-canvas-empty-title-size
          value: var(--kk-font-field-label)
          important: false
        - property: --kk-canvas-empty-title-line
          value: var(--kk-line-field-label)
          important: false
        - property: --kk-canvas-empty-title-weight
          value: var(--kk-weight-semibold)
          important: false
        - property: --kk-canvas-empty-caption-size
          value: var(--kk-font-caption)
          important: false
        - property: --kk-canvas-empty-caption-line
          value: 17px
          important: false
        - property: --kk-canvas-empty-caption-weight
          value: var(--kk-weight-medium)
          important: false
        - property: --kk-canvas-empty-upload-height
          value: 40px
          important: false
        - property: --kk-canvas-empty-upload-hit
          value: 44px
          important: false
        - property: --kk-canvas-empty-upload-pad
          value: 14px
          important: false
        - property: --kk-canvas-empty-upload-radius
          value: 8px
          important: false
        - property: --kk-canvas-media-inset
          value: 14px
          important: false
        - property: --kk-canvas-media-toolbar-height
          value: 52px
          important: false
        - property: --kk-canvas-media-toolbar-gap
          value: 2px
          important: false
        - property: --kk-canvas-media-toolbar-inset
          value: 4px
          important: false
        - property: --kk-canvas-media-toolbar-radius
          value: 12px
          important: false
        - property: --kk-canvas-media-toolbar-weight
          value: "500"
          important: false
        - property: --kk-canvas-media-wave-height
          value: 48px
          important: false
        - property: --kk-canvas-media-wave-width
          value: 4px
          important: false
        - property: --kk-canvas-media-wave-gap
          value: 5px
          important: false
        - property: --kk-canvas-media-play-size
          value: 28px
          important: false
        - property: --kk-canvas-media-control-gap
          value: 6px
          important: false
        - property: --kk-canvas-media-menu-width
          value: 224px
          important: false
        - property: --kk-canvas-media-full-radius
          value: var(--kk-radius-full)
          important: false
        - property: --kk-canvas-media-image-short
          value: 65px
          important: false
        - property: --kk-canvas-media-image-long
          value: 89px
          important: false
        - property: --kk-canvas-media-video-short
          value: 63px
          important: false
        - property: --kk-canvas-media-video-long
          value: 87px
          important: false
        - property: --kk-canvas-media-audio-short
          value: 41px
          important: false
        - property: --kk-canvas-input-wide-width
          value: 652px
          important: false
        - property: --kk-canvas-input-narrow-width
          value: 358px
          important: false
        - property: --kk-canvas-input-wide-height
          value: 156px
          important: false
        - property: --kk-canvas-input-narrow-height
          value: 132px
          important: false
        - property: --kk-canvas-input-wide-text-height
          value: 80px
          important: false
        - property: --kk-canvas-input-narrow-text-height
          value: 56px
          important: false
        - property: --kk-conversation-panel-default-width
          value: 472px
          important: false
        - property: --kk-project-title-size
          value: var(--kk-font-page-title)
          important: false
        - property: --kk-project-title-weight
          value: var(--kk-font-weight-display)
          important: false
        - property: --kk-brand-hero-size
          value: 32px
          important: false
        - property: --kk-brand-hero-line
          value: 46px
          important: false
        - property: --kk-project-library-header-height
          value: 64px
          important: false
        - property: --kk-project-resource-row-height
          value: 52px
          important: false
        - property: --kk-project-import-menu-width
          value: 21.25rem
          important: false
        - property: --kk-project-import-menu-inset
          value: var(--kk-space-4)
          important: false
        - property: --kk-project-import-menu-padding
          value: var(--kk-space-3)
          important: false
        - property: --kk-project-import-menu-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-project-import-menu-row-inset
          value: var(--kk-space-4)
          important: false
        - property: --kk-project-import-menu-radius
          value: var(--kk-radius-menu)
          important: false
        - property: --kk-project-library-folder-height
          value: 54px
          important: false
        - property: --kk-project-library-cover-height
          value: 156px
          important: false
        - property: --kk-project-library-section-gap
          value: 18px
          important: false
        - property: --kk-project-library-card-inset
          value: 10px
          important: false
        - property: --kk-project-library-title-line
          value: 23px
          important: false
        - property: --kk-project-library-group-select-width
          value: 94px
          important: false
        - property: --kk-radius-combo
          value: 10px
          important: false
        - property: --kk-control-font-sm
          value: 12px
          important: false
        - property: --kk-control-font-md
          value: 12px
          important: false
        - property: --kk-control-font-lg
          value: 16px
          important: false
        - property: --kk-control-font-xl
          value: 16px
          important: false
        - property: --kk-control-icon-sm
          value: 16px
          important: false
        - property: --kk-control-icon-md
          value: 20px
          important: false
        - property: --kk-control-icon-lg
          value: 24px
          important: false
        - property: --kk-control-icon-xl
          value: 28px
          important: false
        - property: --kk-icon-glyph-8
          value: 8px
          important: false
        - property: --kk-icon-glyph-10
          value: 10px
          important: false
        - property: --kk-icon-glyph-xs
          value: 12px
          important: false
        - property: --kk-icon-glyph-14
          value: 14px
          important: false
        - property: --kk-icon-glyph-sm
          value: 16px
          important: false
        - property: --kk-icon-glyph-18
          value: 18px
          important: false
        - property: --kk-icon-glyph-md
          value: 20px
          important: false
        - property: --kk-icon-glyph-lg
          value: 24px
          important: false
        - property: --kk-icon-glyph-xl
          value: 28px
          important: false
        - property: --kk-icon-glyph-xxl
          value: 32px
          important: false
        - property: --kk-icon-stroke-12-regular
          value: "0.75"
          important: false
        - property: --kk-icon-stroke-12-medium
          value: "1"
          important: false
        - property: --kk-icon-stroke-12-bold
          value: "1.25"
          important: false
        - property: --kk-icon-stroke-16-regular
          value: "1"
          important: false
        - property: --kk-icon-stroke-16-medium
          value: "1"
          important: false
        - property: --kk-icon-stroke-16-bold
          value: "1.25"
          important: false
        - property: --kk-icon-stroke-standalone
          value: "1"
          important: false
        - property: --kk-icon-stroke-medium
          value: "1.25"
          important: false
        - property: --kk-icon-stroke-large
          value: "1.5"
          important: false
        - property: --kk-icon-stroke-xl
          value: "1.75"
          important: false
        - property: --kk-icon-stroke-xxl
          value: "2"
          important: false
        - property: --kk-hit-min
          value: 24px
          important: false
        - property: --kk-hit-key
          value: 32px
          important: false
        - property: --kk-hit-primary
          value: 40px
          important: false
        - property: --kk-hit-touch
          value: 44px
          important: false
        - property: --kk-icon-button-glyph-sm
          value: 16px
          important: false
        - property: --kk-icon-button-glyph-md
          value: 20px
          important: false
        - property: --kk-button-icon-sm
          value: 12px
          important: false
        - property: --kk-button-icon-md
          value: 16px
          important: false
        - property: --kk-motion-ease-press
          value: cubic-bezier(0.215, 0.61, 0.355, 1)
          important: false
        - property: --kk-motion-ease-spring
          value: cubic-bezier(0.34, 1.56, 0.64, 1)
          important: false
        - property: --kk-accent
          value: "#21a673"
          important: false
        - property: --kk-accent-hover
          value: "#2fbe86"
          important: false
        - property: --kk-accent-soft
          value: "#7fd6b2"
          important: false
        - property: --kk-on-accent
          value: "#0a0a0a"
          important: false
        - property: --kk-titlebar-brand-gap
          value: var(--kk-dimension-37)
          important: false
        - property: --kk-titlebar-inset
          value: var(--kk-dimension-19)
          important: false
        - property: --kk-workspace-pad
          value: var(--kk-space-5)
          important: false
        - property: --kk-workspace-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-workspace-row-gap
          value: var(--kk-space-3)
          important: false
        - property: --kk-workspace-small-gap
          value: var(--kk-space-1)
          important: false
        - property: --kk-workspace-inset
          value: var(--kk-space-4)
          important: false
        - property: --kk-workspace-control-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-workspace-label-font
          value: var(--kk-font-field-label)
          important: false
        - property: --kk-workspace-label-line
          value: var(--kk-line-field-label)
          important: false
        - property: --kk-workspace-body-weight
          value: var(--kk-font-weight-body)
          important: false
        - property: --kk-workspace-caption-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-catalog-page-inset
          value: var(--kk-container-pad)
          important: false
        - property: --kk-catalog-section-gap
          value: var(--kk-space-4)
          important: false
        - property: --kk-catalog-description-gap
          value: var(--kk-space-1)
          important: false
        - property: --kk-catalog-action-width
          value: calc(2 * var(--kk-hit-touch))
          important: false
        - property: --kk-project-action-height
          value: var(--kk-project-resource-row-height)
          important: false
        - property: --kk-start-inspiration-action-text
          value: var(--kk-success)
          important: false
        - property: --kk-pen-settings-content-top
          value: |-
            calc(
                var(--kk-control-h-xl) + var(--kk-space-6)
              )
          important: false
        - property: --kk-settings-section-gap
          value: var(--kk-layout-gutter-md)
          important: false
        - property: --kk-settings-row-gap
          value: var(--kk-space-3)
          important: false
        - property: --kk-settings-row-pad
          value: var(--kk-space-2)
          important: false
        - property: --kk-settings-heading-font
          value: var(--kk-font-body)
          important: false
        - property: --kk-settings-heading-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-settings-heading-weight
          value: var(--kk-font-weight-title)
          important: false
        - property: --kk-settings-copy-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-settings-copy-line
          value: var(--kk-line-caption)
          important: false
        - property: --kk-settings-copy-weight
          value: var(--kk-font-weight-body)
          important: false
        - property: --kk-settings-copy-gap
          value: var(--kk-space-1)
          important: false
        - property: --kk-settings-row-title-font
          value: var(--kk-font-body)
          important: false
        - property: --kk-settings-row-title-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-settings-row-title-weight
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-settings-nav-pad-top
          value: var(--kk-space-3)
          important: false
        - property: --kk-settings-nav-pad-x
          value: var(--kk-space-5)
          important: false
        - property: --kk-settings-nav-pad-bottom
          value: var(--kk-space-2)
          important: false
        - property: --kk-settings-stepper-w
          value: var(--kk-control-stepper-width)
          important: false
        - property: --kk-settings-stepper-h
          value: var(--kk-control-h-lg)
          important: false
        - property: --kk-settings-stepper-pad
          value: var(--kk-control-px-md)
          important: false
        - property: --kk-settings-stepper-gap
          value: var(--kk-control-gap-md)
          important: false
        - property: --kk-settings-stepper-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-settings-stepper-button-size
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-settings-stepper-border
          value: var(--kk-border-default)
          important: false
        - property: --kk-settings-stepper-button-fg
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-settings-stepper-value-w
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-settings-stepper-value-h
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-settings-stepper-value-font
          value: var(--kk-font-body)
          important: false
        - property: --kk-settings-stepper-value-line
          value: var(--kk-control-stepper-line)
          important: false
        - property: --kk-settings-stepper-value-weight
          value: var(--kk-font-weight-body)
          important: false
        - property: --kk-settings-action-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-settings-action-bg
          value: var(--kk-control-surface-idle)
          important: false
        - property: --kk-settings-action-fg
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-provider-quota-available
          value: var(--kk-success)
          important: false
        - property: --kk-provider-quota-low
          value: var(--kk-warning)
          important: false
        - property: --kk-provider-quota-exhausted
          value: var(--kk-text-danger)
          important: false
        - property: --kk-settings-action-border
          value: var(--kk-border-default)
          important: false
        - property: --kk-select-hug-h
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-select-hug-pad
          value: var(--kk-space-1)
          important: false
        - property: --kk-select-hug-gap
          value: var(--kk-space-1)
          important: false
        - property: --kk-select-hug-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-select-hug-line
          value: var(--kk-line-caption)
          important: false
        - property: --kk-select-hug-weight
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-select-hug-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-select-hug-icon
          value: var(--kk-button-icon-sm)
          important: false
        - property: --kk-home-desktop-prompt-height
          value: |-
            calc(
                var(--kk-home-prompt-height) + var(--kk-space-4)
              )
          important: false
        - property: --kk-composer-frame-h
          value: var(--kk-home-prompt-height)
          important: false
        - property: --kk-composer-home-width
          value: |-
            var(
                --kk-home-prompt-width
              )
          important: false
        - property: --kk-composer-home-text-height
          value: |-
            var(
                --kk-dimension-64
              )
          important: false
        - property: --kk-composer-pad
          value: var(--kk-dimension-13)
          important: false
        - property: --kk-home-composer-pad
          value: var(--kk-space-3)
          important: false
        - property: --kk-home-composer-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-home-composer-radius
          value: var(--kk-radius-panel)
          important: false
        - property: --kk-home-composer-bg
          value: var(--kk-bg-elevated)
          important: false
        - property: --kk-home-composer-border
          value: var(--kk-border-subtle)
          important: false
        - property: --kk-home-composer-stroke
          value: var(--kk-border-width)
          important: false
        - property: --kk-home-composer-placeholder
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-canvas-bottom-toolbar-w
          value: var(--kk-dimension-288)
          important: false
        - property: --kk-canvas-compare-radius
          value: var(--kk-radius-lg)
          important: false
        - property: --kk-generation-skeleton-radius
          value: var(--kk-radius-lg)
          important: false
        - property: --kk-generation-progress-radius
          value: var(--kk-radius-full)
          important: false
        - property: --kk-storage-notice-w
          value: var(--kk-dimension-488)
          important: false
        - property: --kk-storage-notice-min-h
          value: var(--kk-dimension-152)
          important: false
        - property: --kk-settings-general-height
          value: var(--kk-settings-general-shell-height)
          important: false
        - property: --kk-settings-control-pad
          value: var(--kk-space-1)
          important: false
        - property: --kk-settings-network-gap
          value: var(--kk-space-4)
          important: false
        - property: --kk-settings-network-part-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-settings-network-command-pad-x
          value: var(--kk-space-3)
          important: false
        - property: --kk-settings-network-command-pad-y
          value: var(--kk-space-2)
          important: false
        - property: --kk-settings-network-command-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-settings-network-command-font
          value: var(--kk-font-mono)
          important: false
        - property: --kk-settings-network-status-radius
          value: var(--kk-radius-full)
          important: false
        - property: --kk-task-trigger-h
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-task-trigger-icon
          value: var(--kk-icon-glyph-md)
          important: false
        - property: --kk-task-trigger-pad-start
          value: var(--kk-space-2)
          important: false
        - property: --kk-task-trigger-pad-end
          value: var(--kk-space-3)
          important: false
        - property: --kk-task-trigger-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-task-trigger-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-task-trigger-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-task-trigger-line
          value: var(--kk-line-caption)
          important: false
        - property: --kk-sidebar-section-gap
          value: var(--kk-space-5)
          important: false
        - property: --kk-sidebar-shell-pad-top
          value: var(--kk-sidebar-desktop-pad-top)
          important: false
        - property: --kk-sidebar-shell-pad-x
          value: var(--kk-sidebar-desktop-pad-x)
          important: false
        - property: --kk-sidebar-shell-pad-bottom
          value: var(--kk-space-4)
          important: false
        - property: --kk-sidebar-shell-gap
          value: var(--kk-space-4)
          important: false
        - property: --kk-sidebar-row-h
          value: var(--kk-hit-touch)
          important: false
        - property: --kk-sidebar-project-row-h
          value: var(--kk-hit-touch)
          important: false
        - property: --kk-sidebar-project-row-pad
          value: var(--kk-space-1)
          important: false
        - property: --kk-sidebar-project-row-gap
          value: var(--kk-space-1)
          important: false
        - property: --kk-sidebar-project-title-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-sidebar-row-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-sidebar-stack-h
          value: var(--kk-sidebar-desktop-stack-h)
          important: false
        - property: --kk-sidebar-nav-stack-h
          value: |-
            calc(
                4 * var(--kk-sidebar-row-h) + 3 * var(--kk-sidebar-row-gap)
              )
          important: false
        - property: --kk-sidebar-label-font
          value: var(--kk-font-body)
          important: false
        - property: --kk-sidebar-label-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-sidebar-label-weight
          value: var(--kk-font-weight-body)
          important: false
        - property: --kk-sidebar-settings-font
          value: var(--kk-font-field-label)
          important: false
        - property: --kk-sidebar-settings-line
          value: var(--kk-line-field-label)
          important: false
        - property: --kk-sidebar-row-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-sidebar-narrow-pad-top
          value: var(--kk-space-4)
          important: false
        - property: --kk-sidebar-narrow-pad-x
          value: var(--kk-space-3)
          important: false
        - property: --kk-sidebar-narrow-control-gap
          value: var(--kk-space-1)
          important: false
        - property: --kk-start-model-max-width
          value: var(--kk-model-phone-max-width)
          important: false
        - property: --kk-canvas-view-h
          value: var(--kk-menu-item-h)
          important: false
        - property: --kk-canvas-view-w
          value: var(--kk-canvas-view-slot-width)
          important: false
        - property: --kk-canvas-view-inset
          value: var(--kk-control-inset)
          important: false
        - property: --kk-canvas-view-gap
          value: var(--kk-space-1)
          important: false
        - property: --kk-canvas-view-radius
          value: var(--kk-radius-combo)
          important: false
        - property: --kk-canvas-view-bg
          value: var(--kk-bg-card)
          important: false
        - property: --kk-canvas-view-bg-hover
          value: var(--kk-control-hover-bg)
          important: false
        - property: --kk-canvas-view-bg-selected
          value: var(--kk-choice-selected-bg)
          important: false
        - property: --kk-canvas-view-fg
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-canvas-view-fg-selected
          value: var(--kk-text-primary)
          important: false
        - property: --kk-canvas-view-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-canvas-view-line
          value: var(--kk-line-caption)
          important: false
        - property: --kk-canvas-view-weight
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-canvas-comparison-overlay
          value: |-
            color-mix(
                in srgb,
                var(--kk-bg-app) 55%,
                transparent
              )
          important: false
        - property: --kk-canvas-comparison-overlay-text
          value: var(--kk-text-primary)
          important: false
        - property: --kk-canvas-nav-control
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-canvas-nav-zoom-width
          value: var(--kk-canvas-zoom-slot-width)
          important: false
        - property: --kk-canvas-nav-map-width
          value: var(--kk-canvas-minimap-slot-width)
          important: false
        - property: --kk-canvas-nav-icon
          value: var(--kk-icon-glyph-sm)
          important: false
        - property: --kk-canvas-nav-pad
          value: var(--kk-space-2)
          important: false
        - property: --kk-canvas-nav-gap
          value: var(--kk-space-1)
          important: false
        - property: --kk-canvas-nav-divider-h
          value: var(--kk-control-h-sm)
          important: false
        - property: --kk-canvas-nav-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-canvas-minimap-width
          value: var(--kk-dimension-240)
          important: false
        - property: --kk-canvas-pointer-menu-width
          value: var(--kk-dimension-240)
          important: false
        - property: --kk-canvas-minimap-hit-size
          value: var(--kk-hit-touch)
          important: false
        - property: --kk-canvas-minimap-gutter
          value: var(--kk-space-4)
          important: false
        - property: --kk-canvas-minimap-radius
          value: var(--kk-radius-menu)
          important: false
        - property: --kk-canvas-minimap-viewport-radius
          value: var(--kk-radius-xs)
          important: false
        - property: --kk-canvas-minimap-viewport-stroke
          value: var(--kk-text-primary)
          important: false
        - property: --kk-conversation-header-h
          value: var(--kk-control-h-xl)
          important: false
        - property: --kk-conversation-header-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-conversation-header-font
          value: var(--kk-font-body)
          important: false
        - property: --kk-conversation-header-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-conversation-header-weight
          value: var(--kk-font-weight-title)
          important: false
        - property: --kk-conversation-header-icon
          value: var(--kk-icon-glyph-sm)
          important: false
        - property: --kk-conversation-header-control
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-conversation-panel-width
          value: var(--kk-conversation-panel-default-width)
          important: false
        - property: --kk-conversation-panel-inset
          value: var(--kk-space-4)
          important: false
        - property: --kk-conversation-panel-padding
          value: var(--kk-space-4)
          important: false
        - property: --kk-conversation-panel-gap
          value: var(--kk-space-3)
          important: false
        - property: --kk-chat-composer-padding
          value: var(--kk-space-3)
          important: false
        - property: --kk-chat-composer-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-chat-composer-radius
          value: var(--kk-radius-menu)
          important: false
        - property: --kk-chat-attachment-thumb-size
          value: var(--kk-dimension-72)
          important: false
        - property: --kk-chat-attachment-thumb-radius
          value: var(--kk-radius-lg)
          important: false
        - property: --kk-chat-reference-menu-width
          value: var(--kk-dimension-320)
          important: false
        - property: --kk-chat-starter-font
          value: var(--kk-font-body)
          important: false
        - property: --kk-chat-starter-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-chat-composer-direct-text-height
          value: var(--kk-dimension-56)
          important: false
        - property: --kk-chat-composer-agent-text-height
          value: var(--kk-dimension-64)
          important: false
        - property: --kk-conversation-panel-radius
          value: var(--kk-radius-lg)
          important: false
        - property: --kk-button-h-xs
          value: var(--kk-space-4)
          important: false
        - property: --kk-button-h-sm
          value: var(--kk-control-h-sm)
          important: false
        - property: --kk-button-h-md
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-button-h-lg
          value: var(--kk-control-h-lg)
          important: false
        - property: --kk-button-h-xl
          value: var(--kk-control-h-xl)
          important: false
        - property: --kk-button-px-xs
          value: var(--kk-space-1)
          important: false
        - property: --kk-button-px-sm
          value: var(--kk-space-2)
          important: false
        - property: --kk-button-px-md
          value: var(--kk-space-3)
          important: false
        - property: --kk-button-px-lg
          value: var(--kk-space-4)
          important: false
        - property: --kk-button-px-xl
          value: var(--kk-space-5)
          important: false
        - property: --kk-button-radius-control
          value: var(--kk-radius-control)
          important: false
        - property: --kk-button-h-standard
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-button-h-primary
          value: var(--kk-control-h-lg)
          important: false
        - property: --kk-button-h
          value: var(--kk-button-h-standard)
          important: false
        - property: --kk-button-px
          value: var(--kk-control-px-lg)
          important: false
        - property: --kk-button-gap
          value: var(--kk-control-gap-lg)
          important: false
        - property: --kk-button-font
          value: var(--kk-control-font-lg)
          important: false
        - property: --kk-button-icon
          value: var(--kk-control-icon-lg)
          important: false
        - property: --kk-button-radius
          value: var(--kk-radius-full)
          important: false
        - property: --kk-button-primary-bg
          value: "#e9e9e9"
          important: false
        - property: --kk-button-primary-hover
          value: "#fafafa"
          important: false
        - property: --kk-button-primary-text
          value: "#161616"
          important: false
        - property: --kk-button-compact-h
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-button-compact-px
          value: var(--kk-control-px-md)
          important: false
        - property: --kk-button-compact-font
          value: var(--kk-control-font-md)
          important: false
        - property: --kk-button-compact-icon
          value: var(--kk-control-icon-md)
          important: false
        - property: --kk-input-h
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-input-px
          value: var(--kk-control-px-md)
          important: false
        - property: --kk-input-gap
          value: var(--kk-control-gap-md)
          important: false
        - property: --kk-input-font
          value: var(--kk-control-font-md)
          important: false
        - property: --kk-input-icon
          value: var(--kk-control-icon-md)
          important: false
        - property: --kk-input-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-input-large-h
          value: var(--kk-control-h-lg)
          important: false
        - property: --kk-input-large-px
          value: var(--kk-control-px-lg)
          important: false
        - property: --kk-input-large-font
          value: var(--kk-font-body)
          important: false
        - property: --kk-input-large-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-input-line
          value: var(--kk-line-caption)
          important: false
        - property: --kk-select-h
          value: var(--kk-control-h-lg)
          important: false
        - property: --kk-select-px
          value: var(--kk-control-px-lg)
          important: false
        - property: --kk-select-font
          value: var(--kk-control-font-lg)
          important: false
        - property: --kk-select-icon
          value: var(--kk-control-icon-lg)
          important: false
        - property: --kk-select-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-select-menu-radius
          value: var(--kk-radius-menu)
          important: false
        - property: --kk-icon-button-h-sm
          value: var(--kk-control-h-sm)
          important: false
        - property: --kk-icon-button-h-md
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-icon-button-h
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-icon-button-lg
          value: var(--kk-control-h-lg)
          important: false
        - property: --kk-icon-button-xl
          value: var(--kk-control-h-xl)
          important: false
        - property: --kk-icon-button-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-tabs-h
          value: var(--kk-menu-item-h)
          important: false
        - property: --kk-tabs-gap
          value: var(--kk-space-4)
          important: false
        - property: --kk-tabs-text
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-tabs-weight
          value: var(--kk-font-weight-body)
          important: false
        - property: --kk-project-tab-weight
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-project-tab-selected-weight
          value: var(--kk-weight-semibold)
          important: false
        - property: --kk-titlebar-menu-weight
          value: var(--kk-font-weight-body)
          important: false
        - property: --kk-generation-count-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-generation-count-line
          value: var(--kk-line-caption)
          important: false
        - property: --kk-generation-count-weight
          value: var(--kk-font-weight-body)
          important: false
        - property: --kk-home-composer-tool-pad-x
          value: var(--kk-space-3)
          important: false
        - property: --kk-home-composer-tool-stroke
          value: var(--kk-border-width)
          important: false
        - property: --kk-home-composer-tool-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-home-composer-tool-weight
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-home-composer-tool-bg
          value: var(--kk-bg-elevated)
          important: false
        - property: --kk-home-composer-count-w
          value: var(--kk-control-count-trigger-w)
          important: false
        - property: --kk-home-composer-count-h
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-home-composer-count-touch-hit
          value: var(--kk-hit-touch)
          important: false
        - property: --kk-home-composer-count-pad-x
          value: var(--kk-space-3)
          important: false
        - property: --kk-home-composer-count-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-home-composer-count-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-home-composer-count-line
          value: var(--kk-line-caption)
          important: false
        - property: --kk-home-composer-count-weight
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-home-composer-count-bg
          value: var(--kk-bg-elevated)
          important: false
        - property: --kk-home-composer-count-text
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-home-tab-pad
          value: var(--kk-space-4)
          important: false
        - property: --kk-home-tab-h
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-home-tab-pad-x
          value: var(--kk-control-tab-px)
          important: false
        - property: --kk-home-tab-gap
          value: var(--kk-control-tab-gap)
          important: false
        - property: --kk-home-tab-font
          value: var(--kk-control-font-md)
          important: false
        - property: --kk-home-tab-line
          value: var(--kk-control-tab-line)
          important: false
        - property: --kk-home-tab-weight
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-home-tab-selected-weight
          value: var(--kk-control-tab-selected-weight)
          important: false
        - property: --kk-home-inspiration-hit
          value: var(--kk-hit-touch)
          important: false
        - property: --kk-home-inspiration-cover-height
          value: var(--kk-home-compact-cover-height)
          important: false
        - property: --kk-home-inspiration-radius
          value: var(--kk-radius-lg)
          important: false
        - property: --kk-home-inspiration-bg
          value: var(--kk-bg-surface)
          important: false
        - property: --kk-home-inspiration-border
          value: var(--kk-border-subtle)
          important: false
        - property: --kk-home-inspiration-stroke
          value: var(--kk-border-width)
          important: false
        - property: --kk-home-inspiration-pad-y
          value: var(--kk-space-3)
          important: false
        - property: --kk-home-inspiration-pad-x
          value: var(--kk-control-tab-px)
          important: false
        - property: --kk-home-inspiration-gap
          value: var(--kk-control-gap-sm)
          important: false
        - property: --kk-home-inspiration-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-home-inspiration-line
          value: var(--kk-control-tab-line)
          important: false
        - property: --kk-home-inspiration-title-weight
          value: var(--kk-control-tab-selected-weight)
          important: false
        - property: --kk-home-inspiration-meta-weight
          value: var(--kk-font-weight-caption)
          important: false
        - property: --kk-home-inspiration-action-weight
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-home-inspiration-title-text
          value: var(--kk-text-primary)
          important: false
        - property: --kk-home-inspiration-meta-text
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-home-inspiration-action-text
          value: var(--kk-text-accent)
          important: false
        - property: --kk-home-category-h
          value: var(--kk-control-filter-h)
          important: false
        - property: --kk-home-category-hit
          value: var(--kk-hit-touch)
          important: false
        - property: --kk-home-category-pad-x
          value: var(--kk-space-3)
          important: false
        - property: --kk-home-category-gap
          value: var(--kk-control-gap-md)
          important: false
        - property: --kk-home-category-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-home-category-line
          value: var(--kk-control-tab-line)
          important: false
        - property: --kk-home-category-weight
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-home-category-selected-weight
          value: var(--kk-control-tab-selected-weight)
          important: false
        - property: --kk-home-category-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-home-category-bg
          value: var(--kk-control-idle-bg)
          important: false
        - property: --kk-home-category-text
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-home-category-selected-bg
          value: var(--kk-bg-elevated)
          important: false
        - property: --kk-home-category-selected-text
          value: var(--kk-text-primary)
          important: false
        - property: --kk-home-category-selected-border
          value: var(--kk-border-subtle)
          important: false
        - property: --kk-home-category-press
          value: var(--kk-motion-press)
          important: false
        - property: --kk-home-category-release
          value: var(--kk-motion-release)
          important: false
        - property: --kk-home-category-press-scale
          value: var(--kk-motion-press-scale)
          important: false
        - property: --kk-home-category-release-ease
          value: var(--kk-motion-ease-spring)
          important: false
        - property: --kk-home-category-press-ease
          value: var(--kk-motion-ease-press)
          important: false
        - property: --kk-home-category-hover
          value: var(--kk-motion-hover)
          important: false
        - property: --kk-home-layout-pad-x
          value: var(--kk-home-content-inset)
          important: false
        - property: --kk-home-layout-pad-y
          value: var(--kk-space-6)
          important: false
        - property: --kk-home-layout-compact-pad-y
          value: var(--kk-space-5)
          important: false
        - property: --kk-home-layout-short-pad-y
          value: var(--kk-space-4)
          important: false
        - property: --kk-home-layout-section-gap
          value: var(--kk-space-5)
          important: false
        - property: --kk-home-layout-hero-gap
          value: var(--kk-control-tab-px)
          important: false
        - property: --kk-home-layout-shell-inset
          value: var(--kk-space-3)
          important: false
        - property: --kk-home-update-height
          value: var(--kk-dimension-96)
          important: false
        - property: --kk-home-update-cover
          value: var(--kk-dimension-132)
          important: false
        - property: --kk-home-update-title-weight
          value: var(--kk-weight-semibold)
          important: false
        - property: --kk-home-update-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-home-update-gap
          value: var(--kk-space-4)
          important: false
        - property: --kk-home-update-copy-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-home-update-radius
          value: var(--kk-radius-lg)
          important: false
        - property: --kk-home-titlebar-inset
          value: var(--kk-layout-gutter-sm)
          important: false
        - property: --kk-home-titlebar-brand-width
          value: var(--kk-dimension-68)
          important: false
        - property: --kk-home-titlebar-brand-gap
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-home-titlebar-menu-width
          value: var(--kk-dimension-42)
          important: false
        - property: --kk-home-titlebar-control-gap
          value: var(--kk-space-1)
          important: false
        - property: --kk-compact-shell-inset
          value: var(--kk-space-3)
          important: false
        - property: --kk-compact-shell-nav-reserve
          value: var(--kk-navigation-compact-reserve)
          important: false
        - property: --kk-compact-nav-height
          value: var(--kk-navigation-compact-height)
          important: false
        - property: --kk-compact-nav-item-height
          value: var(--kk-navigation-compact-item-height)
          important: false
        - property: --kk-compact-nav-pad-y
          value: var(--kk-control-tab-gap)
          important: false
        - property: --kk-compact-nav-pad-x
          value: var(--kk-space-2)
          important: false
        - property: --kk-compact-nav-gap
          value: var(--kk-space-1)
          important: false
        - property: --kk-compact-nav-radius
          value: var(--kk-radius-full)
          important: false
        - property: --kk-compact-nav-icon
          value: var(--kk-icon-glyph-md)
          important: false
        - property: --kk-compact-nav-label-size
          value: var(--kk-navigation-compact-label-size)
          important: false
        - property: --kk-compact-nav-label-line
          value: var(--kk-line-caption)
          important: false
        - property: --kk-compact-nav-bg
          value: var(--kk-bg-surface)
          important: false
        - property: --kk-compact-nav-selected-bg
          value: var(--kk-neutral-selected)
          important: false
        - property: --kk-compact-nav-text
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-compact-nav-selected-text
          value: var(--kk-text-primary)
          important: false
        - property: --kk-compact-nav-border
          value: var(--kk-border-subtle)
          important: false
        - property: --kk-compact-nav-border-width
          value: var(--kk-navigation-compact-border-width)
          important: false
        - property: --kk-compact-home-pad
          value: var(--kk-space-4)
          important: false
        - property: --kk-compact-home-gap
          value: var(--kk-space-5)
          important: false
        - property: --kk-compact-home-title
          value: var(--kk-font-page-title)
          important: false
        - property: --kk-compact-home-title-line
          value: var(--kk-line-page-title)
          important: false
        - property: --kk-compact-home-description
          value: var(--kk-font-field-label)
          important: false
        - property: --kk-compact-home-description-line
          value: var(--kk-line-field-label)
          important: false
        - property: --kk-compact-home-cover-height
          value: var(--kk-home-compact-cover-height)
          important: false
        - property: --kk-compact-home-copy-height
          value: var(--kk-home-compact-copy-height)
          important: false
        - property: --kk-compact-home-card-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-compact-home-card-title
          value: var(--kk-font-body)
          important: false
        - property: --kk-compact-home-card-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-compact-home-card-kicker
          value: var(--kk-font-caption)
          important: false
        - property: --kk-compact-home-card-kicker-line
          value: var(--kk-line-caption)
          important: false
        - property: --kk-compact-home-card-radius
          value: var(--kk-radius-lg)
          important: false
        - property: --kk-compact-home-card-bg
          value: var(--kk-bg-surface)
          important: false
        - property: --kk-home-brand-logo
          value: var(--kk-control-h-lg)
          important: false
        - property: --kk-home-brand-gap
          value: var(--kk-control-tab-gap)
          important: false
        - property: --kk-home-brand-title-size
          value: var(--kk-brand-hero-size)
          important: false
        - property: --kk-home-brand-title-line
          value: var(--kk-brand-hero-line)
          important: false
        - property: --kk-home-brand-title-weight
          value: var(--kk-font-weight-display)
          important: false
        - property: --kk-home-brand-copy-size
          value: var(--kk-font-field-label)
          important: false
        - property: --kk-home-brand-copy-line
          value: var(--kk-line-field-label)
          important: false
        - property: --kk-home-brand-copy-weight
          value: var(--kk-font-weight-body)
          important: false
        - property: --kk-home-brand-title-color
          value: var(--kk-text-primary)
          important: false
        - property: --kk-home-brand-copy-color
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-home-scenario-h
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-home-scenario-hit
          value: var(--kk-hit-touch)
          important: false
        - property: --kk-home-scenario-pad-x
          value: var(--kk-control-tab-px)
          important: false
        - property: --kk-home-scenario-gap
          value: var(--kk-control-gap-md)
          important: false
        - property: --kk-home-scenario-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-home-scenario-line
          value: var(--kk-control-tab-line)
          important: false
        - property: --kk-home-scenario-weight
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-home-scenario-selected-weight
          value: var(--kk-control-tab-selected-weight)
          important: false
        - property: --kk-home-scenario-radius
          value: var(--kk-radius-full)
          important: false
        - property: --kk-home-scenario-border
          value: var(--kk-border-default)
          important: false
        - property: --kk-home-scenario-bg
          value: var(--kk-bg-surface)
          important: false
        - property: --kk-home-scenario-text
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-home-scenario-selected-bg
          value: var(--kk-neutral-selected)
          important: false
        - property: --kk-home-scenario-selected-text
          value: var(--kk-text-primary)
          important: false
        - property: --kk-home-tab-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-home-tab-text
          value: var(--kk-control-idle-fg)
          important: false
        - property: --kk-home-tab-text-selected
          value: var(--kk-control-selected-fg)
          important: false
        - property: --kk-home-tab-bg-selected
          value: var(--kk-control-selected-bg)
          important: false
        - property: --kk-home-tab-border-selected
          value: var(--kk-border-control)
          important: false
        - property: --kk-home-chip-offset
          value: calc(var(--kk-space-5) + var(--kk-space-3))
          important: false
        - property: --kk-home-recent-h
          value: var(--kk-recent-card-height)
          important: false
        - property: --kk-home-recent-inset
          value: var(--kk-recent-card-inset)
          important: false
        - property: --kk-home-recent-end-inset
          value: var(--kk-recent-card-end-inset)
          important: false
        - property: --kk-home-recent-section-gap
          value: var(--kk-recent-card-inset)
          important: false
        - property: --kk-home-recent-grid-gap
          value: var(--kk-recent-card-end-inset)
          important: false
        - property: --kk-home-recent-gap
          value: var(--kk-space-3)
          important: false
        - property: --kk-home-recent-radius
          value: var(--kk-radius-lg)
          important: false
        - property: --kk-home-recent-bg
          value: var(--kk-bg-surface)
          important: false
        - property: --kk-home-recent-border
          value: var(--kk-border-default)
          important: false
        - property: --kk-home-recent-thumb-w
          value: var(--kk-recent-thumb-width)
          important: false
        - property: --kk-home-recent-thumb-h
          value: var(--kk-recent-thumb-height)
          important: false
        - property: --kk-home-recent-thumb-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-home-recent-copy-gap
          value: var(--kk-recent-copy-gap)
          important: false
        - property: --kk-home-recent-title-font
          value: var(--kk-recent-title-font)
          important: false
        - property: --kk-home-recent-title-line
          value: var(--kk-recent-title-line)
          important: false
        - property: --kk-home-recent-title-weight
          value: var(--kk-weight-semibold)
          important: false
        - property: --kk-home-recent-meta-font
          value: var(--kk-recent-meta-font)
          important: false
        - property: --kk-home-recent-meta-line
          value: var(--kk-line-caption)
          important: false
        - property: --kk-home-recent-meta-gap
          value: var(--kk-recent-meta-gap)
          important: false
        - property: --kk-home-recent-live-weight
          value: var(--kk-weight-semibold)
          important: false
        - property: --kk-home-recent-live-color
          value: var(--kk-recent-live-foreground)
          important: false
        - property: --kk-home-recent-head-h
          value: var(--kk-space-5)
          important: false
        - property: --kk-home-recent-head-font
          value: var(--kk-font-body)
          important: false
        - property: --kk-home-recent-head-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-home-recent-help-font
          value: var(--kk-font-caption)
          important: false
        - property: --kk-home-recent-help-line
          value: var(--kk-control-tab-line)
          important: false
        - property: --kk-home-recent-action-h
          value: var(--kk-recent-action-height)
          important: false
        - property: --kk-home-recent-action-pad
          value: var(--kk-control-px-md)
          important: false
        - property: --kk-home-recent-action-radius
          value: var(--kk-radius-full)
          important: false
        - property: --kk-home-recent-action-weight
          value: var(--kk-font-weight-body-strong)
          important: false
        - property: --kk-home-recent-action-bg
          value: var(--kk-recent-action-surface)
          important: false
        - property: --kk-home-recent-all-hit
          value: var(--kk-control-h-xl)
          important: false
        - property: --kk-tabs-text-active
          value: var(--kk-text-primary)
          important: false
        - property: --kk-tabs-indicator-w
          value: var(--kk-space-5)
          important: false
        - property: --kk-tabs-indicator-h
          value: var(--kk-border-width-focus)
          important: false
        - property: --kk-tabs-indicator-bg
          value: var(--kk-button-primary-bg)
          important: false
        - property: --kk-choice-group-radius
          value: var(--kk-radius-control)
          important: false
        - property: --kk-choice-group-bg
          value: var(--kk-bg-card)
          important: false
        - property: --kk-choice-item-pad-x
          value: var(--kk-space-3)
          important: false
        - property: --kk-choice-item-h
          value: var(--kk-control-h-md)
          important: false
        - property: --kk-choice-selected-fg
          value: var(--kk-text-primary)
          important: false
        - property: --kk-switch-w
          value: var(--kk-menu-item-h)
          important: false
        - property: --kk-switch-h
          value: var(--kk-badge-h)
          important: false
        - property: --kk-switch-thumb-size
          value: var(--kk-space-4)
          important: false
        - property: --kk-switch-radius
          value: var(--kk-radius-full)
          important: false
        - property: --kk-switch-bg-off
          value: var(--kk-bg-soft)
          important: false
        - property: --kk-switch-bg-on
          value: var(--kk-accent)
          important: false
        - property: --kk-switch-thumb-bg
          value: var(--kk-ink-near-black)
          important: false
        - property: --kk-checkbox-size
          value: var(--kk-space-4)
          important: false
        - property: --kk-checkbox-radius
          value: var(--kk-radius-xs)
          important: false
        - property: --kk-checkbox-border
          value: var(--kk-border-control)
          important: false
        - property: --kk-checkbox-bg-checked
          value: var(--kk-accent)
          important: false
        - property: --kk-checkbox-fg-checked
          value: var(--kk-on-accent)
          important: false
        - property: --kk-dialog-radius
          value: var(--kk-radius-card)
          important: false
        - property: --kk-dialog-bg
          value: var(--kk-bg-card)
          important: false
        - property: --kk-dialog-border
          value: var(--kk-border-subtle)
          important: false
        - property: --kk-dialog-shadow
          value: var(--kk-shadow-color-strong)
          important: false
        - property: --kk-menu-radius
          value: var(--kk-radius-menu)
          important: false
        - property: --kk-menu-bg
          value: var(--kk-bg-card)
          important: false
        - property: --kk-menu-border
          value: var(--kk-border-subtle)
          important: false
        - property: --kk-menu-shadow
          value: var(--kk-shadow-color)
          important: false
        - property: --kk-menu-item-h
          value: 36px
          important: false
        - property: --kk-badge-h
          value: 20px
          important: false
        - property: --kk-capsule-h
          value: 28px
          important: false
        - property: --kk-capsule-lg-h
          value: 32px
          important: false
        - property: --kk-menu-indent
          value: 16px
          important: false
        - property: --kk-card-pad
          value: var(--kk-space-4)
          important: false
        - property: --kk-card-radius
          value: var(--kk-radius-card)
          important: false
        - property: --kk-panel-radius
          value: var(--kk-radius-panel)
          important: false
        - property: --kk-toolbar-h
          value: var(--kk-toolbar-height)
          important: false
        - property: --kk-task-workbench-width
          value: 1480px
          important: false
        - property: --kk-task-workbench-height
          value: 792px
          important: false
        - property: --kk-task-detail-width
          value: var(--kk-dimension-816)
          important: false
        - property: --kk-task-detail-height
          value: var(--kk-dimension-700)
          important: false
        - property: --kk-task-detail-top
          value: var(--kk-dimension-48)
          important: false
        - property: --kk-task-workbench-header-height
          value: var(--kk-dimension-52)
          important: false
        - property: --kk-task-workbench-header-inset
          value: var(--kk-layout-gutter-sm)
          important: false
        - property: --kk-task-status-group-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-task-workbench-title-size
          value: var(--kk-font-body)
          important: false
        - property: --kk-task-workbench-title-line
          value: var(--kk-line-body)
          important: false
        - property: --kk-task-queue-width
          value: 220px
          important: false
        - property: --kk-task-popover-width
          value: 412px
          important: false
        - property: --kk-account-popup-width
          value: 320px
          important: false
        - property: --kk-task-popover-height
          value: 484px
          important: false
        - property: --kk-task-popover-min-height
          value: 300px
          important: false
        - property: --kk-settings-width
          value: 1120px
          important: false
        - property: --kk-settings-compact-width
          value: 960px
          important: false
        - property: --kk-settings-height
          value: 680px
          important: false
        - property: --kk-settings-nav-width
          value: 248px
          important: false
        - property: --kk-settings-method-width
          value: 160px
          important: false
        - property: --kk-media-card-bg
          value: var(--kk-canvas-empty-surface)
          important: false
        - property: --kk-media-card-border
          value: var(--kk-canvas-empty-border)
          important: false
        - property: --kk-media-card-radius
          value: var(--kk-canvas-empty-radius)
          important: false
        - property: --kk-media-card-title-size
          value: var(--kk-canvas-empty-title-size)
          important: false
        - property: --kk-media-card-title-line
          value: var(--kk-canvas-empty-title-line)
          important: false
        - property: --kk-media-card-title-weight
          value: var(--kk-canvas-empty-title-weight)
          important: false
        - property: --kk-media-card-text-size
          value: var(--kk-canvas-empty-caption-size)
          important: false
        - property: --kk-media-card-text-line
          value: var(--kk-canvas-empty-caption-line)
          important: false
        - property: --kk-media-card-inset
          value: var(--kk-canvas-media-inset)
          important: false
        - property: --kk-canvas-file-radius
          value: var(--kk-radius-lg)
          important: false
        - property: --kk-media-toolbar-height
          value: var(--kk-canvas-media-toolbar-height)
          important: false
        - property: --kk-media-toolbar-gap
          value: var(--kk-canvas-media-toolbar-gap)
          important: false
        - property: --kk-media-toolbar-inset
          value: var(--kk-canvas-media-toolbar-inset)
          important: false
        - property: --kk-media-toolbar-radius
          value: var(--kk-canvas-media-toolbar-radius)
          important: false
        - property: --kk-media-toolbar-weight
          value: var(--kk-canvas-media-toolbar-weight)
          important: false
        - property: --kk-media-wave-height
          value: var(--kk-canvas-media-wave-height)
          important: false
        - property: --kk-media-wave-width
          value: var(--kk-canvas-media-wave-width)
          important: false
        - property: --kk-media-wave-gap
          value: var(--kk-canvas-media-wave-gap)
          important: false
        - property: --kk-media-play-size
          value: var(--kk-canvas-media-play-size)
          important: false
        - property: --kk-media-control-gap
          value: var(--kk-canvas-media-control-gap)
          important: false
        - property: --kk-media-menu-width
          value: var(--kk-canvas-media-menu-width)
          important: false
        - property: --kk-media-play-radius
          value: var(--kk-canvas-media-full-radius)
          important: false
        - property: --kk-media-toolbar-image-short
          value: var(--kk-canvas-media-image-short)
          important: false
        - property: --kk-media-toolbar-image-long
          value: var(--kk-canvas-media-image-long)
          important: false
        - property: --kk-media-toolbar-video-short
          value: var(--kk-canvas-media-video-short)
          important: false
        - property: --kk-media-toolbar-video-long
          value: var(--kk-canvas-media-video-long)
          important: false
        - property: --kk-media-toolbar-audio-short
          value: var(--kk-canvas-media-audio-short)
          important: false
        - property: --kk-canvas-screen-editor-width
          value: var(--kk-canvas-input-wide-width)
          important: false
        - property: --kk-canvas-screen-editor-narrow-width
          value: var(--kk-canvas-input-narrow-width)
          important: false
        - property: --kk-canvas-screen-editor-min-height
          value: var(--kk-canvas-input-wide-height)
          important: false
        - property: --kk-canvas-screen-editor-narrow-min-height
          value: |-
            var(
                --kk-canvas-input-narrow-height
              )
          important: false
        - property: --kk-canvas-screen-editor-text-height
          value: |-
            var(
                --kk-canvas-input-wide-text-height
              )
          important: false
        - property: --kk-canvas-screen-editor-narrow-text-height
          value: |-
            var(
                --kk-canvas-input-narrow-text-height
              )
          important: false
        - property: --kk-canvas-screen-editor-bottom
          value: 152px
          important: false
        - property: --kk-canvas-screen-editor-max-height
          value: min(45dvh, calc(100dvh - 232px))
          important: false
        - property: --kk-collection-panel-width
          value: 360px
          important: false
        - property: --kk-collection-panel-height
          value: 480px
          important: false
        - property: --kk-model-capsule-max-width
          value: 260px
          important: false
        - property: --kk-motion-stream-duration
          value: 90ms
          important: false
        - property: --kk-motion-stream-stagger
          value: 30ms
          important: false
        - property: --kk-motion-stream-blur
          value: 6px
          important: false
        - property: --kk-motion-collapse
          value: 240ms
          important: false
        - property: --kk-motion-drag-stiffness
          value: "1200"
          important: false
        - property: --kk-motion-drag-damping
          value: "80"
          important: false
        - property: --kk-motion-confirm-stiffness
          value: "380"
          important: false
        - property: --kk-motion-confirm-damping
          value: "18"
          important: false
        - property: --kk-motion-copy-hold
          value: 2500ms
          important: false
        - property: --kk-motion-copy-fade
          value: 150ms
          important: false
        - property: --kk-motion-hover-fade
          value: 650ms
          important: false
        - property: --kk-motion-entry-stagger
          value: 60ms
          important: false
        - property: --kk-motion-entry-cap
          value: 240ms
          important: false
        - property: --kk-motion-entry-duration
          value: 240ms
          important: false
        - property: --kk-motion-entry-offset
          value: 8px
          important: false
        - property: --kk-motion-hover
          value: 120ms
          important: false
        - property: --kk-motion-press
          value: 80ms
          important: false
        - property: --kk-motion-release
          value: 140ms
          important: false
        - property: --kk-motion-press-scale
          value: "0.97"
          important: false
        - property: --kk-motion-switch
          value: 280ms
          important: false
        - property: --kk-motion-checkbox-draw
          value: 200ms
          important: false
        - property: --kk-motion-menu-enter
          value: 180ms
          important: false
        - property: --kk-motion-menu-offset
          value: 6px
          important: false
        - property: --kk-motion-drawer
          value: 320ms
          important: false
        - property: --kk-motion-stack-offset-1
          value: 6px
          important: false
        - property: --kk-motion-stack-offset-2
          value: 12px
          important: false
        - property: --kk-motion-spinner
          value: 900ms
          important: false
        - property: --kk-motion-shimmer
          value: 1100ms
          important: false
        - property: --kk-motion-content-fade
          value: 150ms
          important: false
        - property: --kk-motion-locate-scroll
          value: 300ms
          important: false
        - property: --kk-motion-reduced-cap
          value: 100ms
          important: false
        - property: --kk-image-scratch-opacity
          value: "0.55"
          important: false
        - property: --kk-image-editor-max-width
          value: 1280px
          important: false
        - property: --kk-image-editor-desktop-width
          value: var(--kk-dimension-816)
          important: false
        - property: --kk-image-editor-desktop-preview-height
          value: |-
            var(
                --kk-dimension-432
              )
          important: false
        - property: --kk-image-editor-selection-tool-space
          value: |-
            var(
                --kk-dimension-64
              )
          important: false
        - property: --kk-image-editor-min-stage
          value: 160px
          important: false
        - property: --kk-image-brush-slider-width
          value: 96px
          important: false
        - property: --kk-image-editor-input-max-height
          value: 120px
          important: false
        - property: --kk-image-annotation-label-width
          value: 200px
          important: false
        - property: --kk-image-annotation-label-text
          value: var(--kk-text-primary)
          important: false
        - property: --kk-image-model-width
          value: 240px
          important: false
        - property: --kk-image-region-input-width
          value: 280px
          important: false
        - property: --kk-image-lightbox-thumb-width
          value: 96px
          important: false
        - property: --kk-image-lightbox-thumb-height
          value: 64px
          important: false
        - property: --kk-mobile-image-cover-height
          value: var(--kk-dimension-180)
          important: false
        - property: --kk-mobile-image-tool-height
          value: var(--kk-dimension-64)
          important: false
        - property: --kk-image-operation-inset
          value: var(--kk-space-4)
          important: false
        - property: --kk-image-operation-padding
          value: var(--kk-space-5)
          important: false
        - property: --kk-image-operation-gap
          value: var(--kk-space-3)
          important: false
        - property: --kk-image-operation-control-gap
          value: var(--kk-space-2)
          important: false
        - property: --kk-image-operation-label-gap
          value: var(--kk-space-1)
          important: false
        - property: --kk-image-operation-title-size
          value: var(--kk-font-title)
          important: false
        - property: --kk-image-operation-title-line
          value: var(--kk-line-title)
          important: false
        - property: --kk-image-operation-label-size
          value: var(--kk-font-caption)
          important: false
    - selector: '[data-theme="light"]'
      atRules: []
      declarations:
        - property: --kk-canvas-add-menu-title-color
          value: var(--kk-text-primary)
          important: false
        - property: --kk-canvas-add-menu-icon-bg
          value: var(--kk-neutral-selected)
          important: false
        - property: --kk-canvas-add-menu-hover-bg
          value: var(--kk-neutral-selected)
          important: false
        - property: --kk-canvas-empty-surface
          value: var(--kk-bg-card)
          important: false
        - property: --kk-canvas-empty-border
          value: var(--kk-border-default)
          important: false
        - property: --kk-bg-app
          value: "#ebecee"
          important: false
        - property: --kk-bg-card
          value: "#ffffff"
          important: false
        - property: --kk-bg-elevated
          value: "#ffffff"
          important: false
        - property: --kk-bg-soft
          value: "#eaeaea"
          important: false
        - property: --kk-bg-surface
          value: "#f4f5f7"
          important: false
        - property: --kk-border-default
          value: "#c2c6ce"
          important: false
        - property: --kk-border-control
          value: "#777777"
          important: false
        - property: --kk-border-subtle
          value: "#dcdfe4"
          important: false
        - property: --kk-bg-input
          value: "#eef0f3"
          important: false
        - property: --kk-neutral-selected
          value: "#e0e0e0"
          important: false
        - property: --kk-control-surface-idle
          value: "#f7f7f7"
          important: false
        - property: --kk-recent-action-surface
          value: "#eaeaea"
          important: false
        - property: --kk-recent-live-foreground
          value: "#166443"
          important: false
        - property: --kk-control-surface-hover
          value: "#f2f2f2"
          important: false
        - property: --kk-control-surface-selected
          value: "#ededed"
          important: false
        - property: --kk-choice-selected-bg
          value: "#ededed"
          important: false
        - property: --kk-control-idle-bg
          value: transparent
          important: false
        - property: --kk-control-hover-bg
          value: |-
            color-mix(
                in srgb,
                var(--kk-text-primary) 4%,
                transparent
              )
          important: false
        - property: --kk-control-selected-bg
          value: var(--kk-neutral-selected)
          important: false
        - property: --kk-control-idle-fg
          value: var(--kk-text-secondary)
          important: false
        - property: --kk-control-selected-fg
          value: var(--kk-text-primary)
          important: false
        - property: --kk-text-primary
          value: "#252525"
          important: false
        - property: --kk-text-secondary
          value: "#626262"
          important: false
        - property: --kk-text-tertiary
          value: "#636363"
          important: false
        - property: --kk-text-disabled
          value: "#808080"
          important: false
        - property: --kk-control-bg
          value: "#eaeaea"
          important: false
        - property: --kk-ink-near-black
          value: "#0a0a0a"
          important: false
        - property: --kk-text-accent
          value: "#166443"
          important: false
        - property: --kk-text-danger
          value: "#aa263b"
          important: false
        - property: --kk-danger
          value: "#aa263b"
          important: false
        - property: --kk-success
          value: "#216947"
          important: false
        - property: --kk-warning
          value: "#704800"
          important: false
        - property: --kk-warning-bg
          value: "#fff2d7"
          important: false
        - property: --kk-on-accent
          value: "#0a0a0a"
          important: false
        - property: --kk-focus-ring
          value: "#555555"
          important: false
        - property: --kk-focus-ring-subtle
          value: rgba(0, 0, 0, 0.4)
          important: false
        - property: --kk-shadow-color
          value: rgba(0, 0, 0, 0.12)
          important: false
        - property: --kk-shadow-color-strong
          value: rgba(0, 0, 0, 0.2)
          important: false
        - property: --kk-overlay
          value: rgba(237, 237, 237, 0.72)
          important: false
        - property: --kk-button-primary-bg
          value: "#252525"
          important: false
        - property: --kk-button-primary-hover
          value: "#171717"
          important: false
        - property: --kk-button-primary-text
          value: "#f2f2f2"
          important: false
        - property: --kk-like-start
          value: "#aa263b"
          important: false
        - property: --kk-like-end
          value: "#8f1f37"
          important: false
        - property: --kk-star-start
          value: "#8a590c"
          important: false
        - property: --kk-star-end
          value: "#b66c1d"
          important: false
        - property: --kk-tag-character-bg
          value: "#8cc2ff"
          important: false
        - property: --kk-tag-character-text
          value: "#0a0a0a"
          important: false
        - property: --kk-tag-scene-bg
          value: "#cfc0fe"
          important: false
        - property: --kk-tag-scene-text
          value: "#0a0a0a"
          important: false
        - property: --kk-tag-costume-bg
          value: "#f4b7d2"
          important: false
        - property: --kk-tag-costume-text
          value: "#0a0a0a"
          important: false
        - property: --kk-tag-prop-bg
          value: "#f8c294"
          important: false
        - property: --kk-tag-prop-text
          value: "#0a0a0a"
          important: false
        - property: --kk-tag-custom-bg
          value: "#e0e0e0"
          important: false
        - property: --kk-tag-custom-text
          value: "#252525"
          important: false
    - selector: '[data-accent="blue"]'
      atRules: []
      declarations:
        - property: --kk-accent
          value: "#2f80ed"
          important: false
        - property: --kk-accent-hover
          value: "#4d9aff"
          important: false
        - property: --kk-accent-soft
          value: "#8cc2ff"
          important: false
        - property: --kk-on-accent
          value: "#0a0a0a"
          important: false
    - selector: '[data-accent="green"]'
      atRules: []
      declarations:
        - property: --kk-accent
          value: "#21a673"
          important: false
        - property: --kk-accent-hover
          value: "#2fbe86"
          important: false
        - property: --kk-accent-soft
          value: "#7fd6b2"
          important: false
        - property: --kk-on-accent
          value: "#0a0a0a"
          important: false
    - selector: '[data-accent="yellow"]'
      atRules: []
      declarations:
        - property: --kk-accent
          value: "#e6b96a"
          important: false
        - property: --kk-accent-hover
          value: "#f0c97e"
          important: false
        - property: --kk-accent-soft
          value: "#f3d9a8"
          important: false
        - property: --kk-on-accent
          value: "#0a0a0a"
          important: false
    - selector: '[data-accent="pink"]'
      atRules: []
      declarations:
        - property: --kk-accent
          value: "#e86fa4"
          important: false
        - property: --kk-accent-hover
          value: "#f08bb8"
          important: false
        - property: --kk-accent-soft
          value: "#f4b7d2"
          important: false
        - property: --kk-on-accent
          value: "#0a0a0a"
          important: false
    - selector: '[data-accent="orange"]'
      atRules: []
      declarations:
        - property: --kk-accent
          value: "#ee8b3a"
          important: false
        - property: --kk-accent-hover
          value: "#f5a05e"
          important: false
        - property: --kk-accent-soft
          value: "#f8c294"
          important: false
        - property: --kk-on-accent
          value: "#0a0a0a"
          important: false
    - selector: '[data-accent="purple"]'
      atRules: []
      declarations:
        - property: --kk-accent
          value: "#8b5cf6"
          important: false
        - property: --kk-accent-hover
          value: "#a78bfa"
          important: false
        - property: --kk-accent-soft
          value: "#cfc0fe"
          important: false
        - property: --kk-on-accent
          value: "#0a0a0a"
          important: false
    - selector: '[data-accent="white"]'
      atRules: []
      declarations:
        - property: --kk-accent
          value: "#ffffff"
          important: false
        - property: --kk-accent-hover
          value: "#e8e8e8"
          important: false
        - property: --kk-accent-soft
          value: "#dbdbdb"
          important: false
        - property: --kk-on-accent
          value: "#0a0a0a"
          important: false
    - selector: |-
        [data-accent="blue"],
        [data-accent="green"],
        [data-accent="yellow"],
        [data-accent="pink"],
        [data-accent="orange"],
        [data-accent="purple"],
        [data-accent="white"]
      atRules: []
      declarations:
        - property: --kk-text-accent
          value: var(--kk-accent-soft)
          important: false
    - selector: '[data-theme="light"][data-accent="blue"]'
      atRules: []
      declarations:
        - property: --kk-text-accent
          value: "#1458a5"
          important: false
    - selector: '[data-theme="light"][data-accent="green"]'
      atRules: []
      declarations:
        - property: --kk-text-accent
          value: "#166443"
          important: false
    - selector: '[data-theme="light"][data-accent="yellow"]'
      atRules: []
      declarations:
        - property: --kk-text-accent
          value: "#78510a"
          important: false
    - selector: '[data-theme="light"][data-accent="pink"]'
      atRules: []
      declarations:
        - property: --kk-text-accent
          value: "#a12659"
          important: false
    - selector: '[data-theme="light"][data-accent="orange"]'
      atRules: []
      declarations:
        - property: --kk-text-accent
          value: "#94420c"
          important: false
    - selector: '[data-theme="light"][data-accent="purple"]'
      atRules: []
      declarations:
        - property: --kk-text-accent
          value: "#6534b0"
          important: false
    - selector: '[data-theme="light"][data-accent="white"]'
      atRules: []
      declarations:
        - property: --kk-text-accent
          value: "#252525"
          important: false
    - selector: '[data-density="compact"]'
      atRules: []
      declarations:
        - property: --kk-control-h-sm
          value: 24px
          important: false
        - property: --kk-control-h-md
          value: 32px
          important: false
        - property: --kk-control-h-lg
          value: 40px
          important: false
        - property: --kk-control-h-xl
          value: 44px
          important: false
        - property: --kk-control-px-sm
          value: 8px
          important: false
        - property: --kk-control-px-md
          value: 8px
          important: false
        - property: --kk-control-px-lg
          value: 12px
          important: false
        - property: --kk-control-px-xl
          value: 12px
          important: false
        - property: --kk-layout-gutter-sm
          value: 16px
          important: false
        - property: --kk-layout-gutter-md
          value: 24px
          important: false
        - property: --kk-layout-gutter-lg
          value: 32px
          important: false
        - property: --kk-layout-gutter-xl
          value: 48px
          important: false
        - property: --kk-card-pad
          value: var(--kk-space-3)
          important: false
    - selector: :root
      atRules:
        - "@media (max-width: 767px)"
      declarations:
        - property: --kk-container-pad
          value: 16px
          important: false
    - selector: :root
      atRules:
        - "@media (min-width: 768px) and (max-width: 1199px)"
      declarations:
        - property: --kk-container-pad
          value: 24px
          important: false
    - selector: :root
      atRules:
        - "@media (min-width: 1200px)"
      declarations:
        - property: --kk-container-pad
          value: 40px
          important: false
  managedPaths:
    - - colors
      - primary
    - - colors
      - primary-hover
    - - colors
      - primary-soft
    - - colors
      - on-primary
    - - colors
      - background
    - - colors
      - surface
    - - colors
      - surface-container
    - - colors
      - surface-container-high
    - - colors
      - surface-variant
    - - colors
      - outline
    - - colors
      - outline-control
    - - colors
      - outline-variant
    - - colors
      - input
    - - colors
      - selected
    - - colors
      - on-surface
    - - colors
      - on-surface-variant
    - - colors
      - text-tertiary
    - - colors
      - text-accent
    - - colors
      - error
    - - colors
      - on-error
    - - colors
      - success
    - - colors
      - warning
    - - colors
      - focus
    - - colors
      - button-primary
    - - colors
      - button-primary-hover
    - - colors
      - on-button-primary
    - - colors
      - light-primary
    - - colors
      - light-primary-hover
    - - colors
      - light-primary-soft
    - - colors
      - light-on-primary
    - - colors
      - light-background
    - - colors
      - light-surface
    - - colors
      - light-surface-container
    - - colors
      - light-surface-container-high
    - - colors
      - light-surface-variant
    - - colors
      - light-outline
    - - colors
      - light-outline-control
    - - colors
      - light-outline-variant
    - - colors
      - light-input
    - - colors
      - light-selected
    - - colors
      - light-on-surface
    - - colors
      - light-on-surface-variant
    - - colors
      - light-text-tertiary
    - - colors
      - light-text-accent
    - - colors
      - light-error
    - - colors
      - light-on-error
    - - colors
      - light-success
    - - colors
      - light-warning
    - - colors
      - light-focus
    - - colors
      - light-button-primary
    - - colors
      - light-button-primary-hover
    - - colors
      - light-on-button-primary
    - - typography
      - caption
      - fontFamily
    - - typography
      - caption
      - fontSize
    - - typography
      - caption
      - lineHeight
    - - typography
      - caption
      - fontWeight
    - - typography
      - body
      - fontFamily
    - - typography
      - body
      - fontSize
    - - typography
      - body
      - lineHeight
    - - typography
      - body
      - fontWeight
    - - typography
      - body-strong
      - fontFamily
    - - typography
      - body-strong
      - fontSize
    - - typography
      - body-strong
      - lineHeight
    - - typography
      - body-strong
      - fontWeight
    - - typography
      - subtitle
      - fontFamily
    - - typography
      - subtitle
      - fontSize
    - - typography
      - subtitle
      - lineHeight
    - - typography
      - subtitle
      - fontWeight
    - - typography
      - title
      - fontFamily
    - - typography
      - title
      - fontSize
    - - typography
      - title
      - lineHeight
    - - typography
      - title
      - fontWeight
    - - typography
      - display
      - fontFamily
    - - typography
      - display
      - fontSize
    - - typography
      - display
      - lineHeight
    - - typography
      - display
      - fontWeight
    - - rounded
      - none
    - - rounded
      - xs
    - - rounded
      - sm
    - - rounded
      - segment
    - - rounded
      - control
    - - rounded
      - menu
    - - rounded
      - lg
    - - rounded
      - panel
    - - rounded
      - card
    - - rounded
      - full
    - - rounded
      - combo
    - - spacing
      - space-hair
    - - spacing
      - space-1
    - - spacing
      - space-2
    - - spacing
      - space-3
    - - spacing
      - space-4
    - - spacing
      - space-5
    - - spacing
      - space-6
    - - spacing
      - layout-gutter-sm
    - - spacing
      - layout-gutter-md
    - - spacing
      - layout-gutter-lg
    - - spacing
      - layout-gutter-xl
    - - spacing
      - container-pad
    - - spacing
      - control-px-sm
    - - spacing
      - control-px-md
    - - spacing
      - control-px-lg
    - - spacing
      - control-px-xl
    - - spacing
      - control-gap-sm
    - - spacing
      - control-gap-md
    - - spacing
      - control-gap-lg
    - - spacing
      - control-gap-xl
    - - components
      - button-primary
      - backgroundColor
    - - components
      - button-primary
      - textColor
    - - components
      - button-primary
      - rounded
    - - components
      - button-primary
      - height
    - - components
      - button-primary
      - typography
    - - components
      - button-primary-hover
      - backgroundColor
    - - components
      - button-primary-hover
      - textColor
    - - components
      - button-primary-hover
      - rounded
    - - components
      - button-primary-hover
      - height
    - - components
      - button-primary-hover
      - typography
    - - components
      - button-secondary
      - backgroundColor
    - - components
      - button-secondary
      - textColor
    - - components
      - button-secondary
      - rounded
    - - components
      - button-secondary
      - height
    - - components
      - button-secondary
      - typography
    - - components
      - input
      - backgroundColor
    - - components
      - input
      - textColor
    - - components
      - input
      - rounded
    - - components
      - input
      - height
    - - components
      - input
      - typography
    - - components
      - icon-button
      - textColor
    - - components
      - icon-button
      - rounded
    - - components
      - icon-button
      - height
    - - components
      - icon-button
      - padding
    - - components
      - light-button-primary
      - backgroundColor
    - - components
      - light-button-primary
      - textColor
    - - components
      - light-button-primary
      - rounded
    - - components
      - light-button-primary
      - height
    - - components
      - light-button-primary
      - typography
    - - components
      - light-button-primary-hover
      - backgroundColor
    - - components
      - light-button-primary-hover
      - textColor
    - - components
      - light-button-primary-hover
      - rounded
    - - components
      - light-button-primary-hover
      - height
    - - components
      - light-button-primary-hover
      - typography
    - - components
      - light-button-secondary
      - backgroundColor
    - - components
      - light-button-secondary
      - textColor
    - - components
      - light-button-secondary
      - rounded
    - - components
      - light-button-secondary
      - height
    - - components
      - light-button-secondary
      - typography
    - - components
      - light-input
      - backgroundColor
    - - components
      - light-input
      - textColor
    - - components
      - light-input
      - rounded
    - - components
      - light-input
      - height
    - - components
      - light-input
      - typography
    - - components
      - light-icon-button
      - textColor
    - - components
      - light-icon-button
      - rounded
    - - components
      - light-icon-button
      - height
    - - components
      - light-icon-button
      - padding
---

# KK Studio Design System

## Overview

This is the global design overview and portable token index for KK Studio.
[UI_INDEX](docs/UI_INDEX.md) routes each topic to its canonical specification;
this overview does not duplicate those rules or create a second runtime source.
The current user-designated Figma Design System and target pages are the design
source of truth. Complete design changes in Figma before changing local UI;
read the current design even when no Figma edit is needed. This document and
the linked local specifications are derived views, with source status and
conflict handling in [UI_INDEX](docs/UI_INDEX.md).
The [approved unified specification](docs/changes/2026-10-15-kk-unified/spec.md)
remains authoritative for settings, model selection, data, tasks, and platform scope.

The workbench keeps images, video, and the current task prominent. Navigation
uses a consistent content axis, compact spacing, and clear action hierarchy.
Desktop delivery comes first, Web follows its shared core, and native Mobile
belongs to its separate delivery task. Narrow browser evidence is responsive Web.

The current design source is [Figma / 01 · 设计规范](https://www.figma.com/design/ZiadpErDoFweCjG3uHjkM3/KK-Studio?node-id=91-2),
read on 2026-10-21. The seven Figma chapters map to local documents in UI_INDEX;
the prose below describes that design target. Runtime numeric values remain
registered in [tokens.css](src/styles/tokens.css). The YAML above represents
the existing implementation, including known font, type-scale, icon, and radius
differences listed in [DESIGN_TOKENS](docs/DESIGN_TOKENS.md#figma-目标与本地映射),
and must not be mistaken for a fully synchronized Figma export. The YAML is
is generated by `npm run design:sync`: portable roles plus a lossless declaration
projection with selectors, media scopes, importance, ownership paths, and source
SHA-256 of UTF-8 CSS with LF line endings, keeping Windows/Linux identity stable.
Human prose, unknown YAML, and comments survive synchronization. Edit
designs in Figma first, map them into CSS, then sync and review the diff.
This command does not read or update Figma. Runtime aliases remain compatibility
mappings, never a second numeric source. The [token index](docs/DESIGN_TOKENS.md)
identifies actual component roles and consumers.

The serialization format follows the [Google DESIGN.md alpha specification](https://github.com/google-labs-code/design.md/blob/9bf8eae67128b6cc55ad9bf86665767deb4c11cd/docs/spec.md);
it does not define KK Studio's visual design. Local design terminology and
documentation structure follow the Figma specification, adapted to this format.
The [Mobbin reference](https://getdesign.md/mobbin/design-md) is an independent
VoltAgent analysis of observable patterns, not an official Mobbin specification.
Its content hierarchy, control grouping, and spacing rhythm are inspiration;
its white surfaces and blue accent do not replace KK's approved semantic colors.
External prose is reference material, not permission to modify product behavior.

## Colors

Use the theme and state roles in [DESIGN-SYSTEM](docs/DESIGN-SYSTEM.md).
Dark is the default; light changes the same semantic roles. Default accent is
green, while explicitly saved accents and their preference identities persist.
Primary expresses hierarchy through a contrasting neutral surface. State and
selection use semantic accent roles rather than coloring every action green.

Figma `control/selected` (`1514:88998`) maps to
`--kk-choice-selected-bg` for persistent choice groups: dark `#333333`, light
`#ededed`. Ordinary action surfaces retain their existing role. Title tabs
(`940:24897`) use equal text color and weight, no fill, and one 24×2 rounded
indicator below the selected title. Contained button choices (`2538:48403`)
use a common container and a selected fill without a title indicator.

Default, hover, active/pressed, selected, disabled, and keyboard focus must
consume the same role family across all callers. Pair state color with text or
an icon; verify text and control contrast in both themes and each supported accent.
Registered values are the baseline; contrast findings require an explicit shared
source correction and review, never an undocumented preview-only palette.

## Typography

Current Pen `kk-font` is Noto Sans SC. This item migrates only the shared main-app
font family; existing size, weight, and line-height roles remain unchanged.

Historical reference: Figma Typography (`546:134`) recorded Source Han Sans CN VF
with Regular 400, Medium 500, and Bold 700. Caption is 12/16/400, body
16/24/400, emphasized body and subtitle 16/24/500, title 20/28/700, display
28/36/700, and showcase heading 40/48/700 (size/line-height/weight). Compact
button text is 12/16/500. These historical Text Styles are retained for comparison;
existing Inter and smaller body roles in the generated YAML are implementation
differences and remain unchanged here.
Visible UI text is at least 12px; follow the readable-label contract in
[UI_RULES](docs/UI_RULES.md).

Ordinary labels stay complete. At the container limit, long names may truncate
with a complete accessible name or title. Center icon and text as one group,
keep baselines aligned, and preserve wrapping for explanatory content. Icons
use [UiIcon](src/components/UiIcon.tsx) or existing Figma assets; glyph scale
and pointer target are distinct. Do not synthesize Chinese italics or use an
unregistered icon, text size, or weight to compensate for a layout problem.

## Layout

Read the current Figma target page, then map its structure to
[UI_ARCHETYPES](docs/UI_ARCHETYPES.md) and shared components. The existing five
templates describe available implementation choices, not a limit on Figma.
Keep a clear content axis and action hierarchy. Home, chat, canvas, project
library, asset library, editors, and every settings category share these rules;
a successful component preview does not prove those pages comply.

Settings reuse the compact shell and classified navigation roles in the
[token index](docs/DESIGN_TOKENS.md). Long content scrolls inside its own pane;
hidden forms do not determine shell width. Breakpoints change container width
and arrangement, preserving the same internal dimensions and controls. Continuous
resize must retain selection, drafts, parameters, open workflow context, and
valid focus; do not rebuild a second state tree at a breakpoint.

Figma Responsive Behavior (`597:67456`) uses phone at <=767px, tablet at
768–1200px, and desktop at >=1201px. Container padding changes independently:
16px through 767px, 24px at 768–1199px, and 40px from 1200px. Short-screen
behavior applies at height <=640px; do not merge the 1200/1201 thresholds.
Verify 390, 1099, and 1920 widths, 767/768 and 1199/1200/1201 boundaries,
intermediate resize, short viewport heights,
long labels, open menus, and panel overlap. Dialogs, popovers, and floating panels
fit the visual viewport, flip or constrain as needed, and scroll internally.
No action becomes unreachable after resize, zoom, or an on-screen keyboard.

## Elevation & Depth

Use registered surfaces, borders, shadows, and layer roles, with the interaction
ownership described in [UI_RULES](docs/UI_RULES.md). Canvas-world content, screen
editors, menus, floating collection panels, overlays, and dialogs have different
stacking duties; arbitrary page-local z-index values are not a substitute.

Figma Elevation & Depth (`546:184`) defines Flat, 1px Outlined, Floating with
0/8/24px black 16% shadow, and Modal with 0/16/48px black 24% shadow;
the modal overlay example is background at 72%.

Check clipping and actual pointer reachability when surfaces overlap. Escape
closes the top eligible layer and returns focus to a stable trigger. Modal focus
and covered/inert boundaries continue to protect the workspace. Outside-click
rules must not turn an internal drag into an accidental close.

## Shapes

Reuse registered capsule text actions, square rounded upload/IconButton targets,
and distinct radius roles: xs 4px, control 8px, menu 12px, lg 16px, panel/card
20px, and Full. Spacing roles are 4/8/12/16/24/40px; layout gutters are
20/32/48/64px. Inline text and icons pair at 12px or 16px; standalone tools
may use 16/20/24px. Standard text-icon buttons are 40px high with 16px/500 text,
24px line-height, 16px icon, 1.25px stroke, 8px gap, and 16px horizontal padding.
Touch targets are at least 44×44px. Other sizes come from the target Figma
component variant, not the legacy local closed size axis.

Shape, height, padding, and icon slots stay consistent through all control states.
Loading placeholders preserve target geometry. Reduced motion respects the
registered motion contract and user preference; animation must not delay semantic
state or replace a real completion/connection receipt.

## Components

Reuse [shared component contracts](docs/DESIGN-SYSTEM.md),
[SettingsControls](src/components/settings/SettingsControls.tsx),
[ComposerTextarea](src/components/ComposerTextarea.tsx), and existing dismissible
layers. Preserve IME, growing inputs, voice/permission/send grouping, attachments,
draft identity, credentials, provider identity, stored keys, and legacy links.

The approved model picker has three rows: channel (relay API, account login,
official API, local), search/filter, then model selection. Do not reintroduce a
provider drilldown. Card selection is single; main Agent is single with Codex as
the default, and chat model access follows its explicit authorization. Parameters
belong to the actual execution model and operation, appear only when supported,
use recommended defaults, and retain each model's draft on switching. See MODEL
in the [approved specification](docs/changes/2026-10-15-kk-unified/spec.md);
these requirements do not imply the corresponding product implementation is done.

Every visible control performs a real action or explains why it is unavailable.
Generation paths share [uiGovernance](src/domain/uiGovernance.ts) predicates.
Empty, loading, error, offline, cancellation, recovery, disabled, and selected
states remain legible and actionable. Asynchronous feedback follows real
persistence/runtime confirmation; never show saved, connected, or completed from
a click alone. Failure preserves drafts and recovery paths; unknown acceptance
must not silently resubmit a task or switch execution channels.

All controls support pointer and keyboard operation, complete accessible names,
correct pressed/checked/expanded/selected semantics, restrained visible keyboard
focus, and a readable disabled reason. Check default, hover, active, selected,
disabled, and focus for buttons, inputs, switches, tabs, cards, menus, and navigation.
For dialogs/popovers also check Escape, focus containment/return, scrolling,
visual viewport changes, and overlapping surfaces. Full interaction rules remain
in [UI_RULES](docs/UI_RULES.md), avoiding a second behavior authority here.

## Do's and Don'ts

- Read current Figma, local derived specifications, and shared callers first.
- Complete design edits in Figma, map them into tokens.css, then sync, check, lint, and review.
- Use the isolated [design preview workflow](docs/UI_SPEC.md#designmd-与独立预览) to inspect shared roles without reading or writing product storage.
- Verify themes, accents, density, long text, all control states, keyboard paths, and resizing.
- Preserve user/project/configuration identity and actual asynchronous feedback.
- Do not hand-edit generated roles, weaken checks, or create a preview-only palette.
- Do not turn external references, fixtures, static files, or passing builds into product acceptance.
- Do not infer REAL capability, native Mobile completion, or provider generation from this tool.

Acceptance still requires the actual source and loaded bundle, route/import chain,
same-state DOM and screenshots, and applicable Desktop/Web behavior under
[UI_SPEC](docs/UI_SPEC.md). Full-page UI optimization, real provider execution,
Desktop artifacts, hosted checks, and user acceptance need their own evidence.
