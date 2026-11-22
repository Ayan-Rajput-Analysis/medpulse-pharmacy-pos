# MedPulse POS — Clinical Glassmorphism Design System

## 1. Visual Identity & Aesthetic Thesis

MedPulse POS is a counter-ready medical store billing and live inventory workspace designed for speed, zero visual clutter, and effortless legibility during peak pharmacy rush hours.

- **Aesthetic Direction:** **Clinical Glassmorphism** — translucent frosted surfaces suspended over a calm, airy ice-cyan and clinical-mint ambient canvas.
- **Core Principle:** Quiet precision. Frosted depth separates primary workflows (catalog vs. active bill) without heavy borders, dark-mode guesswork, or marketing chrome.
- **Strict Minimalism Mandate:**
  - **No** promotional banners, hero marketing copy, or walls of text.
  - **No** decorative ALL-CAPS eyebrow/kicker labels above headings.
  - **No** Unicode emojis as UI icons — use crisp SVG icons from `lucide-react` exclusively.
  - **No** busy patterns or low-contrast white-on-white typography.

---

## 2. Ambient Backdrop & Frosted Glass Surfaces

### Ambient Clinical Mesh Canvas
The root canvas stays calm and bright so translucent white surfaces separate cleanly through subtle luminance and specular edges:
- Base Canvas: `#F0F9FB`
- Ice Cyan Wash: `#EAF6FA` (top-left radial ambient bloom)
- Clinical Mint Wash: `#ECFDF5` (bottom-right radial ambient bloom)
- Airy Sky Wash: `#E0F2FE` (center-right soft highlight)

### Glass Surface Hierarchy

| Variant | Class | Surface Fill | Backdrop Filter | Border & Specular Highlight | Shadow | Usage |
|---|---|---|---|---|---|---|
| **Subtle** | `.glass-pill` | `rgba(255, 255, 255, 0.68)` | `blur(12px) saturate(145%)` | `1px solid rgba(255, 255, 255, 0.78)` | `0 4px 14px -6px rgba(15, 23, 42, 0.06)` | KPI chips, category filter pills, unit selectors, inactive tabs |
| **Card** | `.glass-card` | `rgba(255, 255, 255, 0.78)` | `blur(18px) saturate(160%)` | `1px solid rgba(255, 255, 255, 0.85)` + `inset 0 1px 0 rgba(255, 255, 255, 0.92)` | `0 12px 32px -12px rgba(15, 23, 42, 0.08)` | Medicine catalog cards, inventory summary cards, bill history rows |
| **Panel** | `.glass-panel` | `rgba(255, 255, 255, 0.86)` | `blur(22px) saturate(170%)` | `1px solid rgba(255, 255, 255, 0.92)` + `inset 0 1px 0 rgba(255, 255, 255, 0.96)` | `0 18px 40px -14px rgba(15, 23, 42, 0.11)` | Floating `AppHeader`, sticky Bill Drawer, checkout confirmation modals |

---

## 3. Color System & WCAG Contrast Tokens

Every text-on-glass pairing is engineered for **WCAG AA/AAA** legibility (targeting ≥7:1 for primary copy and tabular figures).

| Token | Hex / Value | Role | Contrast Notes |
|---|---|---|---|
| `--text-primary` | `#0F172A` | Medicine names, totals, headings, active labels | ~15.5:1 on frosted white glass (AAA) |
| `--text-secondary` | `#475569` | Generic names, pack details, timestamps | ~6.8:1 on frosted white glass (AA+/AAA large) |
| `--text-strong-muted` | `#334155` | Small table metadata, secondary badges | ~9.8:1 on frosted white glass (AAA) |
| `--text-muted` | `#526277` | Input placeholders, struck-through original prices | ~5.8:1 on `0.86` white surface (AA+) |
| `--accent-emerald` | `#0F766E` | Primary CTAs (`Pass Bill`, `Add`), active brand mark | `#FFFFFF` on `#0F766E` = 5.47:1 (AA) |
| `--accent-emerald-hover` | `#0D645D` | Hover state for primary emerald controls | `#FFFFFF` on `#0D645D` = 6.72:1 (AA+) |
| `--accent-emerald-bright` | `#059669` | Live indicator dot, healthy stock status accent | Paired with `#065F46` text in tinted mint pills |
| `--accent-sky` | `#0284C7` | Focus rings (`:focus-visible`), unit selection accent | Text links/labels use `#0369A1` (5.9:1 on white) |
| `--status-amber` | `#D97706` | Low-stock warning icon & indicator | Badge text `#92400E` on `rgba(254, 243, 199, 0.88)` |
| `--status-rose` | `#DC2626` | Out-of-stock / critical stock / void state ONLY | Badge text `#991B1B` on `rgba(254, 226, 226, 0.90)` |

### Semantic Status Rules
- **Healthy Stock (`stock > minThreshold`):** Neutral frosted pill or crisp emerald dot (`#059669`) + `#065F46` text.
- **Low Stock (`0 < stock <= minThreshold`):** Amber indicator (`#D97706`), amber tinted pill (`#92400E` text), explicit remaining unit count (`12 left`).
- **Out of Stock (`stock === 0`):** Rose indicator (`#DC2626`), rose tinted pill (`#991B1B` text), disabled `Add` action.
- Never convey stock state by color alone — always pair icon + numeric quantity or explicit status text (`In Stock`, `Low Stock`, `Out of Stock`).

---

## 4. Typography & Numeric Discipline

### Font Families
- **UI & Display (`--font-sans`):** `Plus Jakarta Sans` (`400`, `500`, `600`, `700`) — geometric clarity with open apertures for fast scanning of similar medicine names (`Amoxicillin` vs `Azithromycin`).
- **Technical Monospace (`--font-mono`):** `JetBrains Mono` (`400`, `500`, `600`) — strictly reserved for Invoice Numbers (`INV-2026-0042`), SKU/Batch codes, and keyboard shortcut badges (`F2`, `/`, `Ctrl+Enter`).

### Type Scale & Tabular Figures
- **Store Brand Title:** `1.25rem` (`20px`), `600`, `letter-spacing: -0.02em`
- **Section Headings (`Current Bill`, `Medicine Catalog`):** `1.125rem` (`18px`), `600`, `letter-spacing: -0.015em`
- **Medicine Card Titles:** `1rem`–`1.125rem` (`16px`–`18px`), `600`, `line-height: 1.35`
- **Body / Search / Controls:** `0.9375rem` (`15px`), `500`–`400`, `line-height: 1.5`
- **Secondary Generic Names / Pack Info:** `0.8125rem`–`0.875rem` (`13px`–`14px`), `500`
- **Checkout Grand Total:** `1.75rem`–`2rem` (`28px`–`32px`), `700`, `letter-spacing: -0.025em`
- **Mandatory Numeric Rule:** All currency amounts (`Rs.`), stock counts, unit multipliers, and discount percentages apply `font-variant-numeric: tabular-nums` (`.tabular-nums`).

---

## 5. Layout Architecture & Ergonomics

### Top Bar (`AppHeader`)
- Floating frosted glass header (`max-w-[1440px]`, `rounded-2xl`) positioned cleanly inside the viewport with generous outer padding (`16px`–`24px`).
- **Left:** Store Brand (`MedPulse` + crisp `Medical Store POS` subtitle) with an emerald medical cross/pulse Lucide badge.
- **Center:** 3-Tab Segmented Control (`Counter POS`, `Live Stock`, `Bills`), each tab `min-h-[44px]` with clear active elevation and `aria-current="page"` / `role="tab"` semantics.
- **Right:** Compact live KPI pills (`Today's Sales` in `Rs.` + `Low Stock` badge count) and `[Reset Demo]` action button (`min-h-[44px]`).

### Counter POS Two-Column Split (`~60% / ~40%`)
- **Desktop (`lg` ≥1024px):** CSS Grid `lg:grid-cols-[minmax(0,3fr)_minmax(360px,2fr)]` (`60%` catalog / `40%` sticky bill drawer, `gap-6`).
- **Left Column (~60% — Medicine Discovery):**
  1. Instant search bar (`min-h-[48px]`) with clear keyboard shortcut hint (`/`) and clear button.
  2. Horizontal scrollable category filter chips (`All`, `Tablet`, `Syrup`, `Injection`, `Drops`, `Cream`, `Surgical`) — each `min-h-[44px]`.
  3. 2-column responsive medicine card grid (`grid-cols-1 sm:grid-cols-2 gap-4`) with spacious padding (`p-4`–`p-5`), readable 16px–18px titles, unit toggle (`Loose`, `Strip`, `Box`), unit price in `Rs.`, stock pill, and single-click `Add` CTA (`min-h-[44px]`).
- **Right Column (~40% — Sticky Frosted Bill Drawer):**
  1. Header with current draft invoice ID (`JetBrains Mono`) and item count badge.
  2. Scrollable cart line list showing medicine name, sold unit badge (`STRIP` / `BOX` / `LOOSE`), `44×44px` stepper controls (`-` / `+`), selective discount eligibility indicator (`No Disc.` vs `10%`), and line net total.
  3. Selective Discount Preset Pills (`0%`, `10%`, `12%`, `Custom`) applying only to `isDiscountEligible` items unless manually overridden.
  4. Payment Method Selector (`Cash`, `Card`, `JazzCash / EasyPaisa`).
  5. Subtotal, Discount Savings, prominent `28px–32px` Grand Total (`Rs.`), and full-width Emerald `Pass Bill` CTA (`min-h-[48px]`).

### Accessibility & Touch Discipline
- **Hit Targets:** All interactive buttons, tabs, filter chips, steppers, and inputs maintain `min-height: 44px` (`min-w-[44px]` for icon buttons) and `>=8px` spacing (`gap-2`).
- **Focus Visibility:** `:focus-visible` uses a `2px solid #0284C7` ring with `2px` offset so keyboard navigation is unmistakable on frosted surfaces.
- **Motion:** Only GPU-composited properties (`transform`, `opacity`) with decelerating ease-out (`cubic-bezier(0.23, 1, 0.32, 1)`). Rapid counter-billing actions remain crisp (120ms–200ms); `@media (prefers-reduced-motion: reduce)` collapses travel immediately.

---

## 6. 80mm Thermal Receipt Print Rules (`#thermal-receipt-print`)

- Print styles hide the interactive POS shell (`body > *:not(#thermal-receipt-print)` or `.no-print`) and format `#thermal-receipt-print` cleanly at `80mm` roll width (`@page { size: 80mm auto; margin: 4mm; }`), using crisp `#000000` monochrome text on `#FFFFFF` with `tabular-nums` alignment and zero glass shadows or blurs.
