"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  ClipboardList,
  ExternalLink,
  Loader2,
  Lock,
  Minus,
  Monitor,
  Package,
  PackagePlus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Smartphone,
  TrendingUp,
  X,
} from "lucide-react";
import {
  MedicineFormDialog,
  type MedicineSaveOutcome,
} from "@/components/inventory/MedicineFormDialog";
import { BulkStockImportDialog } from "@/components/inventory/BulkStockImportDialog";
import {
  CapsuleStockMeter,
  MedicineStudioVisual,
  PaymentMethodBadgeIcon,
} from "@/components/pos/MedicineAndPaymentVisuals";
import type { BackendSyncStatus } from "@/lib/pos-api-client";
import {
  formatPackBreakdown,
  formatRs,
  getStockStatus,
  getUnitMultiplier,
  type MedicineUpsertInput,
} from "@/lib/pos-engine";
import type { Medicine, SaleRecord } from "@/types/pos";

export type MobileAdminTab = "all" | "low" | "high" | "bills";

export interface OwnerMobileAdminAppProps {
  medicines: Medicine[];
  sales: SaleRecord[];
  todaySalesRs: number;
  lowStockCount: number;
  syncStatus: BackendSyncStatus;
  fullScreen?: boolean;
  onLockAdmin?: () => void;
  onRestock: (
    medicineId: string,
    deltaBaseUnits: number
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onSaveMedicine: (
    input: MedicineUpsertInput,
    existingId?: string
  ) => Promise<MedicineSaveOutcome>;
  onReturnBill: (
    saleId: string
  ) => Promise<{ ok: true; invoiceNumber: string } | { ok: false; error: string }>;
  onPrintReceipt: (sale: SaleRecord) => void;
  onSwitchToWebView?: () => void;
}

export function OwnerMobileAdminApp({
  medicines,
  sales,
  todaySalesRs,
  syncStatus,
  fullScreen = false,
  onLockAdmin,
  onRestock,
  onSaveMedicine,
  onReturnBill,
  onPrintReceipt,
  onSwitchToWebView,
}: OwnerMobileAdminAppProps) {
  const [mobileTab, setMobileTab] = useState<MobileAdminTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [returningSaleId, setReturningSaleId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);

  const activeMedicines = useMemo(
    () => medicines.filter((m) => m.isActive),
    [medicines]
  );

  const stats = useMemo(() => {
    let high = 0;
    let low = 0;
    let out = 0;
    let totalUnits = 0;
    for (const med of activeMedicines) {
      totalUnits += med.stockQuantity;
      const st = getStockStatus(med);
      if (st === "healthy") high += 1;
      if (st === "low") low += 1;
      if (st === "out") out += 1;
    }
    return {
      all: activeMedicines.length,
      high,
      low,
      out,
      lowAndOut: low + out,
      totalUnits,
    };
  }, [activeMedicines]);

  const filteredMedicines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeMedicines.filter((med) => {
      const st = getStockStatus(med);
      if (mobileTab === "low" && st !== "low" && st !== "out") return false;
      if (mobileTab === "high" && st !== "healthy") return false;
      if (!q) return true;
      return (
        med.name.toLowerCase().includes(q) ||
        med.genericName.toLowerCase().includes(q) ||
        med.category.toLowerCase().includes(q)
      );
    });
  }, [activeMedicines, mobileTab, searchQuery]);

  const handleAdjustStock = async (
    med: Medicine,
    delta: number,
    label: string
  ) => {
    setBusyId(med.id);
    const res = await onRestock(med.id, delta);
    setBusyId(null);
    if (res.ok) {
      setToastMsg(
        `${med.name}: ${delta > 0 ? `+${delta}` : delta}u (${label}) → ${Math.max(0, med.stockQuantity + delta)}u`
      );
    } else {
      setToastMsg(res.error);
    }
  };

  return (
    <div
      className={
        fullScreen
          ? "flex min-h-dvh w-full flex-col items-center bg-[#141519]/95"
          : "flex flex-col items-center justify-center py-2"
      }
    >
      {/* Top Info Banner above Phone Frame (Preview mode only) */}
      {!fullScreen ? (
        <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#141519] px-3.5 py-1 text-[12px] font-extrabold text-[#E4F774]">
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Phase 3 · Store Owner Admin Mobile App (Live Synced)</span>
          </span>
          <Link
            href="/mobile"
            className="tactile-press inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-[#E4F774] px-3 text-[12px] font-extrabold text-[#141519] ring-1 ring-[#141519]/20 hover:brightness-95"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Full-Screen /mobile PWA</span>
          </Link>
          {onSwitchToWebView ? (
            <button
              type="button"
              onClick={onSwitchToWebView}
              className="tactile-press inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-slate-900/15 bg-white px-3 text-[12px] font-bold text-[#141519] hover:bg-[#E4F774]"
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Expand to Full Web View</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* SMARTPHONE SHELL (430px frame in Web Preview, edge-to-edge native PWA on /mobile) */}
      <div
        className={
          fullScreen
            ? "relative mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-[#F4F6F2] shadow-2xl"
            : "relative flex h-[790px] w-full max-w-[430px] flex-col overflow-hidden rounded-[42px] border-[8px] border-[#141519] bg-[#F4F6F2] shadow-2xl"
        }
      >
        {/* Top Mobile App Obsidian Status & Store Header */}
        <div
          className={`bg-[#141519] px-4 pb-3.5 pt-3 text-white ${
            fullScreen ? "sticky top-0 z-20" : ""
          }`}
        >
          {/* Dynamic Island / Status Bar */}
          <div className="mb-2.5 flex items-center justify-between gap-2 text-[11px] font-bold text-white/75">
            <div className="flex items-center gap-2">
              <span>MedPulse Owner App</span>
              {fullScreen ? (
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-white/20"
                >
                  <Monitor className="h-3 w-3" aria-hidden="true" />
                  <span>Web Admin</span>
                </Link>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              {onLockAdmin ? (
                <button
                  type="button"
                  onClick={onLockAdmin}
                  aria-label="Lock Admin"
                  title="Lock Owner Admin with PIN"
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-white/20"
                >
                  <Lock className="h-3 w-3 text-[#E4F774]" aria-hidden="true" />
                  <span>Lock</span>
                </button>
              ) : null}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-extrabold text-[#E4F774]">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    syncStatus === "live" ? "bg-[#E4F774]" : "bg-amber-400"
                  }`}
                />
                {syncStatus === "live" ? "LIVE COUNTER SYNC" : "OFFLINE CACHE"}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-extrabold tracking-tight text-white">
                Owner Stock &amp; Sales
              </h2>
              <p className="text-[11px] font-medium text-white/70">
                Real-time inventory from Counter Desktop PC
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBulkDialogOpen(true)}
                className="tactile-press inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#E4F774]/40 bg-white/10 px-2.5 text-[11px] font-extrabold text-[#E4F774] hover:bg-white/20"
              >
                <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Bulk Box</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingMedicine(null);
                  setDialogOpen(true);
                }}
                className="tactile-press inline-flex min-h-[36px] items-center gap-1 rounded-full bg-[#E4F774] px-3 text-[12px] font-extrabold text-[#141519]"
              >
                <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>+ Add Item</span>
              </button>
            </div>
          </div>

          {/* Mobile 3-Card Compact Bento Strip */}
          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              aria-pressed={mobileTab === "high"}
              onClick={() => setMobileTab("high")}
              className={`tactile-press flex flex-col rounded-[14px] p-2.5 text-left transition-all ${
                mobileTab === "high"
                  ? "bg-[#E4F774] text-[#141519] shadow-sm ring-2 ring-[#E4F774]/45"
                  : "bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              <span
                className={`text-[10px] font-extrabold uppercase ${
                  mobileTab === "high" ? "text-[#141519]" : "text-emerald-300"
                }`}
              >
                High Stock
              </span>
              <span
                className={`mt-0.5 tabular-nums text-[18px] font-extrabold ${
                  mobileTab === "high" ? "text-[#141519]" : "text-white"
                }`}
              >
                {stats.high}
              </span>
              <span
                className={`text-[10px] ${
                  mobileTab === "high"
                    ? "font-bold text-[#141519]/85"
                    : "text-white/65"
                }`}
              >
                Healthy items
              </span>
            </button>

            <button
              type="button"
              aria-pressed={mobileTab === "low"}
              onClick={() => setMobileTab("low")}
              className={`tactile-press flex flex-col rounded-[14px] p-2.5 text-left transition-all ${
                mobileTab === "low"
                  ? "bg-[#E4F774] text-[#141519] shadow-sm ring-2 ring-[#E4F774]/45"
                  : "bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              <span
                className={`text-[10px] font-extrabold uppercase ${
                  mobileTab === "low" ? "text-[#141519]" : "text-amber-300"
                }`}
              >
                Low / Out
              </span>
              <span
                className={`mt-0.5 tabular-nums text-[18px] font-extrabold ${
                  mobileTab === "low" ? "text-[#141519]" : "text-white"
                }`}
              >
                {stats.lowAndOut}
              </span>
              <span
                className={`text-[10px] ${
                  mobileTab === "low"
                    ? "font-bold text-[#141519]/85"
                    : "text-white/65"
                }`}
              >
                {stats.low} Low · {stats.out} Out
              </span>
            </button>

            <button
              type="button"
              aria-pressed={mobileTab === "bills"}
              onClick={() => setMobileTab("bills")}
              className={`tactile-press flex flex-col rounded-[14px] p-2.5 text-left transition-all ${
                mobileTab === "bills"
                  ? "bg-[#E4F774] text-[#141519] shadow-sm ring-2 ring-[#E4F774]/45"
                  : "bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              <span
                className={`text-[10px] font-extrabold uppercase ${
                  mobileTab === "bills" ? "text-[#141519]" : "text-[#E4F774]"
                }`}
              >
                Counter Sale
              </span>
              <span
                className={`mt-0.5 truncate tabular-nums text-[14px] font-extrabold ${
                  mobileTab === "bills" ? "text-[#141519]" : "text-white"
                }`}
              >
                {formatRs(todaySalesRs)}
              </span>
              <span
                className={`text-[10px] ${
                  mobileTab === "bills"
                    ? "font-bold text-[#141519]/85"
                    : "text-white/65"
                }`}
              >
                {sales.filter((s) => s.status !== "RETURNED").length} passed ·{" "}
                {sales.length} total
              </span>
            </button>
          </div>

          {/* Most Recent Bill Passed Live Ticker inside Mobile Header */}
          {sales.length > 0 ? (
            (() => {
              const latestSale =
                sales.find((s) => s.status !== "RETURNED") ?? sales[0];
              if (!latestSale) return null;
              return (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[12px] border border-white/12 bg-white/8 px-3 py-2 text-[11px]">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-extrabold text-[#E4F774]">
                      <span>Recent Bill: {latestSale.invoiceNumber}</span>
                      <span>·</span>
                      <span className="text-white">
                        {formatRs(latestSale.totalAmount)} (
                        {latestSale.paymentMethod})
                      </span>
                    </div>
                    <p className="truncate text-[10px] font-medium text-white/75">
                      {latestSale.items
                        .map(
                          (it) =>
                            `${it.medicineName} (${it.baseUnitsDeducted}u)`
                        )
                        .join(", ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onPrintReceipt(latestSale)}
                      className="tactile-press rounded-full bg-[#E4F774] px-2.5 py-1 text-[10px] font-extrabold text-[#141519]"
                    >
                      Slip
                    </button>
                    {mobileTab !== "bills" ? (
                      <button
                        type="button"
                        onClick={() => setMobileTab("bills")}
                        className="tactile-press rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-white/25"
                      >
                        All Bills
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })()
          ) : null}
        </div>

        {/* Toast Feedback inside Mobile Frame */}
        {toastMsg ? (
          <div className="flex items-center justify-between gap-2 bg-[#E4F774] px-3.5 py-2 text-[12px] font-extrabold text-[#141519]">
            <div className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{toastMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              aria-label="Close mobile notification"
              className="rounded-full p-0.5 hover:bg-black/10"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {/* Mobile Search Bar (When viewing Stock tabs) */}
        {mobileTab !== "bills" ? (
          <div className="border-b border-slate-900/8 bg-white px-3.5 py-2.5">
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search stock on mobile (e.g. Brufen)…"
                className="h-9 w-full rounded-full border border-slate-900/12 bg-[#F4F6F2] pl-9 pr-8 text-[13px] font-semibold text-[#141519] focus:border-[#141519] focus:bg-white focus:outline-none"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear mobile search"
                  className="absolute right-2 rounded-full p-1 text-[var(--text-secondary)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Scrollable Mobile Content Area */}
        <div className="mini-scrollbar flex-1 overflow-y-auto overscroll-contain p-3">
          {mobileTab === "bills" ? (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[13px] font-extrabold text-[#141519]">
                  Counter Bills &amp; Wapsi (Return)
                </span>
                <Link
                  href="/desktop"
                  className="text-[11px] font-extrabold text-blue-700 underline"
                >
                  Open Counter POS →
                </Link>
              </div>

              {sales.map((sale) => {
                const isReturned = sale.status === "RETURNED";
                const isReturning = returningSaleId === sale.id;
                const totalUnits = sale.items.reduce(
                  (acc, it) => acc + it.baseUnitsDeducted,
                  0
                );

                return (
                  <div
                    key={sale.id}
                    className={`porcelain-card flex flex-col gap-2 rounded-[16px] p-3 ${
                      isReturned ? "opacity-75" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[13px] font-extrabold text-[#141519]">
                          {sale.invoiceNumber}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#141519]">
                          <PaymentMethodBadgeIcon
                            method={sale.paymentMethod}
                            className="h-3 w-4"
                          />
                          <span>{sale.paymentMethod}</span>
                        </span>
                      </div>
                      <span className="tabular-nums text-[15px] font-extrabold text-[#141519]">
                        {formatRs(sale.totalAmount)}
                      </span>
                    </div>

                    <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                      {sale.items
                        .map(
                          (it) =>
                            `${it.medicineName} (${it.baseUnitsDeducted}u)`
                        )
                        .join(" · ")}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-900/6 pt-2">
                      {isReturned ? (
                        <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-950">
                          RETURNED (+{totalUnits}u Added Back)
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isReturning}
                          onClick={async () => {
                            setReturningSaleId(sale.id);
                            const res = await onReturnBill(sale.id);
                            setReturningSaleId(null);
                            if (res.ok) {
                              setToastMsg(
                                `${sale.invoiceNumber} Returned · +${totalUnits}u restored!`
                              );
                            }
                          }}
                          className="tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full bg-rose-600 px-3 text-[11px] font-extrabold text-white"
                        >
                          {isReturning ? (
                            <Loader2
                              className="h-3 w-3 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>Return Bill (+{totalUnits}u to Stock)</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onPrintReceipt(sale)}
                        className="tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#141519] px-3 text-[11px] font-bold text-[#E4F774]"
                      >
                        <Printer className="h-3 w-3" aria-hidden="true" />
                        <span>Slip</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredMedicines.map((med) => {
                const st = getStockStatus(med);
                const stripUnits = getUnitMultiplier(med, "STRIP");
                const boxUnits = getUnitMultiplier(med, "BOX");
                const isBusy = busyId === med.id;
                const fullBoxCap = Math.max(
                  med.minStockThreshold * 3,
                  med.unitsPerStrip * med.stripsPerBox
                );

                return (
                  <div
                    key={med.id}
                    className="porcelain-card flex flex-col gap-2.5 rounded-[18px] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <MedicineStudioVisual category={med.category} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h3 className="truncate text-[14px] font-extrabold text-[#141519]">
                              {med.name}
                            </h3>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#141519]">
                              {med.category}
                            </span>
                          </div>
                          <p className="truncate tabular-nums text-[11px] font-semibold text-[var(--text-secondary)]">
                            {formatRs(med.unitPrice)}/u
                            {stripUnits > 1
                              ? ` · Pack: ${formatRs(med.unitPrice * stripUnits)}`
                              : ""}
                            {boxUnits > 1
                              ? ` · Box: ${formatRs(med.unitPrice * boxUnits)}`
                              : ""}
                          </p>
                          <p className="tabular-nums text-[11px] font-bold text-[#141519]">
                            {formatPackBreakdown(med.stockQuantity, med)}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {st === "out" ? (
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-900">
                            Out (0)
                          </span>
                        ) : st === "low" ? (
                          <span className="rounded-full bg-[#E4F774] px-2.5 py-0.5 tabular-nums text-[11px] font-extrabold text-[#141519]">
                            Low · {med.stockQuantity}u
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 tabular-nums text-[11px] font-extrabold text-emerald-900">
                            High · {med.stockQuantity}u
                          </span>
                        )}
                        <CapsuleStockMeter
                          current={med.stockQuantity}
                          max={fullBoxCap}
                          segments={6}
                          status={st}
                          size="sm"
                        />
                      </div>
                    </div>

                    {/* Mobile 1-Tap Minus (−) and Add (+) Stock Row */}
                    <div className="flex items-center justify-between gap-1.5 border-t border-slate-900/6 pt-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy || med.stockQuantity <= 0}
                          onClick={() =>
                            void handleAdjustStock(med, -1, "−1 Unit")
                          }
                          className="tactile-press inline-flex h-8 items-center gap-0.5 rounded-lg border border-rose-600/20 bg-rose-50 px-2 text-[11px] font-extrabold text-rose-900 disabled:opacity-35"
                        >
                          <Minus className="h-3 w-3" aria-hidden="true" />
                          <span>1u</span>
                        </button>

                        {stripUnits > 1 ? (
                          <button
                            type="button"
                            disabled={isBusy || med.stockQuantity <= 0}
                            onClick={() =>
                              void handleAdjustStock(
                                med,
                                -stripUnits,
                                "−1 Pack"
                              )
                            }
                            className="tactile-press inline-flex h-8 items-center gap-0.5 rounded-lg border border-rose-600/20 bg-rose-50 px-2 text-[11px] font-extrabold text-rose-900 disabled:opacity-35"
                          >
                            <Minus className="h-3 w-3" aria-hidden="true" />
                            <span>{stripUnits}u</span>
                          </button>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleAdjustStock(med, 1, "+1 Unit")
                          }
                          className="tactile-press inline-flex h-8 items-center gap-0.5 rounded-lg border border-emerald-700/20 bg-emerald-50 px-2 text-[11px] font-extrabold text-emerald-900"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          <span>1u</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleAdjustStock(
                              med,
                              stripUnits > 1 ? stripUnits : 10,
                              stripUnits > 1 ? "+1 Pack" : "+10u"
                            )
                          }
                          className="tactile-press inline-flex h-8 items-center gap-0.5 rounded-lg bg-[#141519] px-2.5 text-[11px] font-extrabold text-[#E4F774]"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {stripUnits > 1
                              ? `Pack (+${stripUnits})`
                              : "+10u"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingMedicine(med);
                            setDialogOpen(true);
                          }}
                          className="tactile-press inline-flex h-8 items-center rounded-lg border border-slate-900/12 bg-white px-2.5 text-[11px] font-bold text-[#141519] hover:bg-[#E4F774]"
                        >
                          Edit / Price
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Mobile App Navigation Bar */}
        <nav
          aria-label="Owner Mobile App bottom navigation"
          className={`grid grid-cols-4 gap-1 border-t border-slate-900/10 bg-[#141519] px-2 py-2 text-white ${
            fullScreen ? "sticky bottom-0 z-20 pb-[max(0.5rem,env(safe-area-inset-bottom))]" : ""
          }`}
        >
          <button
            type="button"
            onClick={() => setMobileTab("all")}
            className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[10px] font-extrabold ${
              mobileTab === "all"
                ? "bg-[#E4F774] text-[#141519]"
                : "text-white/75"
            }`}
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            <span>All ({stats.all})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab("low")}
            className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[10px] font-extrabold ${
              mobileTab === "low"
                ? "bg-[#E4F774] text-[#141519]"
                : "text-white/75"
            }`}
          >
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>Low ({stats.lowAndOut})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab("high")}
            className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[10px] font-extrabold ${
              mobileTab === "high"
                ? "bg-[#E4F774] text-[#141519]"
                : "text-white/75"
            }`}
          >
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            <span>High ({stats.high})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab("bills")}
            className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[10px] font-extrabold ${
              mobileTab === "bills"
                ? "bg-[#E4F774] text-[#141519]"
                : "text-white/75"
            }`}
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>Bills ({sales.length})</span>
          </button>
        </nav>
      </div>

      <MedicineFormDialog
        open={dialogOpen}
        medicine={editingMedicine}
        onClose={() => {
          setDialogOpen(false);
          setEditingMedicine(null);
        }}
        onSave={async (input, existingId) => {
          const res = await onSaveMedicine(input, existingId);
          if (res.ok) {
            setDialogOpen(false);
            setEditingMedicine(null);
            setToastMsg(`Saved ${input.name} in Live Stock.`);
          }
          return res;
        }}
      />

      <BulkStockImportDialog
        open={bulkDialogOpen}
        medicines={medicines}
        onClose={() => setBulkDialogOpen(false)}
        onSaveMedicine={onSaveMedicine}
        onBulkComplete={(msg) => setToastMsg(msg)}
      />
    </div>
  );
}
