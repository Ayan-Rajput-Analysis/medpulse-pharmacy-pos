"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Edit3,
  Package,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { GlassSurface } from "@/components/layout/GlassSurface";
import {
  formatPackBreakdown,
  formatRs,
  getStockStatus,
  getUnitMultiplier,
  type MedicineUpsertInput,
} from "@/lib/pos-engine";
import type { Medicine } from "@/types/pos";
import { MedicineFormDialog } from "./MedicineFormDialog";

export type InventoryFilter = "all" | "low" | "out" | "non-discountable";

export interface LiveStockWorkspaceProps {
  medicines: Medicine[];
  onRestock: (medicineId: string, deltaBaseUnits: number) => void;
  onSaveMedicine: (input: MedicineUpsertInput, existingId?: string) => void;
  onRemoveMedicine: (medicineId: string) => void;
}

export function LiveStockWorkspace({
  medicines,
  onRestock,
  onSaveMedicine,
  onRemoveMedicine,
}: LiveStockWorkspaceProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<InventoryFilter>("all");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);

  const [customRestockId, setCustomRestockId] = useState<string | null>(null);
  const [customRestockQty, setCustomRestockQty] = useState<string>("20");
  const [customRestockError, setCustomRestockError] = useState<string | null>(
    null
  );
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const activeMedicines = useMemo(
    () => medicines.filter((m) => m.isActive),
    [medicines]
  );

  const counts = useMemo(() => {
    let low = 0;
    let out = 0;
    let nonDiscountable = 0;
    let totalUnits = 0;

    for (const med of activeMedicines) {
      totalUnits += med.stockQuantity;
      const status = getStockStatus(med);
      if (status === "low") low += 1;
      if (status === "out") out += 1;
      if (!med.isDiscountEligible) nonDiscountable += 1;
    }

    return {
      all: activeMedicines.length,
      low,
      out,
      nonDiscountable,
      totalUnits,
    };
  }, [activeMedicines]);

  const filteredMedicines = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return activeMedicines.filter((med) => {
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
    { id: "all", label: "All", count: counts.all },
    { id: "low", label: "Low Stock", count: counts.low },
    { id: "out", label: "Out of Stock", count: counts.out },
    {
      id: "non-discountable",
      label: "Non-Discountable",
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

  const handleDialogSave = (input: MedicineUpsertInput, existingId?: string) => {
    onSaveMedicine(input, existingId);
    setDialogOpen(false);
    setEditingMedicine(null);
    setStatusMessage(
      existingId
        ? `Updated ${input.name} in Live Stock.`
        : `Added ${input.name} (${input.stockQuantity} base units) to Live Stock.`
    );
  };

  const handleQuickRestock = (med: Medicine, delta: number, label: string) => {
    onRestock(med.id, delta);
    setStatusMessage(`Restocked ${med.name}: +${delta} units (${label}).`);
  };

  const handleCustomRestockSubmit = (med: Medicine) => {
    const trimmed = customRestockQty.trim();
    const qty = trimmed === "" ? NaN : Number(trimmed);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 1_000_000) {
      setCustomRestockError(
        "Enter a valid whole number between 1 and 1,000,000."
      );
      return;
    }
    onRestock(med.id, qty);
    setCustomRestockId(null);
    setCustomRestockError(null);
    setStatusMessage(`Restocked ${med.name}: +${qty} base units.`);
  };

  const handleConfirmRemove = (med: Medicine) => {
    onRemoveMedicine(med.id);
    setConfirmRemoveId(null);
    if (customRestockId === med.id) {
      setCustomRestockId(null);
      setCustomRestockError(null);
    }
    setStatusMessage(`Removed ${med.name} from active inventory.`);
  };

  return (
    <section
      aria-label="Live Stock workspace"
      className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 pb-10 pt-5 sm:px-6"
    >
      {/* Top Toolbar Card */}
      <GlassSurface variant="panel" padding="md" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]">
              <Package className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                Live Stock Inventory
              </h1>
              <p className="tabular-nums text-[13px] font-medium text-[var(--text-secondary)]">
                {counts.all} medicines · {counts.totalUnits.toLocaleString("en-PK")}{" "}
                base units in store
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--accent-emerald)] px-4 text-[14px] font-semibold text-white shadow-xs transition-colors hover:bg-[var(--accent-emerald-hover)]"
          >
            <PackagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Add Medicine</span>
          </button>
        </div>

        {/* Search + Filter Pills */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex flex-1 items-center lg:max-w-md">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-4 h-5 w-5 text-[var(--text-secondary)]"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search inventory by brand, generic name, or category"
              placeholder="Search live stock by name or generic..."
              className="min-h-[48px] w-full rounded-xl border border-slate-900/10 bg-white/85 pl-12 pr-12 text-[15px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-xs transition-colors focus:border-[var(--accent-sky)] focus:bg-white focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear stock search"
                className="absolute right-1.5 flex h-11 w-11 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-slate-900/5 hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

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
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition-colors ${
                    isSelected
                      ? "bg-[var(--accent-emerald)] text-white shadow-sm"
                      : "glass-pill text-[var(--text-strong-muted)] hover:bg-white/95 hover:text-[var(--text-primary)]"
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

      {/* Non-blocking Feedback Banner */}
      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-4 py-3 text-[14px] font-semibold text-[var(--accent-emerald-text)]"
        >
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss status message"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Inventory Cards List */}
      {filteredMedicines.length === 0 ? (
        <GlassSurface
          variant="card"
          padding="lg"
          className="flex flex-col items-center justify-center gap-3 py-14 text-center"
        >
          <Package className="h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="text-[16px] font-semibold text-[var(--text-primary)]">
            No medicines match this inventory filter
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setActiveFilter("all");
            }}
            className="glass-pill min-h-[44px] rounded-xl px-4 text-[14px] font-semibold text-[var(--accent-sky-text)] hover:bg-white"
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

            return (
              <GlassSurface
                key={med.id}
                variant="card"
                padding="md"
                as="article"
                className="flex flex-col justify-between gap-4"
              >
                {/* Top Row: Name + Badges + Stock Numbers */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
                        {med.name}
                      </h2>
                      <span className="rounded-full border border-slate-900/10 bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-strong-muted)]">
                        {med.category}
                      </span>
                      {med.isDiscountEligible ? (
                        <span className="rounded-full border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-emerald-text)]">
                          Discountable
                        </span>
                      ) : (
                        <span className="rounded-full border border-slate-900/10 bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                          Non-Discountable
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[14px] font-medium text-[var(--text-secondary)]">
                      {med.genericName}
                    </p>
                  </div>

                  {/* Stock Status & Base Units */}
                  <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                    {status === "out" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3 py-1 tabular-nums text-[12px] font-semibold text-[var(--status-rose-text)]">
                        <AlertTriangle
                          className="h-3.5 w-3.5 text-[var(--status-rose)]"
                          aria-hidden="true"
                        />
                        Out of Stock (0)
                      </span>
                    ) : status === "low" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] px-3 py-1 tabular-nums text-[12px] font-semibold text-[var(--status-amber-text)]">
                        <AlertTriangle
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
                        In Stock · {med.stockQuantity} units
                      </span>
                    )}

                    <div className="tabular-nums text-[13px] font-semibold text-[var(--text-primary)]">
                      {formatPackBreakdown(med.stockQuantity, med)}
                    </div>
                  </div>
                </div>

                {/* Middle Row: Pricing & Pack Multipliers */}
                <div className="glass-pill flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[13px]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums font-semibold text-[var(--text-primary)]">
                    <span>Unit: {formatRs(med.unitPrice)}</span>
                    {hasStrip ? (
                      <span className="text-[var(--text-strong-muted)]">
                        Patta ({stripUnits}u):{" "}
                        {formatRs(med.unitPrice * stripUnits)}
                      </span>
                    ) : null}
                    {hasBox ? (
                      <span className="text-[var(--text-strong-muted)]">
                        Dabbi ({boxUnits}u): {formatRs(med.unitPrice * boxUnits)}
                      </span>
                    ) : null}
                  </div>
                  <span className="tabular-nums text-[12px] font-medium text-[var(--text-secondary)]">
                    Min threshold: {med.minStockThreshold}
                  </span>
                </div>

                {/* Bottom Row: 1-Click Restock + Edit + Inline Remove */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/6 pt-3">
                  {/* Quick Restock Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    {hasStrip ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleQuickRestock(med, stripUnits, "1 Patta")
                        }
                        className="glass-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold tabular-nums text-[var(--accent-emerald-text)] transition-colors hover:bg-white"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>1 Patta (+{stripUnits})</span>
                      </button>
                    ) : null}

                    {hasBox ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleQuickRestock(med, boxUnits, "1 Dabbi")
                        }
                        className="glass-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold tabular-nums text-[var(--accent-emerald-text)] transition-colors hover:bg-white"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>1 Dabbi (+{boxUnits})</span>
                      </button>
                    ) : null}

                    {!hasStrip && !hasBox ? (
                      <button
                        type="button"
                        onClick={() => handleQuickRestock(med, 10, "10 units")}
                        className="glass-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold tabular-nums text-[var(--accent-emerald-text)] transition-colors hover:bg-white"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>10 Units</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => {
                        setCustomRestockId(isCustomRestocking ? null : med.id);
                        setCustomRestockQty("20");
                        setCustomRestockError(null);
                      }}
                      aria-expanded={isCustomRestocking}
                      className="glass-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-[var(--text-strong-muted)] transition-colors hover:bg-white hover:text-[var(--text-primary)]"
                    >
                      <span>+ Custom</span>
                    </button>
                  </div>

                  {/* Edit & Remove Controls */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(med)}
                      className="glass-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold text-[var(--text-strong-muted)] transition-colors hover:bg-white hover:text-[var(--text-primary)]"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    {isConfirmingRemove ? (
                      <div className="flex items-center gap-1.5 rounded-xl border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-1">
                        <button
                          type="button"
                          onClick={() => handleConfirmRemove(med)}
                          className="min-h-[44px] rounded-lg bg-[var(--status-rose)] px-3 text-[12px] font-semibold text-white hover:opacity-95"
                        >
                          Confirm Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(null)}
                          className="min-h-[44px] rounded-lg bg-white/90 px-2.5 text-[12px] font-semibold text-[var(--text-strong-muted)] hover:bg-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(med.id)}
                        aria-label={`Remove ${med.name}`}
                        className="glass-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--status-rose-bg)] hover:text-[var(--status-rose-text)]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Custom Restock Bar */}
                {isCustomRestocking ? (
                  <div className="flex flex-col gap-2 rounded-xl border border-[var(--accent-sky-border)] bg-white/85 p-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor={`custom-restock-${med.id}`}
                        className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
                      >
                        Add base units:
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
                            handleCustomRestockSubmit(med);
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            setCustomRestockId(null);
                            setCustomRestockError(null);
                          }
                        }}
                        className="min-h-[44px] w-24 rounded-lg border border-slate-900/15 bg-white px-3 tabular-nums text-[14px] font-semibold text-[var(--text-primary)] focus:border-[var(--accent-sky)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleCustomRestockSubmit(med)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[var(--accent-emerald)] px-3.5 text-[13px] font-semibold text-white hover:bg-[var(--accent-emerald-hover)]"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Add Stock</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomRestockId(null);
                          setCustomRestockError(null);
                        }}
                        aria-label="Cancel custom restock"
                        className="ml-auto flex h-11 w-11 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-slate-100"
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
    </section>
  );
}
