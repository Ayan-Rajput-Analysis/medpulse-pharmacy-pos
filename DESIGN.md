# MedPulse Pharmacy Suite — Design & Architecture System (`DESIGN.md`)

## 1. Visual Identity & Aesthetic Direction: **Sage-Obsidian-Volt Bento Craft**
MedPulse uses a tactile, high-contrast medical command aesthetic inspired by modern workflow operating systems:
- **Outer Frame (`--sage-desk`)**: Serene clinical sage canvas (`#A4B6AB`) holding an architectural rounded Porcelain board (`medpulse-board-shell`).
- **Navigation Dock (`--obsidian-rail`)**: Matte deep charcoal vertical rail (`#141519`) with spring-physics active indicator (`layoutId`) and warm volt-lime (`#E4F774`) focus glyphs.
- **Content Cards (`porcelain-card`)**: Crisp white surfaces (`#FAFAFA` / `#FFFFFF`) with hairline `1px` borders (`rgba(20, 21, 25, 0.08)`), ambient `beautiful-shadows` elevation, and React Bits `SpotlightCard` pointer illumination.
- **High-Signal Emphasis**:
  - **Volt Lime (`#E4F774` on `#141519`)** for primary CTAs (`Desktop Counter App`, `Pass Bill`, `Unlock Admin`, alert banners).
  - **Obsidian Dark (`#141519` on `#FFFFFF`)** for selected states, Stock KPI bento cards, and active payment pills.
  - **Clinical Emerald (`#16A34A`), Sky (`#0284C7`), Rose (`#E11D48`), Amber (`#D97706`)** for instant Low Stock, Out of Stock, Healthy, Net Rate, and Returned (Wapsi) status legibility.

## 2. Typography, Numeric Precision & Internationalization Rules
- **Font Pairing**: Clean geometric UI sans (`Plus Jakarta Sans`) paired with `JetBrains Mono` for SKU codes, invoice numbers (`INV-YYYY-NNNN`), stock counts, and PKR currency totals.
- **Numeric Discipline**: `tabular-nums` on every stock count, rupee amount, and invoice metric so numbers align vertically and never jitter during React Bits `CountUp` updates.
- **Pure English Counter & Inventory Terminology**: Standardized across all screens (`Loose` = 1 unit, `Tablet Pack` = pack/strip multiplier, `Full Box` = master carton multiplier).

## 3. Multi-Surface 3-Screen Architecture (Real-Time Synced)
All 3 routes connect to a single server-backed pharmacy store (`data/medpulse-db.json` or `MEDPULSE_DATA_FILE`) via REST endpoints (`/api/pos/*`) and live **Server-Sent Events (`/api/pos/events`)** + cross-tab `BroadcastChannel`:

1. **`/` — Store Owner Web Admin Portal**
   - Strictly an owner control & monitoring hub (no customer billing/checkout form on web).
   - **Live Stock Workspace**: 3 Spotlight Bento KPIs (`High / Healthy Stock`, `Low Stock`, `Out of Stock` with animated `CountUp` + capsule meters), category/status pills, inline stock adjustments (`+10u`, `+Pack`, `+Box`, custom restock, remove), Add/Edit medicine modal, and 1-click **`Download Stock CSV`** backup.
   - **Bills & Thermal Receipts Workspace**: 3 Spotlight KPIs (`Today's Sales`, `Bills Passed`, `Discounts Saved`), search by invoice/medicine/payment, 1-click **`Download Bills CSV`**, full **`Return Bill (Wapsi)`** flow restoring exact base units to stock, and 80mm thermal slip preview (`RETURNED / WAPSI SLIP` stamp when returned).
   - **Mobile Sync & Owner PIN Lock**: **`Connect Phone (/mobile)`** modal displays exact Shop Wi-Fi LAN URLs from `/api/pos/network-info` and allows changing the optional 4-digit Owner PIN (default `1234`); **`Lock Admin`** protects owner surfaces while leaving the counter terminal open.

2. **`/desktop` — Phase 2 Counter Desktop POS**
   - Unconditional staff counter billing station optimized for speed & low-literacy friendliness.
   - Keyboard-first search (`/`, `Up`/`Down`, `Enter`, direct quantity typing into Loose/Tablet Pack/Full Box fields with instant short-stock feedback), selective eligible-item discounts (`0%`, `10%`, `12%`, `Custom`), **Cash / Debit Card / JazzCash** payment tiles, 1-click **`Pass Bill & Open Slip`**, and quick **`Return Bill (Wapsi)`** drawer.

3. **`/mobile` — Installable Owner Mobile Admin PWA**
   - Full-screen mobile-first PWA (`public/manifest.webmanifest` + `public/icon.svg`, `id: "/mobile"`) installable onto Android/iOS home screens over local Wi-Fi, plus embedded phone preview inside `/`.
   - Protected by `AdminPinLockGate`, offering quick **Stock** adjust, **Add** new medicine, and **Bills** return/receipt views with bottom tab navigation.

## 4. Interactive Components & Motion Standards
- **React Bits UI (`src/components/ui/react-bits.tsx`)**: `SpotlightCard`, `CountUpNumber`, `CountUpCurrency`, and `LivePulseBadge` — GPU-friendly, zero-layout-shift, and gated by `useReducedMotion()` / `motion-reduce:hidden`.
- **Shadcn Registry Setup (`components.json`)**: Pre-wired with `@react-bits`, `@magicui`, `@aceternity`, and `@motion-primitives` registries for seamless component expansion.
- **Accessible Native Dialogs**: Modals implement HTML `<dialog closedby="any">` semantics alongside `Escape` handling and viewport-safe `dvh` sizing.
