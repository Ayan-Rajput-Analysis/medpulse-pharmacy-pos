"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, PackagePlus, X } from "lucide-react";
import {
  formatPackBreakdown,
  formatRs,
  roundCurrency,
  type MedicineUpsertInput,
} from "@/lib/pos-engine";
import type { Medicine, MedicineCategory } from "@/types/pos";

export type MedicineSaveOutcome =
  | { ok: true }
  | { ok: false; error: string };

export interface MedicineFormDialogProps {
  open: boolean;
  medicine: Medicine | null;
  onClose: () => void;
  onSave: (
    input: MedicineUpsertInput,
    existingId?: string
  ) => Promise<MedicineSaveOutcome> | MedicineSaveOutcome;
}

const CATEGORIES: MedicineCategory[] = [
  "Tablet",
  "Syrup",
  "Injection",
  "Drops",
  "Cream",
  "Surgical",
];

function defaultDiscountEligibleForCategory(
  category: MedicineCategory
): boolean {
  return category !== "Injection" && category !== "Surgical";
}

function strictParseNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

interface InnerFormProps {
  medicine: Medicine | null;
  titleId: string;
  onClose: () => void;
  onSave: (
    input: MedicineUpsertInput,
    existingId?: string
  ) => Promise<MedicineSaveOutcome> | MedicineSaveOutcome;
}

function MedicineFormBody({
  medicine,
  titleId,
  onClose,
  onSave,
}: InnerFormProps) {
  const isEditing = medicine !== null;

  const [name, setName] = useState(medicine?.name ?? "");
  const [genericName, setGenericName] = useState(medicine?.genericName ?? "");
  const [category, setCategory] = useState<MedicineCategory>(
    medicine?.category ?? "Tablet"
  );
  const [unitsPerStripStr, setUnitsPerStripStr] = useState(
    String(medicine?.unitsPerStrip ?? 10)
  );
  const [stripsPerBoxStr, setStripsPerBoxStr] = useState(
    String(medicine?.stripsPerBox ?? 10)
  );
  const [unitPriceStr, setUnitPriceStr] = useState(
    medicine ? String(medicine.unitPrice) : ""
  );
  const [stripPriceStr, setStripPriceStr] = useState(
    medicine && medicine.unitsPerStrip > 1
      ? String(roundCurrency(medicine.unitPrice * medicine.unitsPerStrip))
      : ""
  );
  const [stockQtyStr, setStockQtyStr] = useState(
    String(medicine?.stockQuantity ?? 0)
  );
  const [minThresholdStr, setMinThresholdStr] = useState(
    String(medicine?.minStockThreshold ?? 15)
  );
  const [isDiscountEligible, setIsDiscountEligible] = useState(
    medicine?.isDiscountEligible ?? true
  );
  const [discountManuallyTouched, setDiscountManuallyTouched] = useState(
    isEditing
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const rawUnitsPerStrip = strictParseNumber(unitsPerStripStr);
  const parsedUnitsPerStrip =
    rawUnitsPerStrip !== null &&
    Number.isInteger(rawUnitsPerStrip) &&
    rawUnitsPerStrip >= 1
      ? rawUnitsPerStrip
      : 1;
  const rawStripsPerBox = strictParseNumber(stripsPerBoxStr);
  const parsedStripsPerBox =
    rawStripsPerBox !== null &&
    Number.isInteger(rawStripsPerBox) &&
    rawStripsPerBox >= 1
      ? rawStripsPerBox
      : 1;
  const rawUnitPrice = strictParseNumber(unitPriceStr);
  const parsedUnitPrice =
    rawUnitPrice !== null && rawUnitPrice > 0 ? rawUnitPrice : 0;
  const rawStockQty = strictParseNumber(stockQtyStr);
  const parsedStockQty =
    rawStockQty !== null && Number.isInteger(rawStockQty) && rawStockQty >= 0
      ? rawStockQty
      : 0;

  const handleCategoryChange = (nextCategory: MedicineCategory) => {
    setFormError(null);
    setCategory(nextCategory);
    if (!discountManuallyTouched) {
      setIsDiscountEligible(defaultDiscountEligibleForCategory(nextCategory));
    }
    if (!isEditing) {
      if (
        nextCategory === "Syrup" ||
        nextCategory === "Injection" ||
        nextCategory === "Drops" ||
        nextCategory === "Cream" ||
        nextCategory === "Surgical"
      ) {
        setUnitsPerStripStr("1");
        setStripPriceStr("");
      } else if (parsedUnitsPerStrip === 1) {
        setUnitsPerStripStr("10");
      }
    }
  };

  const handleUnitsPerStripChange = (raw: string) => {
    setFormError(null);
    setUnitsPerStripStr(raw);
    const nextUnits = strictParseNumber(raw);
    if (
      nextUnits !== null &&
      Number.isInteger(nextUnits) &&
      nextUnits > 1 &&
      parsedUnitPrice > 0
    ) {
      setStripPriceStr(String(roundCurrency(parsedUnitPrice * nextUnits)));
    } else if (
      nextUnits === null ||
      !Number.isInteger(nextUnits) ||
      nextUnits <= 1
    ) {
      setStripPriceStr("");
    }
  };

  const handleBasePriceChange = (raw: string) => {
    setFormError(null);
    setUnitPriceStr(raw);
    const nextBase = strictParseNumber(raw);
    if (nextBase !== null && nextBase > 0 && parsedUnitsPerStrip > 1) {
      setStripPriceStr(String(roundCurrency(nextBase * parsedUnitsPerStrip)));
    } else if (raw.trim() === "" || nextBase === null || nextBase <= 0) {
      setStripPriceStr("");
    }
  };

  const handleStripPriceChange = (raw: string) => {
    setFormError(null);
    setStripPriceStr(raw);
    const nextStrip = strictParseNumber(raw);
    if (nextStrip !== null && nextStrip > 0 && parsedUnitsPerStrip > 1) {
      setUnitPriceStr(String(roundCurrency(nextStrip / parsedUnitsPerStrip)));
    } else if (raw.trim() === "") {
      setUnitPriceStr("");
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    const cleanName = name.trim();
    const cleanGeneric = genericName.trim();
    const unitsPerStrip = strictParseNumber(unitsPerStripStr);
    const stripsPerBox = strictParseNumber(stripsPerBoxStr);
    const unitPrice = strictParseNumber(unitPriceStr);
    const stockQuantity = strictParseNumber(stockQtyStr);
    const minStockThreshold = strictParseNumber(minThresholdStr);

    if (!cleanName) {
      setFormError("Brand name is required.");
      return;
    }
    if (!cleanGeneric) {
      setFormError("Generic name is required.");
      return;
    }
    if (
      unitsPerStrip === null ||
      !Number.isInteger(unitsPerStrip) ||
      unitsPerStrip < 1 ||
      unitsPerStrip > 1000
    ) {
      setFormError(
        "Units per Tablet Pack must be a whole number between 1 and 1,000."
      );
      return;
    }
    if (
      stripsPerBox === null ||
      !Number.isInteger(stripsPerBox) ||
      stripsPerBox < 1 ||
      stripsPerBox > 1000
    ) {
      setFormError(
        "Tablet Packs per Full Box must be a whole number between 1 and 1,000."
      );
      return;
    }
    if (unitPrice === null || unitPrice <= 0 || unitPrice > 1_000_000) {
      setFormError(
        "Base unit price must be between Rs. 0.01 and Rs. 1,000,000."
      );
      return;
    }
    if (
      stockQuantity === null ||
      !Number.isInteger(stockQuantity) ||
      stockQuantity < 0 ||
      stockQuantity > 1_000_000
    ) {
      setFormError(
        "Stock quantity must be a whole number between 0 and 1,000,000."
      );
      return;
    }
    if (
      minStockThreshold === null ||
      !Number.isInteger(minStockThreshold) ||
      minStockThreshold < 0 ||
      minStockThreshold > 100_000
    ) {
      setFormError(
        "Minimum stock threshold must be a whole number between 0 and 100,000."
      );
      return;
    }

    setIsSaving(true);
    try {
      const outcome = await onSave(
        {
          name: cleanName,
          genericName: cleanGeneric,
          category,
          unitsPerStrip,
          stripsPerBox,
          unitPrice: roundCurrency(unitPrice),
          isDiscountEligible,
          stockQuantity,
          minStockThreshold,
        },
        medicine?.id
      );

      if (outcome && !outcome.ok) {
        setIsSaving(false);
        setFormError(outcome.error);
      }
    } catch {
      setIsSaving(false);
      setFormError("Unable to save medicine. Please check server connection.");
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => void handleSubmit(e)}
      className="glass-panel flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-[var(--radius-xl)]"
    >
      {/* Dialog Header */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-900/8 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]">
            <PackagePlus strokeWidth={1.85} className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id={titleId}
              className="text-[18px] font-bold tracking-[-0.015em] text-[var(--text-primary)]"
            >
              {isEditing ? `Edit ${medicine.name}` : "Add Medicine"}
            </h2>
            <p className="text-[13px] font-medium text-[var(--text-secondary)]">
              Base units stay strict integers across billing and stock.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          aria-label="Close medicine form"
          className="tactile-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-slate-900/10 bg-white/85 text-[var(--text-strong-muted)] hover:bg-white hover:text-[var(--text-primary)] disabled:opacity-50"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Body with Scroll Containment */}
      <div className="flex flex-col gap-4 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="med-name"
              className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
            >
              Brand Name
            </label>
            <input
              id="med-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFormError(null);
              }}
              placeholder="e.g. Brufen 400mg"
              className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3.5 text-base font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-[var(--shadow-beautiful-sm)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="med-generic"
              className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
            >
              Generic Name
            </label>
            <input
              id="med-generic"
              type="text"
              required
              value={genericName}
              onChange={(e) => {
                setGenericName(e.target.value);
                setFormError(null);
              }}
              placeholder="e.g. Ibuprofen"
              className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3.5 text-base font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-[var(--shadow-beautiful-sm)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
            />
          </div>
        </div>

        {/* Category + Multipliers */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="med-category"
              className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
            >
              Category
            </label>
            <select
              id="med-category"
              value={category}
              onChange={(e) =>
                handleCategoryChange(e.target.value as MedicineCategory)
              }
              className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3 text-base font-medium text-[var(--text-primary)] shadow-[var(--shadow-beautiful-sm)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="med-units-strip"
              className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
            >
              Units / Tablet Pack
            </label>
            <input
              id="med-units-strip"
              type="number"
              min={1}
              step={1}
              required
              value={unitsPerStripStr}
              onChange={(e) => handleUnitsPerStripChange(e.target.value)}
              className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3.5 text-base font-semibold tabular-nums text-[var(--text-primary)] shadow-[var(--shadow-beautiful-sm)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="med-strips-box"
              className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
            >
              Tablet Packs / Full Box
            </label>
            <input
              id="med-strips-box"
              type="number"
              min={1}
              step={1}
              required
              value={stripsPerBoxStr}
              onChange={(e) => {
                setStripsPerBoxStr(e.target.value);
                setFormError(null);
              }}
              className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3.5 text-base font-semibold tabular-nums text-[var(--text-primary)] shadow-[var(--shadow-beautiful-sm)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
            />
          </div>
        </div>

        {/* Base Unit Price + Optional Tablet Pack Price Converter */}
        <div className="segmented-track rounded-[16px] p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="med-unit-price"
                className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
              >
                Base Unit Price (Rs.)
              </label>
              <input
                id="med-unit-price"
                type="number"
                min={0.01}
                step="any"
                required
                value={unitPriceStr}
                onChange={(e) => handleBasePriceChange(e.target.value)}
                placeholder="e.g. 7"
                className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3.5 text-base font-semibold tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
              />
            </div>

            {parsedUnitsPerStrip > 1 ? (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="med-strip-price"
                  className="text-[13px] font-semibold text-[var(--accent-sky-text)]"
                >
                  Tablet Pack Price Helper ({parsedUnitsPerStrip}u, Rs.)
                </label>
                <input
                  id="med-strip-price"
                  type="number"
                  min={0.01}
                  step="any"
                  value={stripPriceStr}
                  onChange={(e) => handleStripPriceChange(e.target.value)}
                  placeholder="Enter pack price to auto-calc unit"
                  className="min-h-[44px] rounded-[12px] border border-[var(--accent-sky-border)] bg-white px-3.5 text-base font-semibold tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
                />
              </div>
            ) : (
              <div className="flex items-end pb-2 text-[13px] font-medium text-[var(--text-secondary)]">
                Single-unit item (sold per bottle, vial, tube, or unit).
              </div>
            )}
          </div>

          {parsedUnitPrice > 0 ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-3 tabular-nums text-[12px] font-semibold text-[var(--text-secondary)]">
              <span>1 Loose = {formatRs(parsedUnitPrice)}</span>
              {parsedUnitsPerStrip > 1 ? (
                <span>
                  1 Tablet Pack ({parsedUnitsPerStrip}u) ={" "}
                  {formatRs(parsedUnitPrice * parsedUnitsPerStrip)}
                </span>
              ) : null}
              {parsedStripsPerBox > 1 ? (
                <span>
                  1 Full Box ({parsedUnitsPerStrip * parsedStripsPerBox}u) ={" "}
                  {formatRs(
                    parsedUnitPrice * parsedUnitsPerStrip * parsedStripsPerBox
                  )}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Stock Qty + Min Threshold */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="med-stock-qty"
              className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
            >
              Stock Quantity (Integer Base Units)
            </label>
            <input
              id="med-stock-qty"
              type="number"
              min={0}
              step={1}
              required
              value={stockQtyStr}
              onChange={(e) => {
                setStockQtyStr(e.target.value);
                setFormError(null);
              }}
              className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3.5 text-base font-semibold tabular-nums text-[var(--text-primary)] shadow-[var(--shadow-beautiful-sm)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
            />
            <span className="tabular-nums text-[12px] font-medium text-[var(--text-secondary)]">
              Breakdown:{" "}
              {formatPackBreakdown(parsedStockQty, {
                unitsPerStrip: parsedUnitsPerStrip,
                stripsPerBox: parsedStripsPerBox,
              })}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="med-min-threshold"
              className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
            >
              Min Stock Alert Threshold
            </label>
            <input
              id="med-min-threshold"
              type="number"
              min={0}
              step={1}
              required
              value={minThresholdStr}
              onChange={(e) => {
                setMinThresholdStr(e.target.value);
                setFormError(null);
              }}
              className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3.5 text-base font-semibold tabular-nums text-[var(--text-primary)] shadow-[var(--shadow-beautiful-sm)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
            />
          </div>
        </div>

        {/* Discount Eligibility Toggle Switch */}
        <div className="segmented-track flex items-center justify-between gap-4 rounded-[16px] px-4 py-3.5">
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-[var(--text-primary)]">
              Discount Eligible
            </div>
            <div className="text-[12px] font-medium text-[var(--text-secondary)]">
              {isDiscountEligible
                ? "Global counter presets (10%, 12%, Custom) apply to this item."
                : "Fixed Net Rate — excluded from global counter discounts."}
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isDiscountEligible}
            aria-label="Toggle discount eligibility"
            onClick={() => {
              setDiscountManuallyTouched(true);
              setIsDiscountEligible((prev) => !prev);
            }}
            className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors ${
              isDiscountEligible
                ? "border-[var(--accent-emerald)] bg-[var(--accent-emerald)]"
                : "border-slate-900/15 bg-slate-200"
            }`}
          >
            <span
              className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                isDiscountEligible ? "translate-x-7" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {formError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-[12px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--status-rose-text)]"
          >
            <AlertTriangle strokeWidth={1.9} className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        ) : null}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-end gap-2.5 border-t border-slate-900/8 px-5 py-4 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          className="glass-pill tactile-press min-h-[44px] rounded-[12px] px-4 text-[14px] font-semibold text-[var(--text-strong-muted)] hover:bg-white hover:text-[var(--text-primary)] disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          aria-busy={isSaving}
          disabled={isSaving}
          className="tactile-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[var(--accent-emerald)] px-5 text-[14px] font-semibold text-white shadow-[var(--shadow-beautiful-sm)] hover:bg-[var(--accent-emerald-hover)] disabled:opacity-65"
        >
          {isSaving ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
          ) : (
            <Check strokeWidth={2} className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>
            {isSaving
              ? "Saving…"
              : isEditing
                ? "Save Changes"
                : "Add to Live Stock"}
          </span>
        </button>
      </div>
    </form>
  );
}

export function MedicineFormDialog({
  open,
  medicine,
  onClose,
  onSave,
}: MedicineFormDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerStartedOnBackdropRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute("closedby", "any");

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    pointerStartedOnBackdropRef.current = e.target === dialogRef.current;
  };

  const handleClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (
      pointerStartedOnBackdropRef.current &&
      e.target === dialogRef.current &&
      dialogRef.current?.open
    ) {
      onClose();
    }
    pointerStartedOnBackdropRef.current = false;
  };

  const handleNativeClose = () => {
    if (open) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onClose={handleNativeClose}
      className="medpulse-dialog w-full max-w-[620px]"
    >
      {open ? (
        <MedicineFormBody
          key={medicine?.id ?? "new-medicine"}
          medicine={medicine}
          titleId={titleId}
          onClose={onClose}
          onSave={onSave}
        />
      ) : null}
    </dialog>
  );
}
