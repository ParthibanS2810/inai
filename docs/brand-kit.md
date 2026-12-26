# Inai (இணை) — Brand Kit

**Connect · Sync · Pair** — Multi-workspace, self-hostable WhatsApp Business CRM.

## Brand Assets (`public/brand/`)

| Asset                       | Path                                                                              | Usage                                                                                        |
| --------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| App Icon (Squircle)         | [`public/brand/inai-icon.svg`](../public/brand/inai-icon.svg)                     | 512×512 Dark-Obsidian squircle icon with interlocking WhatsApp bubbles & Dual-Node Sync core |
| Transparent Mark            | [`public/brand/inai-mark.svg`](../public/brand/inai-mark.svg)                     | Container-free transparent vector symbol for headers, watermarks, and overlays               |
| Horizontal Wordmark (Dark)  | [`public/brand/inai-wordmark-dark.svg`](../public/brand/inai-wordmark-dark.svg)   | Dark backgrounds & GitHub dark mode                                                          |
| Horizontal Wordmark (Light) | [`public/brand/inai-wordmark-light.svg`](../public/brand/inai-wordmark-light.svg) | Light backgrounds & documentation                                                            |
| Stacked Lockup              | [`public/brand/inai-stacked.svg`](../public/brand/inai-stacked.svg)               | Splash screens, login cards, and hero headers (also mirrored at `public/logo.svg`)           |
| Monochrome Mark             | [`public/brand/inai-mono.svg`](../public/brand/inai-mono.svg)                     | Single-color `currentColor` mark for tray icons, CLI banners, and maskable icons             |
| Favicon                     | [`public/brand/favicon.svg`](../public/brand/favicon.svg)                         | Optically simplified 64×64 icon (installed at `src/app/icon.svg`)                            |
| Social Banner               | [`public/brand/inai-social-banner.svg`](../public/brand/inai-social-banner.svg)   | 1280×640 OpenGraph / GitHub social preview card                                              |
| Design Tokens               | [`public/brand/tokens.css`](../public/brand/tokens.css)                           | Official CSS custom properties imported by `src/app/globals.css`                             |

## Color System (`tokens.css`)

| Role                                   | Token                                                             | Value                                                            |
| -------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------- |
| **Background / Canvas**                | `--inai-bg` / `--inai-canvas`                                     | `#090D16` / `#060911`                                            |
| **Surface / Border**                   | `--inai-surface` / `--inai-border`                                | `#0F172A` / `#1E293B`                                            |
| **Emerald Channel (Inbound / Tamil)**  | `--inai-emerald-dark` / `--inai-emerald` / `--inai-emerald-light` | `#0A5C3B` / `#10B981` / `#34D399`                                |
| **Cyan / Azure Sync (Outbound / SSE)** | `--inai-azure` / `--inai-cyan` / `--inai-sky`                     | `#0284C7` / `#06B6D4` / `#38BDF8`                                |
| **Ink / Muted**                        | `--inai-ink-dark` / `--inai-ink-light` / `--inai-muted`           | `#091E36` / `#F8FAFC` / `#94A3B8`                                |
| **Sync Bridge Gradient**               | `--inai-gradient-bridge`                                          | `linear-gradient(135deg, #34D399 0%, #22D3EE 50%, #38BDF8 100%)` |
