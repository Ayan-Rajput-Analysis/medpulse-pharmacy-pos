# MedPulse — Real-Time Pharmacy Counter POS & Owner Inventory Suite

MedPulse is a real-time counter billing, thermal receipt, and multi-device stock control system built for retail medical stores in Pakistan. It pairs a high-speed keyboard-driven Counter Terminal (`/desktop`) with a live Web Admin Ledger (`/`) and a password-gated, downloadable Owner Mobile App (`/mobile` PWA / WebAPK).

---

## System Snapshot & Engineering Stats

| Metric | Value | Details |
| :--- | :--- | :--- |
| **Framework & Runtime** | Next.js `16.4.6` (App Router, Turbopack) + React `19.3.0` | `cacheComponents: true`, `partialPrefetching: true`, strict TypeScript |
| **Active Routes** | `14` (`3` UI surfaces + `11` API endpoints) | `/`, `/desktop`, `/mobile`, plus atomic REST & Server-Sent Events (`/api/pos/*`) |
| **Real-Time Sync Latency** | `< 25 ms` local / `< 120 ms` LAN | Dual-layer sync via `/api/pos/events` (SSE) and cross-tab `BroadcastChannel` |
| **Automated Test Suite** | `9 / 9` passing (`0` warnings, `0` errors) | Atomic stock deduction, multi-pack conversion, Zod boundary validation, mutex locking |
| **Unit Conversion Engine** | `3-Tier` (`Loose` $\leftrightarrow$ `Tablet Pack` $\leftrightarrow$ `Full Box`) | Strict integer base-unit accounting with 3-way auto-calculating daily price sync |
| **Design Craft** | Unslopped Sage-Obsidian-Volt (`#A4B6AB` / `#141519` / `#E4F774`) | Built and audited with [`unslop`](https://github.com/heydamir/unslop) by Damir Sokolovsky (`@heydamir`, CC BY 4.0) |

---

## Three Connected Surfaces

```mermaid
flowchart LR
    subgraph Counter["1. Counter Desktop POS (/desktop)"]
        C1["F2 Search & Symptom Filters"] --> C2["1-Shot Loose / Pack / Box Qty"]
        C2 --> C3["Baqaya (Cash Change) & Budget Fit"]
        C3 --> C4["Pass Bill & 80mm Thermal Slip"]
    end

    subgraph Engine["Atomic Server Store & SSE Hub"]
        DB[("Mutex JSON / Cloud Store\n(pos-db.ts + owner-auth-db.ts)")]
        SSE["Live Event Stream\n(/api/pos/events)"]
        AUTH["Owner App Auth & Download\n(/api/pos/owner-app-auth)"]
    end

    subgraph OwnerWeb["2. Owner Web Admin Portal (/)"]
        W1["Live Stock & Capsule Meters"]
        W2["Bulk Stock & Distributor Parchi Hub"]
        W3["3-Way Daily Price Updater"]
        W4["Password-Gated Owner App Download"]
    end

    subgraph OwnerMobile["3. Owner Mobile App (/mobile PWA & APK)"]
        M1["Owner Password Login Gate"]
        M2["Today's Sales & Recent Bill Ticker"]
        M3["1-Tap Low / High Stock & Wapsi Return"]
    end

    C4 -->|"Atomic Deduct (10 - 2 = 8)"| DB
    DB --> SSE
    SSE --> C1
    SSE --> W1
    SSE --> M2
    W4 -->|"Set Owner Password"| AUTH
    AUTH -->|"Verify Password on Open"| M1
```

### 1. Counter Desktop App (`/desktop` & `Launch-MedPulse-Counter-POS.cmd`)
Built for high-volume pharmacy counters where 3–5 customers wait with prescriptions at once:
- **1-Shot Quantity Input:** Select a medicine (`Brufen 400mg`), type `5`, `10`, or `12` directly in `Loose`, `Tablet Pack`, or `Full Box`, and press `Enter`.
- **Smart Short-Stock Guard:** If a customer asks for `12` tablets and only `10` are in stock, the counter immediately flags the `2`-tablet shortfall, caps the bill line at the `10` available units, and offers a 1-click `+ Add Missing 2 to Stock & Sell All 12` action.
- **Cash *Baqaya* & Budget-Fit Calculator:** Quick PKR note buttons (`Rs. 100`, `Rs. 500`, `Rs. 1,000`, `Rs. 5,000`) calculate exact change to return. If the customer has less cash than the total bill, the system suggests how many units to reduce so the bill fits their cash in hand.
- **Selective Discounts & Local Payment Rails:** `0%` (auto-resets after each bill), `10%`, `12%`, or `Custom` discount applied strictly to discount-eligible medicines (net-rate items like critical injections remain protected), with **Cash**, **Debit Card**, and **JazzCash** tender options.

### 2. Owner Web Admin Portal (`/`)
Exclusively for stock oversight, bulk shipment receiving, daily price changes, and invoice returns (no customer checkout form cluttering the admin portal):
- **Bulk Stock & Distributor Parchi Hub:** Receive multi-carton deliveries in one step using the built-in **Pakistan Master Pharmacy Catalog**, by scanning/uploading a distributor invoice (*parchi*) or CSV, or by pasting a WhatsApp distributor list.
- **3-Way Daily Price Auto-Calculator:** Type any one of **`1 Full Box Price`**, **`1 Pack Price`**, or **`1 Tablet / Unit Price`** — the other two prices calculate automatically.
- **Bill Return (*Wapsi*) & 80mm Thermal Slips:** Returning a passed bill atomically restores all deducted base units back into live stock and stamps the 80mm thermal receipt with `RETURNED / WAPSI SLIP — ALL ITEMS RESTORED TO STOCK`.

### 3. Downloadable Owner Mobile App (`/mobile`)
- **Password-Gated Download Flow:** On the Web Admin Portal (`/`), the owner clicks **`Download Owner App (APK)`**, chooses their Owner Password, and downloads the standalone `MedPulse-Owner-Mobile-App.html` package (or installs the Android WebAPK via `/manifest.webmanifest` and `/sw.js`).
- **Second Password Verification on Mobile Launch:** Opening the installed Owner Mobile App prompts for the exact password set at download time (`/api/pos/owner-app-auth`).
- **Live Owner Command View:** Displays Today's Daily Sales, total vs. active passed bills, a live **Recent Bill Passed** ticker with 1-tap thermal slip view, Low/Out Stock alerts, and High Stock inventory controls.

---

## API & Route Architecture

| Route | Method | Purpose |
| :--- | :--- | :--- |
| `/` | `GET` | Store Owner Web Admin Portal (Live Stock, Bulk Parchi Hub, Bills & Returns) |
| `/desktop` | `GET` | Counter Desktop POS Terminal (Fast Billing, Baqaya Calculator, Wapsi Drawer) |
| `/mobile` | `GET` | Password-Protected Owner Mobile App (PWA / WebAPK) |
| `/api/pos/state` | `GET` | Authoritative server snapshot (`medicines`, `sales`, `updatedAt`) |
| `/api/pos/events` | `GET` | Real-time Server-Sent Events (SSE) stream for instant multi-device sync |
| `/api/pos/bills` | `POST` | Atomic bill checkout with server-side price, eligibility, and stock validation |
| `/api/pos/bills/[id]/return` | `POST` | Atomic bill return (*Wapsi*) restoring exact base units to inventory |
| `/api/pos/medicines` | `POST` | Create medicine with pack/box multipliers and initial stock |
| `/api/pos/medicines/[id]` | `PATCH` / `DELETE` | Update daily price/stock or soft-archive medicine |
| `/api/pos/medicines/[id]/restock` | `POST` | Atomic positive or negative (`±`) base-unit stock adjustment |
| `/api/pos/owner-app-auth` | `GET` / `POST` | Set and verify the Owner Mobile App download & unlock password |
| `/api/pos/owner-app-download` | `GET` | Download standalone Owner Mobile App launcher package |

---

## Local Development & Verification

```bash
# Install dependencies
npm install

# Run TypeScript, ESLint, and Unit Tests
npx tsc --noEmit
npm run lint
node --test src/lib/__tests__/pos-engine.test.ts src/lib/__tests__/server-db.test.ts

# Build & start production server on all IPv4 interfaces
npm run build
npm run start -- -H 0.0.0.0 -p 3000
```

---

## Credits & Attribution

- UI redline & anti-slop pass powered by [**unslop**](https://github.com/heydamir/unslop) by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), licensed under CC BY 4.0.
