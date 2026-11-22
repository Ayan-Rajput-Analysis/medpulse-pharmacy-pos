# MedPulse POS — Clinical Glassmorphism Design System

## 1. Visual Identity & Aesthetic Thesis

MedPulse POS is an agency-crafted medical store counter billing and live inventory workspace engineered for high counter velocity, clean typography, and zero visual fatigue over an 8-hour shift.

- **Aesthetic Direction:** **Clinical Glassmorphism with Nested Porcelain Cards** — architectural frosted glass shells (`AppHeader`, `Current Bill` register, toolbars, modal dialogs) paired with crisp porcelain cards (`.porcelain-card`) over a serene ice-cyan and mint ambient backdrop.
- **Architectural Layering Principle:**
  - **Layer 1 (Architectural Frosted Glass `.glass-panel`):** Primary structural chrome (`AppHeader`, `Current Bill` register, filter toolbars, modal dialogs) uses translucent frosted glass (`blur(22px) saturate(165%)`), specular top edge highlights, and multi-stop neutral depth (`--shadow-beautiful-lg`).
  - **Layer 2 (Porcelain Content Tiles `.porcelain-card`):** Repeated interactive medicine catalog cards and inventory cards sit cleanly on solid porcelain surfaces (`rgba(255, 255, 255, 0.94)`) with crisp hairline borders and layered neutral elevation (`--shadow-beautiful-sm` / `--shadow-beautiful-md`), avoiding GPU blur clutter across grids.
  - **Layer 3 (Concentric Segmented Controls `.segmented-track`):** Unit switchers (`Loose` / `Patta` / `Dabbi`), nav tabs, and selective discount presets nest inner `10px`–`12px` controls cleanly inside matching `14px`–`18px` recessed tracks (`outer radius = inner radius + padding`).

---

## 2. Color System & WCAG Contrast Tokens

Every text pair targets **WCAG AA/AAA** legibility with semantic restraint:

| Token | Value | Role | Contrast Notes |
|---|---|---|---|
| `--text-primary` | `#0B1424` | Medicine names, totals, headings, active labels | >15:1 on porcelain / frosted glass |
| `--text-secondary` | `#475569` | Generic names, pack details, timestamps | ~7.0:1 on porcelain surface |
| `--text-strong-muted` | `#2D3B4F` | Metadata, table labels, secondary chips | ~11.0:1 on white surface |
| `--text-muted` | `#526277` | Input placeholders, struck-through original prices | ~5.8:1 (AA+) |
| `--accent-emerald` | `#0F766E` | Primary CTAs (`Pass Bill`, `Add`), brand mark | `#FFFFFF` on `#0F766E` = 5.47:1 (AA) |
| `--accent-emerald-hover` | `#0D645D` | Hover state for primary emerald controls | `#FFFFFF` on `#0D645D` = 6.72:1 (AA+) |
| `--accent-sky` | `#0284C7` | Focus rings (`:focus-visible`), unit selection accent | Text links/labels use `#0369A1` |
| `--status-amber` | `#D97706` | Low-stock warning badge (`<= threshold`) | Paired with text & icon (never color alone) |
| `--status-rose` | `#DC2626` | Out-of-stock / conflict alert / destructive actions | Paired with text & icon |

---

## 3. Typography & Numeric Discipline

- **UI & Display (`--font-sans`):** `Plus Jakarta Sans` (`400`, `500`, `600`, `700`) across headings, medicine cards, and controls.
- **Technical Monospace (`--font-mono`):** `JetBrains Mono` (`400`, `500`, `600`) reserved strictly for Invoice Numbers (`INV-2026-0003`) and keyboard shortcuts (`F2`, `/`, `F9 / Ctrl+Enter`).
- **Tabular Precision & Mobile Zoom Prevention:** All currency values (`Rs.`), stock counts, unit multipliers, and percentages apply `font-variant-numeric: tabular-nums`. Inputs render at `>= 16px` on mobile (`text-base sm:text-[15px]`) to prevent iOS Safari viewport auto-zoom.

---

## 4. Motion, Touch & Backend Architecture

- **Motion Discipline (`better-motion` + `modern-web-guidance`):**
  - High-frequency billing actions use brisk transitions (`150ms` `cubic-bezier(0.23, 1, 0.32, 1)`) and `.tactile-press` (`scale(0.96)` on pointer down).
  - Header active tab indicator uses a zero-bounce spring (`{ type: "spring", duration: 0.35, bounce: 0 }`) wrapped in `<MotionConfig reducedMotion="user">`.
  - Cart items use `AnimatePresence initial={false} mode="popLayout"` (`220ms` enter / `150ms` exit) with scroll containment (`overscroll-behavior: contain`).
  - Native top-layer `<dialog>` modals use `@starting-style` + `transition-behavior: allow-discrete` separated outside the `transition` shorthand, with `@media (prefers-reduced-motion: no-preference)` gating scale travel.
- **Full-Stack Persistence & Live Sync:**
  - Server-authoritative REST API (`/api/pos/state`, `/api/pos/bills`, `/api/pos/medicines`, `/api/pos/medicines/[id]/restock`, `/api/pos/reset`) validated by **Zod** schemas and serialized via an atomic file-backed store (`data/medpulse-db.json`).
  - Live **Server-Sent Events (`/api/pos/events`)** + `BroadcastChannel` keep counter terminals and Live Stock inventory synchronized across tabs and devices.
