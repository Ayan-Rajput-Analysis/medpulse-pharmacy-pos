"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Download,
  Edit3,
  Loader2,
  Minus,
  Monitor,
  Package,
  PackagePlus,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import Link from "next/link";
import { GlassSurface } from "@/components/layout/GlassSurface";
import {
  CapsuleStockMeter,
  MedicineStudioVisual,
} from "@/components/pos/MedicineAndPaymentVisuals";
import {
  CountUpCurrency,
  CountUpNumber,
  SpotlightCard,
} from "@/components/ui/react-bits";
import { downloadCsvFile, getTodayCsvDateStamp } from "@/lib/csv-export";
import {
  formatPackBreakdown,
  formatRs,
  getBaseUnitRateNoun,
  getStockStatus,
  getUnitMultiplier,
  type MedicineUpsertInput,
} from "@/lib/pos-engine";
import type { Medicine } from "@/types/pos";
import {
  MedicineFormDialog,
  type MedicineSaveOutcome,
} from "./MedicineFormDialog";
import { BulkStockImportDialog } from "./BulkStockImportDialog";

export type InventoryFilter =
  | "all"
  | "high"
  | "low"
  | "out"
  | "non-discountable";

export interface LiveStockWorkspaceProps {
  initialFilter?: InventoryFilter;
  medicines: Medicine[];
  todaySalesRs?: number;
  onRestock: (
    medicineId: string,
    deltaBaseUnits: number
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onSaveMedicine: (
    input: MedicineUpsertInput,
    existingId?: string
  ) => Promise<MedicineSaveOutcome>;
  onRemoveMedicine: (
    medicineId: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onOpenBillsTab?: () => void;
}

export function LiveStockWorkspace({
  initialFilter = "all",
  medicines,
  todaySalesRs = 0,
  onRestock,
  onSaveMedicine,
  onRemoveMedicine,
  onOpenBillsTab,
}: LiveStockWorkspaceProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] =
    useState<InventoryFilter>(initialFilter);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);

  const [customRestockId, setCustomRestockId] = useState<string | null>(null);
  const [customRestockQty, setCustomRestockQty] = useState<string>("20");
  const [customRestockError, setCustomRestockError] = useState<string | null>(
    null
  );
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [busyMedicineId, setBusyMedicineId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeMedicines = useMemo(
    () => medicines.filter((m) => m.isActive),
    [medicines]
  );

  const counts = useMemo(() => {
    let high = 0;
    let low = 0;
    let out = 0;
    let nonDiscountable = 0;
    let totalUnits = 0;

    for (const med of activeMedicines) {
      totalUnits += med.stockQuantity;
      const status = getStockStatus(med);
      if (status === "healthy") high += 1;
      if (status === "low") low += 1;
      if (status === "out") out += 1;
      if (!med.isDiscountEligible) nonDiscountable += 1;
    }

    return {
      all: activeMedicines.length,
      high,
      low,
      out,
      nonDiscountable,
      totalUnits,
    };
  }, [activeMedicines]);

  const filteredMedicines = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return activeMedicines.filter((med) => {
      if (activeFilter === "high" && getStockStatus(med) !== "healthy")
        return false;
      if (activeFilter === "low" && getStockStatus(med) !== "low") return false;
      if (activeFilter === "out" && getStockStatus(med) !== "out") return false;
      if (activeFilter === "non-discountable" && med.isDiscountEligible) {
        return false;
      }
      if (!query) return true;
      return (
        med.name.toLowerCase().includes(query) ||
        med.genericName.toLowerCase().includes(query) ||
        med.category.toLowerCase().includes(query)
      );
    });
  }, [activeMedicines, activeFilter, searchQuery]);

  const filterPills: Array<{
    id: InventoryFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "All Stock", count: counts.all },
    { id: "high", label: "High / Healthy Stock", count: counts.high },
    { id: "low", label: "Low Stock", count: counts.low },
    { id: "out", label: "Out of Stock", count: counts.out },
    {
      id: "non-discountable",
      label: "Net Rate",
      count: counts.nonDiscountable,
    },
  ];

  const handleOpenAdd = () => {
    setEditingMedicine(null);
    setDialogOpen(true);
  };

  const handleOpenEdit = (med: Medicine) => {
    setEditingMedicine(med);
    setDialogOpen(true);
  };

  const handleDialogSave = async (
    input: MedicineUpsertInput,
    existingId?: string
  ): Promise<MedicineSaveOutcome> => {
    setErrorMessage(null);
    const outcome = await onSaveMedicine(input, existingId);
    if (!outcome.ok) {
      return outcome;
    }
    setDialogOpen(false);
    setEditingMedicine(null);
    setStatusMessage(
      existingId
        ? `Updated ${input.name} in Live Stock.`
        : `Added ${input.name} (${input.stockQuantity} base units) to Live Stock.`
    );
    return { ok: true };
  };

  const handleQuickRestock = async (
    med: Medicine,
    delta: number,
    label: string
  ) => {
    setBusyMedicineId(med.id);
    setErrorMessage(null);
    const outcome = await onRestock(med.id, delta);
    setBusyMedicineId(null);

    if (!outcome.ok) {
      setErrorMessage(outcome.error);
      return;
    }

    const sign = delta > 0 ? `+${delta}` : `${delta}`;
    setStatusMessage(
      `${delta > 0 ? "Added to" : "Minused from"} ${med.name}: ${sign} units (${label}).`
    );
  };

  const handleCustomRestockSubmit = async (
    med: Medicine,
    direction: "add" | "minus" = "add"
  ) => {
    const trimmed = customRestockQty.trim();
    const qty = trimmed === "" ? NaN : Number(trimmed);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 1_000_000) {
      setCustomRestockError(
        "Enter a valid whole number between 1 and 1,000,000."
      );
      return;
    }

    const signedDelta = direction === "minus" ? -qty : qty;
    setBusyMedicineId(med.id);
    setErrorMessage(null);
    const outcome = await onRestock(med.id, signedDelta);
    setBusyMedicineId(null);

    if (!outcome.ok) {
      setCustomRestockError(outcome.error);
      return;
    }

    setCustomRestockId(null);
    setCustomRestockError(null);
    setStatusMessage(
      direction === "minus"
        ? `Minused −${qty} base units from ${med.name}.`
        : `Added +${qty} base units to ${med.name}.`
    );
  };

  const handleConfirmRemove = async (med: Medicine) => {
    setBusyMedicineId(med.id);
    setErrorMessage(null);
    const outcome = await onRemoveMedicine(med.id);
    setBusyMedicineId(null);

    if (!outcome.ok) {
      setErrorMessage(outcome.error);
      return;
    }

    setConfirmRemoveId(null);
    if (customRestockId === med.id) {
      setCustomRestockId(null);
      setCustomRestockError(null);
    }
    setStatusMessage(`Removed ${med.name} from active inventory.`);
  };

  const handleDownloadStockCsv = () => {
    const headers = [
      "Name",
      "Generic",
      "Category",
      "Stock Units",
      "Pack Breakdown",
      "Unit Price",
      "Min Threshold",
      "Status",
    ] as const;

    const rows = activeMedicines.map((med) => {
      const st = getStockStatus(med);
      const statusLabel =
        st === "out"
          ? "Out of Stock"
          : st === "low"
            ? "Low Stock"
            : "High / Healthy Stock";
      return [
        med.name,
        med.genericName,
        med.category,
        med.stockQuantity,
        formatPackBreakdown(med.stockQuantity, med),
        med.unitPrice,
        med.minStockThreshold,
        statusLabel,
      ];
    });

    downloadCsvFile(
      `medpulse-live-stock-${getTodayCsvDateStamp()}.csv`,
      headers,
      rows
    );
    setStatusMessage(
      `Downloaded live stock CSV backup (${activeMedicines.length} medicines).`
    );
  };

  return (
    <section
      aria-label="Owner Admin Live Stock workspace"
      className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 pb-10 pt-2"
    >
      {/* OWNER ADMIN 3-CARD BENTO COMMAND OVERVIEW (React Bits SpotlightCard + CountUp) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        {/* Bento 1: High / Healthy Stock Card */}
        <SpotlightCard
          onClick={() => setActiveFilter("high")}
          spotlightColor={
            activeFilter === "high"
              ? "rgba(255, 255, 255, 0.45)"
              : "rgba(22, 163, 74, 0.14)"
          }
          className={`flex cursor-pointer flex-col justify-between gap-3 rounded-[22px] p-4 transition-all ${
            activeFilter === "high"
              ? "volt-bento-card ring-2 ring-[#141519]"
              : "porcelain-card hover:border-[#141519]/25"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#141519]">
              <TrendingUp
                className={`h-4 w-4 ${
                  activeFilter === "high" ? "text-[#141519]" : "text-emerald-600"
                }`}
                aria-hidden="true"
              />
              <span>High / Healthy Stock</span>
            </span>
            <button
              type="button"
              aria-pressed={activeFilter === "high"}
              onClick={(e) => {
                e.stopPropagation();
                setActiveFilter("high");
              }}
              className={`rounded-full px-2.5 py-0.5 tabular-nums text-[11px] font-extrabold transition-colors ${
                activeFilter === "high"
                  ? "bg-[#141519] text-[#E4F774]"
                  : "bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
              }`}
            >
              {counts.high} High Stock
            </button>
          </div>
          <div className="flex items-baseline gap-1.5">
            <CountUpNumber
              value={counts.high}
              className="text-[30px] font-extrabold leading-none tracking-[-0.03em] text-[#141519]"
            />
            <span
              className={`tabular-nums text-[13px] font-semibold ${
                activeFilter === "high"
                  ? "text-[#141519]/80"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              / {counts.all} medicines healthy ·{" "}
              {counts.totalUnits.toLocaleString("en-PK")} units
            </span>
          </div>
          <CapsuleStockMeter
            current={counts.high}
            max={counts.all}
            segments={8}
            size="lg"
          />
        </SpotlightCard>

        {/* Bento 2: Low & Out of Stock Alert Card */}
        <SpotlightCard
          onClick={() => setActiveFilter("low")}
          spotlightColor={
            activeFilter === "low" || activeFilter === "out"
              ? "rgba(255, 255, 255, 0.45)"
              : "rgba(217, 119, 6, 0.16)"
          }
          className={`flex cursor-pointer flex-col justify-between gap-3 rounded-[22px] p-4 transition-all ${
            activeFilter === "low" || activeFilter === "out"
              ? "volt-bento-card ring-2 ring-[#141519]"
              : "porcelain-card hover:border-[#141519]/25"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#141519]">
              <AlertTriangle
                className={`h-4 w-4 ${
                  activeFilter === "low" || activeFilter === "out"
                    ? "text-[#141519]"
                    : "text-amber-600"
                }`}
                aria-hidden="true"
              />
              <span>Low &amp; Empty Stock</span>
            </span>
            <button
              type="button"
              aria-pressed={activeFilter === "low" || activeFilter === "out"}
              onClick={(e) => {
                e.stopPropagation();
                setActiveFilter(activeFilter === "low" ? "out" : "low");
              }}
              className={`rounded-full px-2.5 py-0.5 tabular-nums text-[11px] font-extrabold transition-colors ${
                activeFilter === "low" || activeFilter === "out"
                  ? "bg-[#141519] text-[#E4F774]"
                  : "bg-amber-100 text-amber-950 hover:bg-amber-200"
              }`}
            >
              {counts.low} Low · {counts.out} Out
            </button>
          </div>
          <div className="flex items-baseline gap-1.5">
            <CountUpNumber
              value={counts.low + counts.out}
              className="text-[30px] font-extrabold leading-none tracking-[-0.03em] text-[#141519]"
            />
            <span
              className={`text-[13px] font-bold ${
                activeFilter === "low" || activeFilter === "out"
                  ? "text-[#141519]/80"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              items need owner restock
            </span>
          </div>
          <CapsuleStockMeter
            current={counts.low + counts.out}
            max={Math.max(6, counts.all)}
            segments={8}
            size="lg"
          />
        </SpotlightCard>

        {/* Bento 3: Deep Obsidian Live Counter Sync & Quick Add Card (#141519) */}
        <SpotlightCard
          spotlightColor="rgba(228, 247, 116, 0.22)"
          className="obsidian-bento-card flex flex-col justify-between gap-3 rounded-[22px] p-4"
        >
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={onOpenBillsTab}
              className="text-left transition-opacity hover:opacity-90"
            >
              <div className="text-[14px] font-bold leading-snug text-white">
                Connected to Counter Desktop App
              </div>
              <p className="mt-0.5 tabular-nums text-[12px] font-medium text-white/75">
                Counter Sales Today:{" "}
                <strong className="underline decoration-[#E4F774]/60 underline-offset-2 text-[#E4F774]">
                  <CountUpCurrency amount={todaySalesRs} />
                </strong>
              </p>
            </button>
            <Sparkles
              className="h-4 w-4 shrink-0 text-[#E4F774]"
              aria-hidden="true"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenAdd}
              className="tactile-press inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-3 text-[12px] font-extrabold text-[#141519] hover:bg-[#E4F774]"
            >
              <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>+ Add Medicine</span>
            </button>
            <Link
              href="/desktop"
              className="tactile-press inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 text-[12px] font-bold text-[#E4F774] hover:bg-white/20"
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Counter POS</span>
            </Link>
          </div>
        </SpotlightCard>
      </div>

      {/* Top Architectural Glass Toolbar */}
      <GlassSurface variant="panel" padding="md" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#141519] text-[#E4F774]">
              <Package strokeWidth={1.85} className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                Owner Admin Inventory Control (Add &amp; Minus Stock)
              </h1>
              <p className="tabular-nums text-[13px] font-medium text-[var(--text-secondary)]">
                {counts.all} medicines · {counts.high} High Stock · {counts.low}{" "}
                Low Stock · {counts.out} Out of Stock
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBulkDialogOpen(true)}
              className="tactile-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#141519] bg-[#E4F774] px-4 text-[13px] font-extrabold text-[#141519] shadow-[var(--shadow-beautiful-sm)] hover:brightness-97"
            >
              <Sparkles
                strokeWidth={1.9}
                className="h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>Bulk Stock / Parchi</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadStockCsv}
              className="tactile-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-slate-900/12 bg-white px-4 text-[13px] font-bold text-[#141519] shadow-[var(--shadow-beautiful-sm)] hover:bg-[#E4F774]"
            >
              <Download
                strokeWidth={1.9}
                className="h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>Download Stock CSV</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAdd}
              className="tactile-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#141519] px-4 text-[14px] font-semibold text-white shadow-[var(--shadow-beautiful-sm)] hover:bg-[#272932]"
            >
              <PackagePlus
                strokeWidth={1.9}
                className="h-4 w-4 shrink-0 text-[#E4F774]"
                aria-hidden="true"
              />
              <span>Add New Medicine</span>
            </button>
          </div>
        </div>

        {/* Semantic Search + Filter Pills */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <search className="relative flex flex-1 items-center lg:max-w-md">
            <Search
              aria-hidden="true"
              strokeWidth={1.85}
              className="pointer-events-none absolute left-4 h-5 w-5 text-[var(--text-secondary)]"
            />
            <input
              type="search"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search inventory by medicine name or category"
              placeholder="Search live stock by medicine name…"
              className="min-h-[48px] w-full rounded-[12px] border border-slate-900/12 bg-white/95 pl-12 pr-12 text-base font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-[var(--shadow-beautiful-sm)] transition-colors focus:border-[var(--accent-sky)] focus:bg-white focus:outline-none sm:text-[15px]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear stock search"
                className="tactile-press absolute right-1.5 flex h-11 w-11 items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:bg-slate-900/5 hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </search>

          <div
            role="group"
            aria-label="Filter inventory status"
            className="flex flex-wrap items-center gap-2"
          >
            {filterPills.map((pill) => {
              const isSelected = activeFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setActiveFilter(pill.id)}
                  aria-pressed={isSelected}
                  className={`tactile-press inline-flex min-h-[44px] items-center gap-2 rounded-[12px] px-4 text-[14px] font-semibold ${
                    isSelected
                      ? "bg-[var(--accent-emerald)] text-white shadow-[var(--shadow-beautiful-sm)]"
                      : "glass-pill text-[var(--text-strong-muted)] hover:bg-white hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 tabular-nums text-[12px] font-bold ${
                      isSelected
                        ? "bg-white/20 text-white"
                        : "bg-slate-900/6 text-[var(--text-strong-muted)]"
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </GlassSurface>

      {/* Non-blocking Error / Status Feedback */}
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[18px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-4 py-3 text-[14px] font-semibold text-[var(--status-rose-text)]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle strokeWidth={1.9} className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Dismiss error message"
            className="tactile-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-[18px] border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-4 py-3 text-[14px] font-semibold text-[var(--accent-emerald-text)]"
        >
          <div className="flex items-center gap-2">
            <Check strokeWidth={2} className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss status message"
            className="tactile-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Inventory Cards List (Porcelain Elevation) */}
      {filteredMedicines.length === 0 ? (
        <GlassSurface
          variant="porcelain"
          padding="lg"
          className="flex flex-col items-center justify-center gap-3 py-14 text-center"
        >
          <Package
            strokeWidth={1.75}
            className="h-8 w-8 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <p className="text-[16px] font-semibold text-[var(--text-primary)]">
            No medicines match this inventory filter
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setActiveFilter("all");
            }}
            className="glass-pill tactile-press min-h-[44px] rounded-[12px] px-4 text-[14px] font-semibold text-[var(--accent-sky-text)] hover:bg-white"
          >
            Show all stock
          </button>
        </GlassSurface>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredMedicines.map((med) => {
            const status = getStockStatus(med);
            const stripUnits = getUnitMultiplier(med, "STRIP");
            const boxUnits = getUnitMultiplier(med, "BOX");
            const hasStrip = med.unitsPerStrip > 1;
            const hasBox = med.stripsPerBox > 1;
            const isCustomRestocking = customRestockId === med.id;
            const isConfirmingRemove = confirmRemoveId === med.id;
            const isBusy = busyMedicineId === med.id;
            const unitRateNoun = getBaseUnitRateNoun(med.category);

            return (
              <GlassSurface
                key={med.id}
                variant="porcelain"
                padding="md"
                as="article"
                className="flex flex-col justify-between gap-4"
              >
                {/* Top Row: Compact Category Icon + Name + Badges + Clear Stock Numbers */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <MedicineStudioVisual category={med.category} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
                          {med.name}
                        </h2>
                        <span className="rounded-full border border-slate-900/10 bg-slate-100/80 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-strong-muted)]">
                          {med.category}
                        </span>
                        {med.isDiscountEligible ? (
                          <span className="rounded-full border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-emerald-text)]">
                            Discountable
                          </span>
                        ) : (
                          <span className="rounded-full border border-slate-900/10 bg-slate-100/80 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                            Net Rate
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Stock Status & Base Units */}
                  <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                    {status === "out" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3 py-1 tabular-nums text-[12px] font-semibold text-[var(--status-rose-text)]">
                        <AlertTriangle
                          strokeWidth={1.9}
                          className="h-3.5 w-3.5 text-[var(--status-rose)]"
                          aria-hidden="true"
                        />
                        Out of Stock (0)
                      </span>
                    ) : status === "low" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] px-3 py-1 tabular-nums text-[12px] font-semibold text-[var(--status-amber-text)]">
                        <AlertTriangle
                          strokeWidth={1.9}
                          className="h-3.5 w-3.5 text-[var(--status-amber)]"
                          aria-hidden="true"
                        />
                        Low Stock · {med.stockQuantity} units
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-3 py-1 tabular-nums text-[12px] font-semibold text-[var(--accent-emerald-text)]">
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full bg-[var(--accent-emerald-bright)]"
                        />
                        High / Healthy Stock · {med.stockQuantity} units
                      </span>
                    )}

                    <div className="tabular-nums text-[13px] font-semibold text-[var(--text-primary)]">
                      {formatPackBreakdown(med.stockQuantity, med)}
                    </div>
                  </div>
                </div>

                {/* Middle Row: Recessed Pricing & Pack Multipliers */}
                <div className="segmented-track flex flex-wrap items-center justify-between gap-2 rounded-[12px] px-3.5 py-2.5 text-[13px]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums font-semibold text-[var(--text-primary)]">
                    <span>
                      {formatRs(med.unitPrice)} / {unitRateNoun}
                    </span>
                    {hasStrip ? (
                      <span className="text-[var(--text-strong-muted)]">
                        Tablet Pack ({stripUnits}u):{" "}
                        {formatRs(med.unitPrice * stripUnits)}
                      </span>
                    ) : null}
                    {hasBox ? (
                      <span className="text-[var(--text-strong-muted)]">
                        Full Box ({boxUnits}u):{" "}
                        {formatRs(med.unitPrice * boxUnits)}
                      </span>
                    ) : null}
                  </div>
                  <span className="tabular-nums text-[12px] font-medium text-[var(--text-secondary)]">
                    Min threshold: {med.minStockThreshold}
                  </span>
                </div>

                {/* Bottom Row: Owner Inventory Minus (−) & Inventory Add (+) + Edit + Remove */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/6 pt-3">
                  {/* Quick Add (+) & Minus (−) Inventory Controls */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* MINUS (−) STOCK BUTTONS FOR ADMIN */}
                    <button
                      type="button"
                      disabled={isBusy || med.stockQuantity <= 0}
                      onClick={() =>
                        void handleQuickRestock(med, -1, "−1 Loose Unit")
                      }
                      title="Minus 1 base unit from stock"
                      className="tactile-press inline-flex min-h-[40px] items-center gap-1 rounded-[11px] border border-rose-600/20 bg-rose-50 px-2.5 text-[12px] font-extrabold tabular-nums text-rose-900 hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus strokeWidth={2.2} className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>−1 Unit</span>
                    </button>

                    {hasStrip ? (
                      <button
                        type="button"
                        disabled={isBusy || med.stockQuantity <= 0}
                        onClick={() =>
                          void handleQuickRestock(
                            med,
                            -stripUnits,
                            `−1 Tablet Pack (−${stripUnits})`
                          )
                        }
                        title={`Minus 1 Tablet Pack (−${stripUnits} units) from stock`}
                        className="tactile-press inline-flex min-h-[40px] items-center gap-1 rounded-[11px] border border-rose-600/20 bg-rose-50 px-2.5 text-[12px] font-extrabold tabular-nums text-rose-900 hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus strokeWidth={2.2} className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>−1 Pack (−{stripUnits})</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy || med.stockQuantity <= 0}
                        onClick={() =>
                          void handleQuickRestock(med, -5, "−5 Units")
                        }
                        title="Minus 5 units from stock"
                        className="tactile-press inline-flex min-h-[40px] items-center gap-1 rounded-[11px] border border-rose-600/20 bg-rose-50 px-2.5 text-[12px] font-extrabold tabular-nums text-rose-900 hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus strokeWidth={2.2} className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>−5 Units</span>
                      </button>
                    )}

                    {/* ADD (+) STOCK BUTTONS FOR ADMIN */}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void handleQuickRestock(med, 1, "+1 Loose Unit")
                      }
                      title="Add 1 base unit to stock"
                      className="tactile-press inline-flex min-h-[40px] items-center gap-1 rounded-[11px] border border-emerald-700/20 bg-emerald-50 px-2.5 text-[12px] font-extrabold tabular-nums text-emerald-900 hover:bg-emerald-600 hover:text-white disabled:opacity-55"
                    >
                      <Plus strokeWidth={2.2} className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>+1 Unit</span>
                    </button>

                    {hasStrip ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleQuickRestock(
                            med,
                            stripUnits,
                            "1 Tablet Pack"
                          )
                        }
                        className="tactile-press inline-flex min-h-[40px] items-center gap-1 rounded-[11px] border border-[#141519] bg-[#141519] px-2.5 text-[12px] font-extrabold tabular-nums text-[#E4F774] hover:bg-[#272932] disabled:opacity-55"
                      >
                        {isBusy ? (
                          <Loader2
                            className="h-3.5 w-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Plus
                            strokeWidth={2.2}
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                        <span>+1 Pack (+{stripUnits})</span>
                      </button>
                    ) : null}

                    {hasBox ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleQuickRestock(med, boxUnits, "1 Full Box")
                        }
                        className="tactile-press inline-flex min-h-[40px] items-center gap-1 rounded-[11px] border border-slate-900/15 bg-white px-2.5 text-[12px] font-extrabold tabular-nums text-[#141519] hover:bg-[#E4F774] disabled:opacity-55"
                      >
                        <Plus
                          strokeWidth={2.2}
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>+1 Box (+{boxUnits})</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setCustomRestockId(isCustomRestocking ? null : med.id);
                        setCustomRestockQty("10");
                        setCustomRestockError(null);
                      }}
                      aria-expanded={isCustomRestocking}
                      className="tactile-press inline-flex min-h-[40px] items-center gap-1 rounded-[11px] border border-slate-900/12 bg-white px-2.5 text-[12px] font-bold text-[var(--text-strong-muted)] hover:bg-slate-100 hover:text-[var(--text-primary)] disabled:opacity-55"
                    >
                      <span>± Custom</span>
                    </button>
                  </div>

                  {/* Edit & Remove Controls */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleOpenEdit(med)}
                      className="tactile-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-slate-900/10 bg-white px-3.5 text-[13px] font-semibold text-[var(--text-strong-muted)] shadow-[var(--shadow-beautiful-sm)] hover:bg-slate-50 hover:text-[var(--text-primary)] disabled:opacity-55"
                    >
                      <Edit3 strokeWidth={1.85} className="h-4 w-4" aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    {isConfirmingRemove ? (
                      <div className="flex items-center gap-1 rounded-[14px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConfirmRemove(med)}
                          className="tactile-press min-h-[44px] rounded-[10px] bg-[var(--status-rose)] px-3 text-[12px] font-semibold text-white hover:opacity-95 disabled:opacity-55"
                        >
                          {isBusy ? "Removing…" : "Confirm Remove"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmRemoveId(null)}
                          className="tactile-press min-h-[44px] rounded-[10px] bg-white/95 px-2.5 text-[12px] font-semibold text-[var(--text-strong-muted)] hover:bg-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmRemoveId(med.id)}
                        aria-label={`Remove ${med.name}`}
                        className="tactile-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-slate-900/10 bg-white px-3 text-[13px] font-semibold text-[var(--text-secondary)] shadow-[var(--shadow-beautiful-sm)] hover:border-[var(--status-rose-border)] hover:bg-[var(--status-rose-bg)] hover:text-[var(--status-rose-text)] disabled:opacity-55"
                      >
                        <Trash2 strokeWidth={1.85} className="h-4 w-4" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Custom Add (+) or Minus (−) Stock Bar */}
                {isCustomRestocking ? (
                  <div className="flex flex-col gap-2 rounded-[14px] border border-slate-900/15 bg-slate-50/95 p-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor={`custom-restock-${med.id}`}
                        className="text-[13px] font-bold text-[#141519]"
                      >
                        Units to Add or Minus:
                      </label>
                      <input
                        id={`custom-restock-${med.id}`}
                        type="number"
                        min={1}
                        step={1}
                        value={customRestockQty}
                        aria-invalid={Boolean(customRestockError)}
                        onChange={(e) => {
                          setCustomRestockQty(e.target.value);
                          setCustomRestockError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleCustomRestockSubmit(med, "add");
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            setCustomRestockId(null);
                            setCustomRestockError(null);
                          }
                        }}
                        className="min-h-[40px] w-24 rounded-[10px] border border-slate-900/15 bg-white px-3 text-base font-extrabold tabular-nums text-[#141519] focus:border-[#141519] focus:outline-none sm:text-[14px]"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleCustomRestockSubmit(med, "add")
                        }
                        className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[#141519] px-3.5 text-[12px] font-extrabold text-[#E4F774] hover:bg-[#272932] disabled:opacity-55"
                      >
                        <Plus strokeWidth={2.2} className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>+ Add Stock</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || med.stockQuantity <= 0}
                        onClick={() =>
                          void handleCustomRestockSubmit(med, "minus")
                        }
                        className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-rose-600 px-3.5 text-[12px] font-extrabold text-white hover:bg-rose-700 disabled:opacity-45"
                      >
                        <Minus strokeWidth={2.2} className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>− Minus Stock</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomRestockId(null);
                          setCustomRestockError(null);
                        }}
                        aria-label="Cancel custom stock adjustment"
                        className="tactile-press ml-auto flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:bg-slate-200/70"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    {customRestockError ? (
                      <div
                        role="alert"
                        className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--status-rose-text)]"
                      >
                        <AlertTriangle
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{customRestockError}</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </GlassSurface>
            );
          })}
        </div>
      )}

      {/* Add / Edit Medicine Native Modal Dialog */}
      <MedicineFormDialog
        open={dialogOpen}
        medicine={editingMedicine}
        onClose={() => {
          setDialogOpen(false);
          setEditingMedicine(null);
        }}
        onSave={handleDialogSave}
      />

      <BulkStockImportDialog
        open={bulkDialogOpen}
        medicines={medicines}
        onClose={() => setBulkDialogOpen(false)}
        onSaveMedicine={onSaveMedicine}
        onBulkComplete={(msg) => setStatusMessage(msg)}
      />
    </section>
  );
}
