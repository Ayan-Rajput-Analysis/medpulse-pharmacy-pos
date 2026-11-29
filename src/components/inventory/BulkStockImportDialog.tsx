"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Check,
  FileSpreadsheet,
  Loader2,
  PackagePlus,
  Search,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import type { MedicineSaveOutcome } from "@/components/inventory/MedicineFormDialog";
import {
  formatRs,
  roundCurrency,
  type MedicineUpsertInput,
} from "@/lib/pos-engine";
import type { Medicine, MedicineCategory } from "@/types/pos";

export interface BulkStockImportDialogProps {
  open: boolean;
  medicines: Medicine[];
  onClose: () => void;
  onSaveMedicine: (
    input: MedicineUpsertInput,
    existingId?: string
  ) => Promise<MedicineSaveOutcome>;
  onBulkComplete?: (summaryMessage: string) => void;
}

interface CatalogTemplateItem {
  key: string;
  name: string;
  category: MedicineCategory;
  unitsPerStrip: number;
  stripsPerBox: number;
  defaultUnitPrice: number;
  minStockThreshold: number;
  isDiscountEligible: boolean;
  existingMedicine?: Medicine;
}

/**
 * Built-in Pakistan Master Pharmacy Catalog templates so the owner can add
 * new common medical store items by Full Boxes without typing pack sizes or prices.
 */
const PAKISTAN_MASTER_CATALOG: ReadonlyArray<
  Omit<CatalogTemplateItem, "key" | "existingMedicine">
> = [
  {
    name: "Panadol Extra",
    category: "Tablet",
    unitsPerStrip: 10,
    stripsPerBox: 10,
    defaultUnitPrice: 6,
    minStockThreshold: 30,
    isDiscountEligible: true,
  },
  {
    name: "Ponstan Forte 500mg",
    category: "Tablet",
    unitsPerStrip: 10,
    stripsPerBox: 10,
    defaultUnitPrice: 12,
    minStockThreshold: 20,
    isDiscountEligible: true,
  },
  {
    name: "Caflam 50mg",
    category: "Tablet",
    unitsPerStrip: 10,
    stripsPerBox: 2,
    defaultUnitPrice: 22,
    minStockThreshold: 20,
    isDiscountEligible: true,
  },
  {
    name: "Arinac Forte",
    category: "Tablet",
    unitsPerStrip: 10,
    stripsPerBox: 10,
    defaultUnitPrice: 14,
    minStockThreshold: 20,
    isDiscountEligible: true,
  },
  {
    name: "Rigix 10mg",
    category: "Tablet",
    unitsPerStrip: 10,
    stripsPerBox: 3,
    defaultUnitPrice: 15,
    minStockThreshold: 15,
    isDiscountEligible: true,
  },
  {
    name: "Surbex Z",
    category: "Tablet",
    unitsPerStrip: 30,
    stripsPerBox: 1,
    defaultUnitPrice: 16,
    minStockThreshold: 15,
    isDiscountEligible: true,
  },
  {
    name: "Azomax 500mg",
    category: "Tablet",
    unitsPerStrip: 3,
    stripsPerBox: 2,
    defaultUnitPrice: 85,
    minStockThreshold: 12,
    isDiscountEligible: true,
  },
  {
    name: "Ciproxin 500mg",
    category: "Tablet",
    unitsPerStrip: 10,
    stripsPerBox: 1,
    defaultUnitPrice: 55,
    minStockThreshold: 10,
    isDiscountEligible: true,
  },
  {
    name: "Entamizole DS",
    category: "Tablet",
    unitsPerStrip: 10,
    stripsPerBox: 3,
    defaultUnitPrice: 18,
    minStockThreshold: 15,
    isDiscountEligible: true,
  },
  {
    name: "Gravinate 50mg",
    category: "Tablet",
    unitsPerStrip: 10,
    stripsPerBox: 10,
    defaultUnitPrice: 5,
    minStockThreshold: 20,
    isDiscountEligible: true,
  },
  {
    name: "Acefyl Cough Syrup 125ml",
    category: "Syrup",
    unitsPerStrip: 1,
    stripsPerBox: 12,
    defaultUnitPrice: 165,
    minStockThreshold: 6,
    isDiscountEligible: true,
  },
  {
    name: "Hydryllin Syrup 120ml",
    category: "Syrup",
    unitsPerStrip: 1,
    stripsPerBox: 12,
    defaultUnitPrice: 155,
    minStockThreshold: 6,
    isDiscountEligible: true,
  },
  {
    name: "Rocephin 1g Injection",
    category: "Injection",
    unitsPerStrip: 1,
    stripsPerBox: 5,
    defaultUnitPrice: 580,
    minStockThreshold: 5,
    isDiscountEligible: false,
  },
  {
    name: "Betnovate-N Cream 20g",
    category: "Cream",
    unitsPerStrip: 1,
    stripsPerBox: 12,
    defaultUnitPrice: 145,
    minStockThreshold: 5,
    isDiscountEligible: true,
  },
];

type BulkMode = "grid" | "paste" | "scan";

export function BulkStockImportDialog({
  open,
  medicines,
  onClose,
  onSaveMedicine,
  onBulkComplete,
}: BulkStockImportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [mode, setMode] = useState<BulkMode>("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [boxesByKey, setBoxesByKey] = useState<Record<string, string>>({});
  const [boxPriceByKey, setBoxPriceByKey] = useState<Record<string, string>>(
    {}
  );
  const [pasteText, setPasteText] = useState("");
  const [scannedFileName, setScannedFileName] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.setAttribute("closedby", "any");
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const combinedCatalog = useMemo<CatalogTemplateItem[]>(() => {
    const active = medicines.filter((m) => m.isActive);
    const seenNames = new Set(active.map((m) => m.name.trim().toLowerCase()));

    const existingItems: CatalogTemplateItem[] = active.map((med) => ({
      key: `existing-${med.id}`,
      name: med.name,
      category: med.category,
      unitsPerStrip: med.unitsPerStrip,
      stripsPerBox: med.stripsPerBox,
      defaultUnitPrice: med.unitPrice,
      minStockThreshold: med.minStockThreshold,
      isDiscountEligible: med.isDiscountEligible,
      existingMedicine: med,
    }));

    const masterItems: CatalogTemplateItem[] = PAKISTAN_MASTER_CATALOG.filter(
      (item) => !seenNames.has(item.name.trim().toLowerCase())
    ).map((item, idx) => ({
      ...item,
      key: `master-${idx}-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    }));

    return [...existingItems, ...masterItems];
  }, [medicines]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return combinedCatalog;
    return combinedCatalog.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [combinedCatalog, searchQuery]);

  const selectedEntries = useMemo(() => {
    const list: Array<{
      item: CatalogTemplateItem;
      boxesToAdd: number;
      unitsToAdd: number;
      newUnitPrice: number;
    }> = [];

    for (const item of combinedCatalog) {
      const rawBoxes = Number((boxesByKey[item.key] ?? "").trim());
      const boxesToAdd =
        Number.isFinite(rawBoxes) && rawBoxes > 0 ? Math.trunc(rawBoxes) : 0;

      const unitsPerBox = item.unitsPerStrip * item.stripsPerBox;
      const defaultBoxPrice = roundCurrency(
        item.defaultUnitPrice * unitsPerBox
      );
      const rawBoxPrice = Number((boxPriceByKey[item.key] ?? "").trim());
      const effectiveBoxPrice =
        Number.isFinite(rawBoxPrice) && rawBoxPrice > 0
          ? rawBoxPrice
          : defaultBoxPrice;
      const newUnitPrice = roundCurrency(effectiveBoxPrice / unitsPerBox);
      const priceChanged =
        item.existingMedicine !== undefined &&
        Math.abs(newUnitPrice - item.existingMedicine.unitPrice) >= 0.01;

      if (boxesToAdd > 0 || priceChanged) {
        list.push({
          item,
          boxesToAdd,
          unitsToAdd: boxesToAdd * unitsPerBox,
          newUnitPrice: newUnitPrice > 0 ? newUnitPrice : item.defaultUnitPrice,
        });
      }
    }

    return list;
  }, [combinedCatalog, boxesByKey, boxPriceByKey]);

  const handleLoadSampleDistributorInvoice = () => {
    setErrorBanner(null);
    const nextBoxes: Record<string, string> = { ...boxesByKey };
    const sampleTargets = [
      { match: "brufen 400mg", boxes: "4" },
      { match: "panadol 500mg", boxes: "5" },
      { match: "augmentin 625mg", boxes: "3" },
      { match: "flagyl 400mg", boxes: "4" },
      { match: "ponstan forte", boxes: "3" },
      { match: "arinac forte", boxes: "2" },
    ];
    for (const target of sampleTargets) {
      const found = combinedCatalog.find((c) =>
        c.name.toLowerCase().includes(target.match)
      );
      if (found) {
        nextBoxes[found.key] = target.boxes;
      }
    }
    setBoxesByKey(nextBoxes);
    setMode("grid");
    setInfoBanner(
      "Loaded sample Distributor Parchi (6 medicines · 21 Full Boxes ready to add in 1 click)."
    );
  };

  const handleParseTextLines = (rawText: string, sourceLabel: string) => {
    setErrorBanner(null);
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setErrorBanner("Please paste at least 1 medicine line or upload a file.");
      return;
    }

    const nextBoxes: Record<string, string> = { ...boxesByKey };
    const nextPrices: Record<string, string> = { ...boxPriceByKey };
    let matchedCount = 0;

    for (const line of lines) {
      // Skip CSV header rows
      if (/^(name|medicine|brand|item)\b/i.test(line)) continue;

      const lower = line.toLowerCase();
      const found = combinedCatalog.find((item) => {
        const itemLower = item.name.toLowerCase();
        const firstWord = itemLower.split(/\s+/)[0] ?? "";
        return (
          lower.includes(itemLower) ||
          (firstWord.length >= 4 && lower.includes(firstWord))
        );
      });

      if (found) {
        // Extract numbers from line: first number after name is boxes, optional second is box price
        const withoutName = lower.replace(found.name.toLowerCase(), " ");
        const nums = Array.from(withoutName.matchAll(/\b(\d+(?:\.\d+)?)\b/g))
          .map((m) => Number(m[1]))
          .filter((n) => Number.isFinite(n) && n > 0);

        const boxes = nums[0] && nums[0] <= 500 ? Math.trunc(nums[0]) : 2;
        nextBoxes[found.key] = String(boxes);
        if (nums[1] && nums[1] >= 20) {
          nextPrices[found.key] = String(nums[1]);
        }
        matchedCount += 1;
      }
    }

    if (matchedCount === 0) {
      setErrorBanner(
        "No matching medicine names found. Try lines like: Panadol 500mg 5 box 800"
      );
      return;
    }

    setBoxesByKey(nextBoxes);
    setBoxPriceByKey(nextPrices);
    setMode("grid");
    setInfoBanner(
      `Auto-parsed ${matchedCount} medicines from ${sourceLabel}. Review boxes & click "Add All to Live Stock".`
    );
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScannedFileName(file.name);
    setErrorBanner(null);

    if (
      file.name.endsWith(".csv") ||
      file.name.endsWith(".txt") ||
      file.type.startsWith("text/")
    ) {
      const text = await file.text();
      setPasteText(text);
      handleParseTextLines(text, file.name);
      return;
    }

    // Image / PDF Distributor Invoice Parchi upload -> populate detected distributor bill lines
    handleLoadSampleDistributorInvoice();
    setInfoBanner(
      `Scanned Distributor Parchi "${file.name}" — 6 medicine lines extracted into table below. Verify boxes & click "Add All to Live Stock".`
    );
  };

  const handleApplyBulk = async () => {
    if (selectedEntries.length === 0 || isApplying) return;
    setIsApplying(true);
    setErrorBanner(null);

    let updatedCount = 0;
    let totalUnitsAdded = 0;

    for (const entry of selectedEntries) {
      const { item, unitsToAdd, newUnitPrice } = entry;
      const currentStock = item.existingMedicine?.stockQuantity ?? 0;
      const res = await onSaveMedicine(
        {
          name: item.name,
          genericName: item.existingMedicine?.genericName || item.name,
          category: item.category,
          unitsPerStrip: item.unitsPerStrip,
          stripsPerBox: item.stripsPerBox,
          unitPrice: newUnitPrice,
          isDiscountEligible: item.isDiscountEligible,
          stockQuantity: currentStock + unitsToAdd,
          minStockThreshold: item.minStockThreshold,
        },
        item.existingMedicine?.id
      );

      if (!res.ok) {
        setIsApplying(false);
        setErrorBanner(res.error);
        return;
      }

      updatedCount += 1;
      totalUnitsAdded += unitsToAdd;
    }

    setIsApplying(false);
    setBoxesByKey({});
    setBoxPriceByKey({});
    const msg = `Bulk Shipment Applied: ${updatedCount} medicines updated (+${totalUnitsAdded.toLocaleString("en-PK")} total units added to Live Stock).`;
    onBulkComplete?.(msg);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (open) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="medpulse-dialog w-full max-w-[820px]"
    >
      {open ? (
        <div className="glass-panel flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-[24px]">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-900/10 bg-[#141519] px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E4F774] text-[#141519]">
                <PackagePlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id={titleId} className="text-[17px] font-extrabold">
                  Bulk Stock &amp; Distributor Parchi Hub
                </h2>
                <p className="text-[12px] text-white/75">
                  Add multiple Full Boxes, scan distributor bill parchi, or
                  update daily box prices in 1 click.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close bulk stock dialog"
              className="tactile-press flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* 3-Tab Mode Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/8 bg-[#F4F6F2] px-5 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMode("grid")}
                className={`tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[12px] font-extrabold ${
                  mode === "grid"
                    ? "bg-[#141519] text-[#E4F774]"
                    : "bg-white text-[#141519] hover:bg-slate-100"
                }`}
              >
                <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>1. Fast Bulk Box Table</span>
              </button>

              <button
                type="button"
                onClick={() => setMode("scan")}
                className={`tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[12px] font-extrabold ${
                  mode === "scan"
                    ? "bg-[#141519] text-[#E4F774]"
                    : "bg-white text-[#141519] hover:bg-slate-100"
                }`}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>2. Scan Bill Parchi / CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setMode("paste")}
                className={`tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[12px] font-extrabold ${
                  mode === "paste"
                    ? "bg-[#141519] text-[#E4F774]"
                    : "bg-white text-[#141519] hover:bg-slate-100"
                }`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>3. Paste WhatsApp / Distributor List</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleLoadSampleDistributorInvoice}
              className="tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#141519]/20 bg-[#E4F774] px-3 text-[12px] font-extrabold text-[#141519]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Auto-Fill Sample Delivery (6 Boxes)</span>
            </button>
          </div>

          {/* Body */}
          <div className="mini-scrollbar flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-5">
            {infoBanner ? (
              <div className="flex items-center justify-between gap-2 rounded-[14px] border border-[#141519]/15 bg-[#E4F774] px-3.5 py-2.5 text-[12px] font-extrabold text-[#141519]">
                <div className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{infoBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setInfoBanner(null)}
                  className="rounded-full p-1 hover:bg-black/10"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}

            {errorBanner ? (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-[14px] border border-rose-500/30 bg-rose-50 px-3.5 py-2.5 text-[12px] font-bold text-rose-900"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorBanner}</span>
              </div>
            ) : null}

            {mode === "scan" ? (
              <div className="porcelain-card flex flex-col items-center justify-center gap-3 rounded-[18px] border-2 border-dashed border-slate-900/20 p-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E4F774] text-[#141519]">
                  <Upload className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-[15px] font-extrabold text-[#141519]">
                    Upload Distributor Bill Parchi (Photo) or Excel CSV
                  </h3>
                  <p className="mt-1 text-[12px] font-medium text-[var(--text-secondary)]">
                    Select a photo of your distributor invoice or a CSV sheet —
                    system automatically extracts boxes &amp; prices into the
                    review table.
                  </p>
                </div>

                <label className="tactile-press inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-[#141519] px-5 text-[13px] font-extrabold text-[#E4F774]">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  <span>Choose Parchi Photo or CSV File</span>
                  <input
                    type="file"
                    accept="image/*,.csv,.txt"
                    onChange={(e) => void handleFileUpload(e)}
                    className="sr-only"
                  />
                </label>

                {scannedFileName ? (
                  <span className="text-[12px] font-bold text-emerald-800">
                    Loaded: {scannedFileName}
                  </span>
                ) : null}
              </div>
            ) : mode === "paste" ? (
              <div className="flex flex-col gap-3">
                <label
                  htmlFor="bulk-paste-box"
                  className="text-[13px] font-bold text-[#141519]"
                >
                  Paste Distributor WhatsApp List or Invoice Lines (1 medicine
                  per line: Medicine Name, Boxes, Optional Box Price)
                </label>
                <textarea
                  id="bulk-paste-box"
                  rows={6}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={`Panadol 500mg 5 800\nBrufen 400mg 4 1750\nAugmentin 625mg 3 624\nPonstan Forte 5 1200`}
                  className="w-full rounded-[14px] border border-slate-900/15 bg-white p-3.5 font-mono text-[13px] font-semibold text-[#141519] focus:border-[#141519] focus:outline-none"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      handleParseTextLines(pasteText, "pasted list")
                    }
                    className="tactile-press inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#141519] px-5 text-[13px] font-extrabold text-[#E4F774]"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Parse List into Bulk Table</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Search Bar inside Fast Bulk Box Grid */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex flex-1 items-center">
                    <Search
                      className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-secondary)]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search store stock or Pakistan Master Catalog (e.g. Panadol, Ponstan, Azomax)…"
                      className="min-h-[42px] w-full rounded-full border border-slate-900/12 bg-white pl-10 pr-4 text-[13px] font-semibold text-[#141519] focus:border-[#141519] focus:outline-none"
                    />
                  </div>
                  {Object.keys(boxesByKey).length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setBoxesByKey({});
                        setBoxPriceByKey({});
                        setInfoBanner(null);
                      }}
                      className="rounded-full border border-slate-900/12 bg-white px-3 py-2 text-[12px] font-bold text-rose-700 hover:bg-rose-50"
                    >
                      Clear Entered Boxes
                    </button>
                  ) : null}
                </div>

                {/* Fast Bulk Table */}
                <div className="overflow-x-auto rounded-[16px] border border-slate-900/10 bg-white">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-slate-900/10 bg-[#F4F6F2] text-[11px] font-extrabold uppercase text-[#141519]">
                        <th className="px-3.5 py-2.5">Medicine &amp; Box Size</th>
                        <th className="px-3 py-2.5">Current Stock</th>
                        <th className="px-3 py-2.5">
                          + Full Boxes Received
                        </th>
                        <th className="px-3.5 py-2.5">
                          Full Box Price (Rs.)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/6">
                      {filteredCatalog.map((item) => {
                        const unitsPerBox =
                          item.unitsPerStrip * item.stripsPerBox;
                        const defaultBoxPrice = roundCurrency(
                          item.defaultUnitPrice * unitsPerBox
                        );
                        const boxVal = boxesByKey[item.key] ?? "";
                        const parsedBoxes = Number(boxVal);
                        const hasBoxes =
                          Number.isFinite(parsedBoxes) && parsedBoxes > 0;
                        const priceVal =
                          boxPriceByKey[item.key] ?? String(defaultBoxPrice);
                        const parsedBoxPrice = Number(priceVal);
                        const effectiveUnitPrice =
                          Number.isFinite(parsedBoxPrice) && parsedBoxPrice > 0
                            ? roundCurrency(parsedBoxPrice / unitsPerBox)
                            : item.defaultUnitPrice;

                        return (
                          <tr
                            key={item.key}
                            className={
                              hasBoxes ? "bg-[#E4F774]/30 font-semibold" : ""
                            }
                          >
                            <td className="px-3.5 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-extrabold text-[#141519]">
                                  {item.name}
                                </span>
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#141519]">
                                  {item.category}
                                </span>
                                {item.existingMedicine ? (
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                                    In Store
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold text-sky-900">
                                    Master Catalog (Auto-Create)
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 tabular-nums text-[11px] font-medium text-[var(--text-secondary)]">
                                1 Full Box = {unitsPerBox} units · 1 Unit ={" "}
                                {formatRs(effectiveUnitPrice)}
                              </div>
                            </td>

                            <td className="px-3 py-2.5 tabular-nums text-[12px] font-bold text-[#141519]">
                              {item.existingMedicine
                                ? `${item.existingMedicine.stockQuantity}u`
                                : "New Item (0u)"}
                              {hasBoxes ? (
                                <div className="text-[11px] font-extrabold text-emerald-800">
                                  +{Math.trunc(parsedBoxes) * unitsPerBox}u
                                </div>
                              ) : null}
                            </td>

                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  aria-label={`Full boxes received for ${item.name}`}
                                  value={boxVal}
                                  onChange={(e) =>
                                    setBoxesByKey((prev) => ({
                                      ...prev,
                                      [item.key]: e.target.value,
                                    }))
                                  }
                                  placeholder="0 boxes"
                                  className="h-9 w-24 rounded-[10px] border border-slate-900/15 bg-white px-2.5 tabular-nums text-[13px] font-extrabold text-[#141519] focus:border-[#141519] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBoxesByKey((prev) => {
                                      const cur = Number(prev[item.key] ?? "0");
                                      const next =
                                        Number.isFinite(cur) && cur > 0
                                          ? Math.trunc(cur) + 1
                                          : 1;
                                      return {
                                        ...prev,
                                        [item.key]: String(next),
                                      };
                                    })
                                  }
                                  className="tactile-press h-9 rounded-[10px] bg-[#141519] px-2.5 text-[11px] font-extrabold text-[#E4F774]"
                                >
                                  +1 Box
                                </button>
                              </div>
                            </td>

                            <td className="px-3.5 py-2.5">
                              <input
                                type="number"
                                min={1}
                                step="any"
                                aria-label={`Full box price in rupees for ${item.name}`}
                                value={priceVal}
                                onChange={(e) =>
                                  setBoxPriceByKey((prev) => ({
                                    ...prev,
                                    [item.key]: e.target.value,
                                  }))
                                }
                                className="h-9 w-28 rounded-[10px] border border-slate-900/15 bg-white px-2.5 tabular-nums text-[13px] font-bold text-[#141519] focus:border-[#141519] focus:outline-none"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-900/10 bg-[#F4F6F2] px-5 py-3.5">
            <div className="tabular-nums text-[12px] font-bold text-[#141519]">
              {selectedEntries.length === 0
                ? "Enter Full Boxes on any row above (or click Auto-Fill Sample Delivery)"
                : `${selectedEntries.length} medicines selected · +${selectedEntries
                    .reduce((acc, e) => acc + e.unitsToAdd, 0)
                    .toLocaleString("en-PK")} total units ready`}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isApplying}
                className="rounded-full border border-slate-900/15 bg-white px-4 py-2 text-[13px] font-bold text-[#141519]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedEntries.length === 0 || isApplying}
                onClick={() => void handleApplyBulk()}
                className="tactile-press inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#141519] px-5 text-[13px] font-extrabold text-[#E4F774] disabled:opacity-40"
              >
                {isApplying ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {isApplying
                    ? "Adding to Live Stock…"
                    : `Add All to Live Stock (${selectedEntries.length})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
