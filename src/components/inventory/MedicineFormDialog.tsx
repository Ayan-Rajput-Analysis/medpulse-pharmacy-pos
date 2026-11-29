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
  const [category, setCategory] = useState<MedicineCategory>(
    medicine?.category ?? "Tablet"
  );
  const [unitsPerStripStr, setUnitsPerStripStr] = useState(
    String(
      medicine?.unitsPerStrip ??
        ((medicine?.category ?? "Tablet") === "Tablet" ? 10 : 1)
    )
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
  const [boxPriceStr, setBoxPriceStr] = useState(
    medicine && medicine.unitsPerStrip * medicine.stripsPerBox > 1
      ? String(
          roundCurrency(
            medicine.unitPrice * medicine.unitsPerStrip * medicine.stripsPerBox
          )
        )
      : ""
  );
  const [stockQtyStr, setStockQtyStr] = useState(
    String(medicine?.stockQuantity ?? 0)
  );
  const [stockBoxesHelperStr, setStockBoxesHelperStr] = useState(() => {
    if (!medicine) return "";
    const boxMult = medicine.unitsPerStrip * medicine.stripsPerBox;
    return boxMult > 1 ? String(Math.floor(medicine.stockQuantity / boxMult)) : "";
  });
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
  const parsedUnitsPerBox = parsedUnitsPerStrip * parsedStripsPerBox;
  const rawUnitPrice = strictParseNumber(unitPriceStr);
  const parsedUnitPrice =
    rawUnitPrice !== null && rawUnitPrice > 0 ? rawUnitPrice : 0;
  const rawStockQty = strictParseNumber(stockQtyStr);
  const parsedStockQty =
    rawStockQty !== null && Number.isInteger(rawStockQty) && rawStockQty >= 0
      ? rawStockQty
      : 0;

  const syncPriceHelpersFromUnit = (
    basePrice: number | null,
    uPerStrip: number,
    sPerBox: number
  ) => {
    const uPerBox = uPerStrip * sPerBox;
    if (basePrice !== null && basePrice > 0) {
      setStripPriceStr(
        uPerStrip > 1 ? String(roundCurrency(basePrice * uPerStrip)) : ""
      );
      setBoxPriceStr(
        uPerBox > 1 ? String(roundCurrency(basePrice * uPerBox)) : ""
      );
    } else {
      setStripPriceStr("");
      setBoxPriceStr("");
    }
  };

  const handleCategoryChange = (nextCategory: MedicineCategory) => {
    setFormError(null);
    setCategory(nextCategory);
    if (!discountManuallyTouched) {
      setIsDiscountEligible(defaultDiscountEligibleForCategory(nextCategory));
    }
    if (nextCategory !== "Tablet") {
      setUnitsPerStripStr("1");
      syncPriceHelpersFromUnit(
        parsedUnitPrice > 0 ? parsedUnitPrice : null,
        1,
        parsedStripsPerBox
      );
    } else if (parsedUnitsPerStrip === 1) {
      setUnitsPerStripStr("10");
      syncPriceHelpersFromUnit(
        parsedUnitPrice > 0 ? parsedUnitPrice : null,
        10,
        parsedStripsPerBox
      );
    }
  };

  const handleUnitsPerStripChange = (raw: string) => {
    setFormError(null);
    setUnitsPerStripStr(raw);
    const nextUnits = strictParseNumber(raw);
    const validUnits =
      nextUnits !== null && Number.isInteger(nextUnits) && nextUnits >= 1
        ? nextUnits
        : 1;
    syncPriceHelpersFromUnit(
      parsedUnitPrice > 0 ? parsedUnitPrice : null,
      validUnits,
      parsedStripsPerBox
    );
  };

  const handleStripsPerBoxChange = (raw: string) => {
    setFormError(null);
    setStripsPerBoxStr(raw);
    const nextStrips = strictParseNumber(raw);
    const validStrips =
      nextStrips !== null && Number.isInteger(nextStrips) && nextStrips >= 1
        ? nextStrips
        : 1;
    syncPriceHelpersFromUnit(
      parsedUnitPrice > 0 ? parsedUnitPrice : null,
      parsedUnitsPerStrip,
      validStrips
    );
  };

  const handleBasePriceChange = (raw: string) => {
    setFormError(null);
    setUnitPriceStr(raw);
    const nextBase = strictParseNumber(raw);
    syncPriceHelpersFromUnit(
      nextBase !== null && nextBase > 0 ? nextBase : null,
      parsedUnitsPerStrip,
      parsedStripsPerBox
    );
  };

  const handleStripPriceChange = (raw: string) => {
    setFormError(null);
    setStripPriceStr(raw);
    const nextStrip = strictParseNumber(raw);
    if (nextStrip !== null && nextStrip > 0 && parsedUnitsPerStrip > 1) {
      const nextBase = roundCurrency(nextStrip / parsedUnitsPerStrip);
      setUnitPriceStr(String(nextBase));
      setBoxPriceStr(
        parsedUnitsPerBox > 1
          ? String(roundCurrency(nextBase * parsedUnitsPerBox))
          : ""
      );
    } else if (raw.trim() === "") {
      setUnitPriceStr("");
      setBoxPriceStr("");
    }
  };

  const handleBoxPriceChange = (raw: string) => {
    setFormError(null);
    setBoxPriceStr(raw);
    const nextBox = strictParseNumber(raw);
    if (nextBox !== null && nextBox > 0 && parsedUnitsPerBox > 1) {
      const nextBase = roundCurrency(nextBox / parsedUnitsPerBox);
      setUnitPriceStr(String(nextBase));
      setStripPriceStr(
        parsedUnitsPerStrip > 1
          ? String(roundCurrency(nextBase * parsedUnitsPerStrip))
          : ""
      );
    } else if (raw.trim() === "") {
      setUnitPriceStr("");
      setStripPriceStr("");
    }
  };

  const handleStockBoxesHelperChange = (raw: string) => {
    setFormError(null);
    setStockBoxesHelperStr(raw);
    const nextBoxes = strictParseNumber(raw);
    if (nextBoxes !== null && Number.isInteger(nextBoxes) && nextBoxes >= 0) {
      setStockQtyStr(String(nextBoxes * parsedUnitsPerBox));
    }
  };

  const handleStockQtyChange = (raw: string) => {
    setFormError(null);
    setStockQtyStr(raw);
    const nextQty = strictParseNumber(raw);
    if (
      nextQty !== null &&
      Number.isInteger(nextQty) &&
      nextQty >= 0 &&
      parsedUnitsPerBox > 1
    ) {
      setStockBoxesHelperStr(String(Math.floor(nextQty / parsedUnitsPerBox)));
    } else if (raw.trim() === "") {
      setStockBoxesHelperStr("");
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    const cleanName = name.trim();
    const cleanGeneric = medicine?.genericName?.trim() || cleanName;
    const unitsPerStrip =
      category === "Tablet" ? strictParseNumber(unitsPerStripStr) : 1;
    const stripsPerBox = strictParseNumber(stripsPerBoxStr);
    const unitPrice = strictParseNumber(unitPriceStr);
    const stockQuantity = strictParseNumber(stockQtyStr);
    const minStockThreshold = strictParseNumber(minThresholdStr);

    if (!cleanName) {
      setFormError("Medicine name is required.");
      return;
    }
    if (
      unitsPerStrip === null ||
      !Number.isInteger(unitsPerStrip) ||
      unitsPerStrip < 1 ||
      unitsPerStrip > 1000
    ) {
      setFormError(
        "Tablets per Pack must be a whole number between 1 and 1,000."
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
        "Packs / Units per Full Box must be a whole number between 1 and 1,000."
      );
      return;
    }
    if (unitPrice === null || unitPrice <= 0 || unitPrice > 1_000_000) {
      setFormError("Price must be between Rs. 0.01 and Rs. 1,000,000.");
      return;
    }
    if (
      stockQuantity === null ||
      !Number.isInteger(stockQuantity) ||
      stockQuantity < 0 ||
      stockQuantity > 1_000_000
    ) {
      setFormError(
        "Total stock units must be a whole number between 0 and 1,000,000."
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
        "Low stock alert must be a whole number between 0 and 100,000."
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

  const singleUnitLabel =
    category === "Tablet"
      ? "1 Tablet"
      : category === "Syrup"
        ? "1 Bottle"
        : category === "Injection"
          ? "1 Vial / Amp"
          : category === "Drops"
            ? "1 Dropper"
            : category === "Cream"
              ? "1 Tube"
              : "1 Unit";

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
              {isEditing ? `Edit & Update Price · ${medicine.name}` : "Add New Medicine"}
            </h2>
            <p className="text-[13px] font-medium text-[var(--text-secondary)]">
              Simple daily price &amp; box stock updater (no extra formulas needed).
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
        {/* Row 1: Medicine Name + Category (Generic Name removed for clean real-world speed) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label
              htmlFor="med-name"
              className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
            >
              Medicine Name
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
              placeholder="e.g. Brufen 400mg or Panadol 500mg"
              className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3.5 text-base font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-[var(--shadow-beautiful-sm)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
            />
          </div>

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
        </div>

        {/* Row 2: Pack & Box Size */}
        <div
          className={`grid grid-cols-1 gap-4 ${
            category === "Tablet" ? "sm:grid-cols-2" : "sm:grid-cols-1"
          }`}
        >
          {category === "Tablet" ? (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="med-units-strip"
                className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
              >
                Tablets in 1 Pack (Patta)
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
          ) : null}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="med-strips-box"
              className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
            >
              {category === "Tablet"
                ? `Packs in 1 Full Box (1 Box = ${parsedUnitsPerBox} tablets)`
                : `Items in 1 Full Box`}
            </label>
            <input
              id="med-strips-box"
              type="number"
              min={1}
              step={1}
              required
              value={stripsPerBoxStr}
              onChange={(e) => handleStripsPerBoxChange(e.target.value)}
              className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3.5 text-base font-semibold tabular-nums text-[var(--text-primary)] shadow-[var(--shadow-beautiful-sm)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
            />
          </div>
        </div>

        {/* Row 3: 3-Way Daily Price Updater (Type Unit, Pack, OR Full Box Price) */}
        <div className="segmented-track rounded-[16px] p-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1">
            <span className="text-[13px] font-extrabold text-[#141519]">
              Daily Price Update (Type Any 1 — Others Auto-Calculate)
            </span>
            <span className="rounded-full bg-[#E4F774] px-2.5 py-0.5 text-[11px] font-extrabold text-[#141519]">
              Auto Price Sync
            </span>
          </div>

          <div
            className={`grid grid-cols-1 gap-3 ${
              category === "Tablet" && parsedUnitsPerStrip > 1
                ? "sm:grid-cols-3"
                : "sm:grid-cols-2"
            }`}
          >
            {parsedUnitsPerBox > 1 ? (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="med-box-price"
                  className="text-[12px] font-bold text-[#141519]"
                >
                  1 Full Box Price ({parsedUnitsPerBox}u, Rs.)
                </label>
                <input
                  id="med-box-price"
                  type="number"
                  min={0.01}
                  step="any"
                  value={boxPriceStr}
                  onChange={(e) => handleBoxPriceChange(e.target.value)}
                  placeholder="e.g. 800"
                  className="min-h-[44px] rounded-[12px] border border-[#141519]/25 bg-white px-3.5 text-base font-bold tabular-nums text-[var(--text-primary)] focus:border-[#141519] focus:outline-none sm:text-[15px]"
                />
              </div>
            ) : null}

            {category === "Tablet" && parsedUnitsPerStrip > 1 ? (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="med-strip-price"
                  className="text-[12px] font-bold text-[var(--accent-sky-text)]"
                >
                  1 Pack Price ({parsedUnitsPerStrip}u, Rs.)
                </label>
                <input
                  id="med-strip-price"
                  type="number"
                  min={0.01}
                  step="any"
                  value={stripPriceStr}
                  onChange={(e) => handleStripPriceChange(e.target.value)}
                  placeholder="e.g. 40"
                  className="min-h-[44px] rounded-[12px] border border-[var(--accent-sky-border)] bg-white px-3.5 text-base font-bold tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
                />
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="med-unit-price"
                className="text-[12px] font-bold text-[var(--text-strong-muted)]"
              >
                {singleUnitLabel} Price (Rs.)
              </label>
              <input
                id="med-unit-price"
                type="number"
                min={0.01}
                step="any"
                required
                value={unitPriceStr}
                onChange={(e) => handleBasePriceChange(e.target.value)}
                placeholder="e.g. 4"
                className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3.5 text-base font-bold tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
              />
            </div>
          </div>

          {parsedUnitPrice > 0 ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-3 tabular-nums text-[12px] font-semibold text-[var(--text-secondary)]">
              <span>
                {singleUnitLabel} = {formatRs(parsedUnitPrice)}
              </span>
              {category === "Tablet" && parsedUnitsPerStrip > 1 ? (
                <span>
                  1 Pack ({parsedUnitsPerStrip}u) ={" "}
                  {formatRs(parsedUnitPrice * parsedUnitsPerStrip)}
                </span>
              ) : null}
              {parsedUnitsPerBox > 1 ? (
                <span>
                  1 Full Box ({parsedUnitsPerBox}u) ={" "}
                  {formatRs(parsedUnitPrice * parsedUnitsPerBox)}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Row 4: Easy Stock Entry (Full Boxes OR Total Units + Low Stock Alert) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {parsedUnitsPerBox > 1 ? (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="med-stock-boxes"
                className="text-[13px] font-semibold text-[#141519]"
              >
                Stock in Full Boxes
              </label>
              <input
                id="med-stock-boxes"
                type="number"
                min={0}
                step={1}
                value={stockBoxesHelperStr}
                onChange={(e) => handleStockBoxesHelperChange(e.target.value)}
                placeholder="e.g. 5 boxes"
                className="min-h-[44px] rounded-[12px] border border-slate-900/15 bg-white px-3.5 text-base font-semibold tabular-nums text-[var(--text-primary)] shadow-[var(--shadow-beautiful-sm)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
              />
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Auto-fills total units ({parsedUnitsPerBox}u / box)
              </span>
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="med-stock-qty"
              className="text-[13px] font-semibold text-[var(--text-strong-muted)]"
            >
              Total Stock ({category === "Tablet" ? "Tablets" : "Units"})
            </label>
            <input
              id="med-stock-qty"
              type="number"
              min={0}
              step={1}
              required
              value={stockQtyStr}
              onChange={(e) => handleStockQtyChange(e.target.value)}
              className="min-h-[44px] rounded-[12px] border border-slate-900/12 bg-white px-3.5 text-base font-semibold tabular-nums text-[var(--text-primary)] shadow-[var(--shadow-beautiful-sm)] focus:border-[var(--accent-sky)] focus:outline-none sm:text-[15px]"
            />
            <span className="tabular-nums text-[12px] font-medium text-[var(--text-secondary)]">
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
              Low Stock Alert At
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
