"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Check,
  CreditCard,
  Minus,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { GlassSurface } from "@/components/layout/GlassSurface";
import {
  addMedicineToCart,
  applyDiscountPresetToCart,
  calculateCartTotals,
  calculateLineTotals,
  clampDiscountPercent,
  formatPackBreakdown,
  formatRs,
  getAvailableUnits,
  getDefaultSelectedUnit,
  getRemainingAvailableUnits,
  getStockStatus,
  getUnitLabel,
  getUnitMultiplier,
  getUnitShortSubtitle,
  passBillAtomic,
  setCartLineDiscount,
  syncCartWithMedicines,
  updateCartLineQuantity,
  type PassBillResult,
} from "@/lib/pos-engine";
import type {
  CartItem,
  DiscountPreset,
  Medicine,
  MedicineCategory,
  PaymentMethod,
  SoldUnitType,
} from "@/types/pos";

export interface PosTerminalProps {
  isActive?: boolean;
  medicines: Medicine[];
  nextInvoiceNumber: string;
  onPassBill: (payload: {
    cart: CartItem[];
    paymentMethod: PaymentMethod;
    discountLabel: string;
  }) => PassBillResult;
}

const CATEGORIES: Array<"All" | MedicineCategory> = [
  "All",
  "Tablet",
  "Syrup",
  "Injection",
  "Drops",
  "Cream",
  "Surgical",
];

const DISCOUNT_PRESETS: Array<{ id: DiscountPreset; label: string }> = [
  { id: "0", label: "0%" },
  { id: "10", label: "10%" },
  { id: "12", label: "12%" },
  { id: "custom", label: "Custom" },
];

const PAYMENT_METHODS: Array<{
  id: PaymentMethod;
  label: string;
  icon: typeof Banknote;
}> = [
  { id: "Cash", label: "Cash", icon: Banknote },
  { id: "Card", label: "Card", icon: CreditCard },
  { id: "JazzCash / EasyPaisa", label: "JazzCash / EasyPaisa", icon: Smartphone },
];

function strictParseNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function computePresetRate(preset: DiscountPreset, customValue: string): number {
  if (preset === "0") return 0;
  if (preset === "10") return 10;
  if (preset === "12") return 12;
  const parsed = strictParseNumber(customValue);
  if (parsed === null) return 0;
  return clampDiscountPercent(parsed);
}

function buildDiscountLabel(
  preset: DiscountPreset,
  rate: number,
  cart: readonly CartItem[]
): string {
  const hasOverride = cart.some((line) => line.manualDiscountOverride);
  const base =
    preset === "0" || rate === 0
      ? "No Discount (0%)"
      : preset === "custom"
        ? `Custom ${rate}% Eligible`
        : `${rate}% Eligible`;
  return hasOverride ? `${base} + Row Override` : base;
}

export function PosTerminal({
  isActive = true,
  medicines,
  nextInvoiceNumber,
  onPassBill,
}: PosTerminalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    "All" | MedicineCategory
  >("All");
  const [unitSelectionById, setUnitSelectionById] = useState<
    Record<string, SoldUnitType>
  >({});
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountPreset, setDiscountPreset] = useState<DiscountPreset>("10");
  const [customDiscount, setCustomDiscount] = useState<string>("5");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Cash");
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  const [editingDiscountLineId, setEditingDiscountLineId] = useState<
    string | null
  >(null);
  const [editingDiscountValue, setEditingDiscountValue] = useState<string>("");
  const [editingDiscountError, setEditingDiscountError] = useState<
    string | null
  >(null);

  const [stockNotice, setStockNotice] = useState<string | null>(null);
  const [billError, setBillError] = useState<string | null>(null);
  const [billSuccessBanner, setBillSuccessBanner] = useState<string | null>(
    null
  );

  const searchInputRef = useRef<HTMLInputElement>(null);
  const cardElementRefs = useRef<Map<string, HTMLElement>>(new Map());
  const isSubmittingBillRef = useRef(false);

  const activeDiscountRate = useMemo(
    () => computePresetRate(discountPreset, customDiscount),
    [discountPreset, customDiscount]
  );

  const customDiscountValidationNotice = useMemo(() => {
    if (discountPreset !== "custom") return null;
    const trimmed = customDiscount.trim();
    if (!trimmed) {
      return "Empty custom rate applies 0% discount.";
    }
    const parsed = strictParseNumber(trimmed);
    if (parsed === null) {
      return "Enter a valid percentage between 0 and 100.";
    }
    if (parsed < 0 || parsed > 100) {
      return `Discount clamped to ${clampDiscountPercent(parsed)}% (valid range: 0%–100%).`;
    }
    return null;
  }, [customDiscount, discountPreset]);

  const syncedCart = useMemo(
    () => syncCartWithMedicines(cart, medicines, activeDiscountRate),
    [cart, medicines, activeDiscountRate]
  );

  useEffect(() => {
    if (cart.length === 0) {
      isSubmittingBillRef.current = false;
    }
  }, [cart.length]);

  const medicineById = useMemo(() => {
    const map = new Map<string, Medicine>();
    for (const med of medicines) {
      map.set(med.id, med);
    }
    return map;
  }, [medicines]);

  const reservedByMedicineId = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of syncedCart) {
      map.set(
        line.medicineId,
        (map.get(line.medicineId) ?? 0) + line.baseUnitsCount
      );
    }
    return map;
  }, [syncedCart]);

  const filteredMedicines = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return medicines.filter((medicine) => {
      if (!medicine.isActive) return false;
      const matchesCategory =
        selectedCategory === "All" || medicine.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!query) return true;
      return (
        medicine.name.toLowerCase().includes(query) ||
        medicine.genericName.toLowerCase().includes(query) ||
        medicine.category.toLowerCase().includes(query)
      );
    });
  }, [medicines, searchQuery, selectedCategory]);

  const safeHighlightedIndex =
    filteredMedicines.length === 0
      ? -1
      : Math.min(highlightedIndex, filteredMedicines.length - 1);

  const totals = useMemo(() => calculateCartTotals(syncedCart), [syncedCart]);

  const removedCartLineIds = useMemo(() => {
    const ids: string[] = [];
    for (const line of syncedCart) {
      const med = medicineById.get(line.medicineId);
      if (!med || !med.isActive) {
        ids.push(line.lineId);
      }
    }
    return ids;
  }, [syncedCart, medicineById]);

  const hasOverLimitLine = useMemo(() => {
    for (const line of syncedCart) {
      const med = medicineById.get(line.medicineId);
      if (!med || !med.isActive) return true;
      const totalRequestedForMed =
        reservedByMedicineId.get(line.medicineId) ?? 0;
      if (totalRequestedForMed > med.stockQuantity) return true;
    }
    return false;
  }, [syncedCart, medicineById, reservedByMedicineId]);

  const getEffectiveSelectedUnit = (
    medicine: Medicine,
    remainingAvailable: number
  ): SoldUnitType => {
    const availableUnits = getAvailableUnits(medicine);
    const explicitChoice = unitSelectionById[medicine.id];
    if (explicitChoice && availableUnits.includes(explicitChoice)) {
      const mult = getUnitMultiplier(medicine, explicitChoice);
      if (remainingAvailable === 0 || mult <= remainingAvailable) {
        return explicitChoice;
      }
    }
    return getDefaultSelectedUnit(medicine, remainingAvailable);
  };

  const handleAddToCart = (medicine: Medicine) => {
    const reserved = reservedByMedicineId.get(medicine.id) ?? 0;
    const remainingAvailable = Math.max(0, medicine.stockQuantity - reserved);
    const chosenUnit = getEffectiveSelectedUnit(medicine, remainingAvailable);

    const result = addMedicineToCart(
      syncedCart,
      medicine,
      chosenUnit,
      activeDiscountRate
    );

    if (!result.ok) {
      setStockNotice(result.error);
      setBillError(null);
      return;
    }

    setCart(result.cart);
    setStockNotice(null);
    setBillError(null);
    setBillSuccessBanner(null);
  };

  const handleUpdateQty = (lineId: string, delta: number) => {
    const line = syncedCart.find((item) => item.lineId === lineId);
    const medicine = line ? medicineById.get(line.medicineId) : undefined;
    const result = updateCartLineQuantity(syncedCart, medicine, lineId, delta);

    if (!result.ok) {
      setStockNotice(result.error);
      return;
    }

    setCart(result.cart);
    if (
      editingDiscountLineId === lineId &&
      !result.cart.some((item) => item.lineId === lineId)
    ) {
      setEditingDiscountLineId(null);
      setEditingDiscountError(null);
    }
    setStockNotice(null);
    setBillError(null);
  };

  const handleRemoveLine = (lineId: string) => {
    setCart((prev) =>
      syncCartWithMedicines(prev, medicines, activeDiscountRate).filter(
        (item) => item.lineId !== lineId
      )
    );
    if (editingDiscountLineId === lineId) {
      setEditingDiscountLineId(null);
      setEditingDiscountError(null);
    }
    setStockNotice(null);
    setBillError(null);
  };

  const handleRemoveUnavailableLines = () => {
    const removedSet = new Set(removedCartLineIds);
    setCart((prev) =>
      syncCartWithMedicines(prev, medicines, activeDiscountRate).filter(
        (item) => !removedSet.has(item.lineId)
      )
    );
    if (editingDiscountLineId && removedSet.has(editingDiscountLineId)) {
      setEditingDiscountLineId(null);
      setEditingDiscountError(null);
    }
    setStockNotice(null);
    setBillError(null);
  };

  const handlePresetChange = (preset: DiscountPreset) => {
    setDiscountPreset(preset);
    const nextRate = computePresetRate(preset, customDiscount);
    setCart((prev) =>
      applyDiscountPresetToCart(
        syncCartWithMedicines(prev, medicines, activeDiscountRate),
        nextRate
      )
    );
  };

  const handleCustomDiscountChange = (nextValue: string) => {
    setCustomDiscount(nextValue);
    const nextRate = computePresetRate("custom", nextValue);
    setCart((prev) =>
      applyDiscountPresetToCart(
        syncCartWithMedicines(prev, medicines, activeDiscountRate),
        nextRate
      )
    );
  };

  const handleStartRowDiscountEdit = (line: CartItem) => {
    setEditingDiscountError(null);
    if (editingDiscountLineId === line.lineId) {
      setEditingDiscountLineId(null);
      return;
    }
    setEditingDiscountLineId(line.lineId);
    setEditingDiscountValue(String(line.discountPercent));
  };

  const handleApplyRowDiscount = (lineId: string) => {
    const parsed = strictParseNumber(editingDiscountValue);
    if (parsed === null || parsed < 0 || parsed > 100) {
      setEditingDiscountError("Enter a discount between 0% and 100%.");
      return;
    }
    const nextRate = clampDiscountPercent(parsed);
    setCart((prev) =>
      setCartLineDiscount(
        syncCartWithMedicines(prev, medicines, activeDiscountRate),
        lineId,
        nextRate,
        true,
        activeDiscountRate
      )
    );
    setEditingDiscountLineId(null);
    setEditingDiscountError(null);
  };

  const handleResetRowDiscount = (lineId: string) => {
    setCart((prev) =>
      setCartLineDiscount(
        syncCartWithMedicines(prev, medicines, activeDiscountRate),
        lineId,
        0,
        false,
        activeDiscountRate
      )
    );
    setEditingDiscountLineId(null);
    setEditingDiscountError(null);
  };

  const handlePassBill = () => {
    if (isSubmittingBillRef.current || syncedCart.length === 0) return;
    isSubmittingBillRef.current = true;

    const discountLabel = buildDiscountLabel(
      discountPreset,
      activeDiscountRate,
      syncedCart
    );

    // Pre-check with pure passBillAtomic semantics before delegating commit
    const preflight = passBillAtomic(
      medicines,
      syncedCart,
      paymentMethod,
      discountLabel,
      nextInvoiceNumber
    );
    if (!preflight.ok) {
      isSubmittingBillRef.current = false;
      setBillError(preflight.error);
      return;
    }

    const result = onPassBill({
      cart: syncedCart,
      paymentMethod,
      discountLabel,
    });

    if (!result.ok) {
      isSubmittingBillRef.current = false;
      setBillError(result.error);
      return;
    }

    setCart([]);
    setEditingDiscountLineId(null);
    setEditingDiscountError(null);
    setStockNotice(null);
    setBillError(null);
    setBillSuccessBanner(
      `${result.sale.invoiceNumber} passed · ${formatRs(result.sale.totalAmount)}`
    );
  };

  // Latest-action ref for clean global keyboard shortcuts without listener churn
  const keyboardHandlersRef = useRef({
    isActive,
    filteredMedicines,
    safeHighlightedIndex,
    cartLength: syncedCart.length,
    handlePassBill,
    handleAddToCart,
  });

  useEffect(() => {
    keyboardHandlersRef.current = {
      isActive,
      filteredMedicines,
      safeHighlightedIndex,
      cartLength: syncedCart.length,
      handlePassBill,
      handleAddToCart,
    };
  });

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (!keyboardHandlersRef.current.isActive) {
        return;
      }
      if (document.querySelector("dialog[open]")) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName ?? "";
      const isEditable =
        tagName === "INPUT" ||
        tagName === "TEXTAREA" ||
        tagName === "SELECT" ||
        Boolean(target?.isContentEditable);

      if (event.key === "F2") {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (event.key === "/" && !isEditable) {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (
        event.key === "F9" ||
        ((event.ctrlKey || event.metaKey) && event.key === "Enter")
      ) {
        if (keyboardHandlersRef.current.cartLength > 0) {
          event.preventDefault();
          keyboardHandlersRef.current.handlePassBill();
        }
        return;
      }

      const isNumberOrTextarea =
        tagName === "TEXTAREA" ||
        tagName === "SELECT" ||
        (tagName === "INPUT" &&
          (target as HTMLInputElement).type === "number");

      if (
        (event.key === "ArrowDown" || event.key === "ArrowUp") &&
        !isNumberOrTextarea
      ) {
        const list = keyboardHandlersRef.current.filteredMedicines;
        if (list.length === 0) return;
        event.preventDefault();

        const delta = event.key === "ArrowDown" ? 1 : -1;
        const currentIdx = keyboardHandlersRef.current.safeHighlightedIndex;
        const base =
          currentIdx >= 0 && currentIdx < list.length ? currentIdx : 0;
        const next = (base + delta + list.length) % list.length;
        const nextMed = list[next];
        if (nextMed) {
          cardElementRefs.current
            .get(nextMed.id)
            ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
        setHighlightedIndex(next);
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, []);

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      const targetMed = filteredMedicines[safeHighlightedIndex];
      if (targetMed) {
        event.preventDefault();
        handleAddToCart(targetMed);
      }
    } else if (event.key === "Escape" && searchQuery) {
      event.preventDefault();
      setSearchQuery("");
      setHighlightedIndex(0);
    }
  };

  return (
    <section
      aria-label="Counter billing workspace"
      className="mx-auto w-full max-w-[1440px] px-4 pb-10 pt-5 sm:px-6"
    >
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(360px,2fr)]">
        {/* LEFT COLUMN (~60%): Search + Quick Category Chips + Medicine Cards */}
        <div className="flex min-w-0 flex-col gap-5">
          {/* Search & Category Filter Surface */}
          <GlassSurface
            variant="card"
            padding="md"
            className="flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                Counter Billing
              </h1>
              <div className="flex flex-wrap items-center gap-2.5 text-[13px] font-medium text-[var(--text-secondary)]">
                <span className="hidden items-center gap-1.5 sm:inline-flex">
                  <kbd className="rounded border border-slate-900/12 bg-white/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-strong-muted)]">
                    ↑↓
                  </kbd>
                  <span>select</span>
                  <kbd className="rounded border border-slate-900/12 bg-white/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-strong-muted)]">
                    Enter
                  </kbd>
                  <span>add</span>
                </span>
                <span className="tabular-nums font-semibold text-[var(--text-strong-muted)]">
                  {filteredMedicines.length} items ready
                </span>
              </div>
            </div>

            {/* Instant Search Bar */}
            <div className="relative flex items-center">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-4 h-5 w-5 text-[var(--text-secondary)]"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setHighlightedIndex(0);
                }}
                onKeyDown={handleSearchKeyDown}
                aria-label="Search medicines by brand or generic name"
                aria-activedescendant={
                  safeHighlightedIndex >= 0 &&
                  filteredMedicines[safeHighlightedIndex]
                    ? `medicine-card-${filteredMedicines[safeHighlightedIndex].id}`
                    : undefined
                }
                placeholder="Search medicine or generic..."
                className={`min-h-[48px] w-full rounded-xl border border-slate-900/10 bg-white/85 pl-12 text-[15px] font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-xs transition-colors focus:border-[var(--accent-sky)] focus:bg-white focus:outline-none ${
                  searchQuery ? "pr-12" : "pr-4 sm:pr-24"
                }`}
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setHighlightedIndex(0);
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-1.5 flex h-11 w-11 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-slate-900/5 hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <div className="pointer-events-none absolute right-3 hidden items-center gap-1 sm:flex">
                  <kbd className="rounded-md border border-slate-900/10 bg-slate-100/90 px-2 py-0.5 font-mono text-[12px] font-medium text-[var(--text-secondary)]">
                    /
                  </kbd>
                  <kbd className="rounded-md border border-slate-900/10 bg-slate-100/90 px-2 py-0.5 font-mono text-[12px] font-medium text-[var(--text-secondary)]">
                    F2
                  </kbd>
                </div>
              )}
            </div>

            {/* Quick Category Chips */}
            <div
              role="group"
              aria-label="Filter by medicine category"
              className="flex flex-wrap items-center gap-2"
            >
              {CATEGORIES.map((category) => {
                const isSelected = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(category);
                      setHighlightedIndex(0);
                    }}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] rounded-xl px-4 text-[14px] font-semibold transition-colors ${
                      isSelected
                        ? "bg-[var(--accent-emerald)] text-white shadow-sm"
                        : "glass-pill text-[var(--text-strong-muted)] hover:bg-white/95 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          </GlassSurface>

          {/* Inline Stock Limit Notice */}
          {stockNotice ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] px-4 py-3 text-[14px] font-semibold text-[var(--status-amber-text)] shadow-xs"
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 text-[var(--status-amber)]"
                  aria-hidden="true"
                />
                <span>{stockNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setStockNotice(null)}
                aria-label="Dismiss stock notice"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {/* Medicine Cards Grid */}
          {filteredMedicines.length === 0 ? (
            <GlassSurface
              variant="card"
              padding="lg"
              className="flex flex-col items-center justify-center gap-3 py-12 text-center"
            >
              <ShoppingBag
                className="h-8 w-8 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <p className="text-[16px] font-semibold text-[var(--text-primary)]">
                No medicines match &ldquo;{searchQuery || selectedCategory}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCategory("All");
                  setHighlightedIndex(0);
                }}
                className="glass-pill min-h-[44px] rounded-xl px-4 text-[14px] font-semibold text-[var(--accent-sky-text)] hover:bg-white"
              >
                Show all medicines
              </button>
            </GlassSurface>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredMedicines.map((medicine, index) => {
                const reserved = reservedByMedicineId.get(medicine.id) ?? 0;
                const remainingAvailable = Math.max(
                  0,
                  medicine.stockQuantity - reserved
                );
                const selectedUnit = getEffectiveSelectedUnit(
                  medicine,
                  remainingAvailable
                );
                const multiplier = getUnitMultiplier(medicine, selectedUnit);
                const packPrice = medicine.unitPrice * multiplier;
                const stockStatus = getStockStatus(medicine);
                const isOutOfStock = stockStatus === "out";
                const isLowStock = stockStatus === "low";
                const isAtCartLimit =
                  !isOutOfStock && remainingAvailable < multiplier;
                const availableUnits = getAvailableUnits(medicine);
                const isHighlighted = index === safeHighlightedIndex;

                return (
                  <div
                    key={medicine.id}
                    id={`medicine-card-${medicine.id}`}
                    ref={(el: HTMLDivElement | null) => {
                      if (el) {
                        cardElementRefs.current.set(medicine.id, el);
                      } else {
                        cardElementRefs.current.delete(medicine.id);
                      }
                    }}
                    onFocusCapture={() => setHighlightedIndex(index)}
                    className="flex"
                  >
                    <GlassSurface
                      variant="card"
                      padding="md"
                      interactive={!isOutOfStock}
                      as="article"
                      onClick={() => setHighlightedIndex(index)}
                      className={`flex w-full flex-col justify-between gap-4 transition-shadow ${
                        isOutOfStock ? "opacity-75" : ""
                      } ${
                        isHighlighted
                          ? "ring-2 ring-[var(--accent-sky)] ring-offset-1 ring-offset-transparent"
                          : ""
                      }`}
                    >
                    {/* Title + Stock Status Row */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="text-[17px] font-semibold leading-snug text-[var(--text-primary)]">
                          {medicine.name}
                        </h2>
                        <p className="mt-0.5 truncate text-[14px] font-medium text-[var(--text-secondary)]">
                          {medicine.genericName}
                        </p>
                        <p className="mt-1 tabular-nums text-[12px] font-medium text-[var(--text-muted)]">
                          {formatPackBreakdown(medicine.stockQuantity, medicine)}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        {isOutOfStock ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-2.5 py-1 text-[12px] font-semibold text-[var(--status-rose-text)]">
                            <AlertTriangle
                              className="h-3.5 w-3.5 text-[var(--status-rose)]"
                              aria-hidden="true"
                            />
                            Out of stock
                          </span>
                        ) : isLowStock ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] px-2.5 py-1 tabular-nums text-[12px] font-semibold text-[var(--status-amber-text)]">
                            <AlertTriangle
                              className="h-3.5 w-3.5 text-[var(--status-amber)]"
                              aria-hidden="true"
                            />
                            {medicine.stockQuantity} left
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-2.5 py-1 tabular-nums text-[12px] font-semibold text-[var(--accent-emerald-text)]">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-[var(--accent-emerald-bright)]"
                            />
                            {medicine.stockQuantity} in stock
                          </span>
                        )}

                        {reserved > 0 ? (
                          <span className="rounded-full border border-[var(--accent-sky-border)] bg-[var(--accent-sky-soft)] px-2.5 py-0.5 tabular-nums text-[11px] font-semibold text-[var(--accent-sky-text)]">
                            {reserved} in bill · {remainingAvailable} avail
                          </span>
                        ) : null}

                        {!medicine.isDiscountEligible ? (
                          <span className="rounded-full border border-slate-900/10 bg-white/75 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-strong-muted)]">
                            No Disc.
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* 1-Click Unit Switcher (Loose / Patta / Dabbi) */}
                    <div
                      role="group"
                      aria-label={`Select pack unit for ${medicine.name}`}
                      className={`grid gap-2 ${
                        availableUnits.length === 3
                          ? "grid-cols-3"
                          : availableUnits.length === 2
                            ? "grid-cols-2"
                            : "grid-cols-1"
                      }`}
                    >
                      {availableUnits.map((unitType) => {
                        const isUnitSelected = selectedUnit === unitType;
                        const unitMult = getUnitMultiplier(medicine, unitType);
                        const unitDisabled =
                          isOutOfStock || remainingAvailable < unitMult;
                        return (
                          <button
                            key={unitType}
                            type="button"
                            disabled={unitDisabled}
                            onClick={(e) => {
                              e.stopPropagation();
                              setUnitSelectionById((prev) => ({
                                ...prev,
                                [medicine.id]: unitType,
                              }));
                            }}
                            aria-pressed={isUnitSelected}
                            title={
                              unitDisabled && !isOutOfStock
                                ? `Needs ${unitMult} units (${remainingAvailable} remaining)`
                                : undefined
                            }
                            className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                              isUnitSelected && !unitDisabled
                                ? "border-[var(--accent-sky)] bg-[var(--accent-sky-soft)] text-[var(--accent-sky-text)]"
                                : "border-slate-900/8 bg-white/65 text-[var(--text-strong-muted)] hover:bg-white"
                            }`}
                          >
                            <span className="text-[13px] font-semibold leading-tight">
                              {getUnitLabel(medicine, unitType)}
                            </span>
                            <span className="tabular-nums text-[11px] font-medium text-[var(--text-secondary)]">
                              {getUnitShortSubtitle(medicine, unitType)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Price + Add CTA */}
                    <div className="flex items-center justify-between gap-3 border-t border-slate-900/6 pt-3">
                      <div>
                        <div className="tabular-nums text-[19px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
                          {formatRs(packPrice)}
                        </div>
                        <div className="tabular-nums text-[12px] font-medium text-[var(--text-secondary)]">
                          {formatRs(medicine.unitPrice)} base unit
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isOutOfStock}
                        aria-disabled={isOutOfStock || isAtCartLimit}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddToCart(medicine);
                        }}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold shadow-xs transition-colors ${
                          isOutOfStock
                            ? "cursor-not-allowed bg-slate-300 text-slate-600"
                            : isAtCartLimit
                              ? "border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)] hover:brightness-95"
                              : "bg-[var(--accent-emerald)] text-white hover:bg-[var(--accent-emerald-hover)]"
                        }`}
                      >
                        <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{isAtCartLimit ? "Maxed" : "Add"}</span>
                      </button>
                    </div>
                  </GlassSurface>
                </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (~40%): Sticky Frosted Glass Bill Drawer */}
        <GlassSurface
          variant="panel"
          as="aside"
          aria-label="Current bill drawer"
          className="flex min-w-0 flex-col gap-5 p-5 sm:p-6 lg:sticky lg:top-24"
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-900/8 pb-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h2 className="text-[18px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
                  Current Bill
                </h2>
                <span className="rounded-full bg-[var(--accent-emerald-soft)] px-2.5 py-0.5 tabular-nums text-[12px] font-bold text-[var(--accent-emerald-text)]">
                  {syncedCart.length}{" "}
                  {syncedCart.length === 1 ? "item" : "items"}
                </span>
              </div>
              <div className="mt-1 font-mono text-[12px] font-medium text-[var(--text-secondary)]">
                {nextInvoiceNumber}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setCart([]);
                setEditingDiscountLineId(null);
                setEditingDiscountError(null);
                setStockNotice(null);
                setBillError(null);
              }}
              disabled={syncedCart.length === 0}
              className="glass-pill min-h-[44px] rounded-xl px-3.5 text-[13px] font-semibold text-[var(--text-strong-muted)] transition-colors hover:bg-white hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Clear
            </button>
          </div>

          {/* Cart Items */}
          {syncedCart.length === 0 ? (
            <div className="glass-pill flex flex-col items-center justify-center gap-2 rounded-2xl px-4 py-10 text-center">
              <ReceiptText
                className="h-7 w-7 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <p className="text-[15px] font-semibold text-[var(--text-primary)]">
                Bill is empty
              </p>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Click Add or press Enter on any medicine to start billing.
              </p>
            </div>
          ) : (
            <ul
              aria-label="Bill line items"
              className="flex max-h-[360px] flex-col gap-3 overflow-y-auto pr-1"
            >
              {syncedCart.map((item) => {
                const lineTotals = calculateLineTotals(item);
                const med = medicineById.get(item.medicineId);
                const isRemovedFromCatalog = !med || !med.isActive;
                const remainingOtherLines = med
                  ? getRemainingAvailableUnits(med, syncedCart, item.lineId)
                  : 0;
                const exceedsLiveStock =
                  isRemovedFromCatalog ||
                  item.baseUnitsCount > remainingOtherLines;
                const canIncrement =
                  !isRemovedFromCatalog &&
                  item.baseUnitsCount + item.unitsMultiplier <=
                    remainingOtherLines;
                const isEditingDiscount = editingDiscountLineId === item.lineId;

                return (
                  <li
                    key={item.lineId}
                    className={`glass-pill flex flex-col gap-3 rounded-2xl p-3.5 ${
                      exceedsLiveStock
                        ? "border-[var(--status-rose-border)] bg-[var(--status-rose-bg)]"
                        : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
                          {item.medicineName}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-[var(--text-strong-muted)] ring-1 ring-slate-900/8">
                            {getUnitLabel(
                              {
                                unitsPerStrip:
                                  med?.unitsPerStrip ??
                                  item.unitsPerStrip ??
                                  item.unitsMultiplier,
                                category: item.category,
                              },
                              item.unitType
                            )}
                          </span>
                          <span className="tabular-nums text-[12px] font-medium text-[var(--text-secondary)]">
                            {item.baseUnitsCount}{" "}
                            {item.baseUnitsCount === 1 ? "unit" : "units"} total
                          </span>
                        </div>
                        {isRemovedFromCatalog ? (
                          <div className="mt-1 text-[12px] font-semibold text-[var(--status-rose-text)]">
                            Removed from Live Stock — remove from bill to pass
                          </div>
                        ) : exceedsLiveStock ? (
                          <div className="mt-1 text-[12px] font-semibold text-[var(--status-rose-text)]">
                            Exceeds live stock ({med.stockQuantity} in stock,{" "}
                            {remainingOtherLines} available for this line)
                          </div>
                        ) : null}
                      </div>

                      {/* Clickable Per-Row Discount Override Trigger */}
                      <button
                        type="button"
                        onClick={() => handleStartRowDiscountEdit(item)}
                        aria-expanded={isEditingDiscount}
                        aria-label={`Override discount for ${item.medicineName}`}
                        title="Click to override row discount %"
                        className={`inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-3 py-1 tabular-nums text-[11px] font-semibold transition-colors ${
                          item.manualDiscountOverride
                            ? "border border-[var(--accent-sky-border)] bg-[var(--accent-sky-soft)] text-[var(--accent-sky-text)]"
                            : item.discountPercent > 0
                              ? "bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald-text)] hover:brightness-95"
                              : "bg-white/85 text-[var(--text-secondary)] ring-1 ring-slate-900/8 hover:bg-white"
                        }`}
                      >
                        <span>
                          {item.manualDiscountOverride
                            ? `${item.discountPercent}% Custom`
                            : item.isDiscountEligible
                              ? `${item.discountPercent}% off`
                              : "Net Rate"}
                        </span>
                        <Pencil className="h-3 w-3 opacity-75" aria-hidden="true" />
                      </button>
                    </div>

                    {/* Inline Compact Row Discount Override Editor */}
                    {isEditingDiscount ? (
                      <div className="flex flex-col gap-2 rounded-xl border border-[var(--accent-sky-border)] bg-white/90 p-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <label
                            htmlFor={`row-discount-${item.lineId}`}
                            className="text-[12px] font-semibold text-[var(--text-strong-muted)]"
                          >
                            Row %
                          </label>
                          <input
                            id={`row-discount-${item.lineId}`}
                            type="number"
                            min={0}
                            max={100}
                            step={0.5}
                            value={editingDiscountValue}
                            aria-invalid={Boolean(editingDiscountError)}
                            onChange={(e) => {
                              setEditingDiscountValue(e.target.value);
                              setEditingDiscountError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleApplyRowDiscount(item.lineId);
                              } else if (e.key === "Escape") {
                                e.preventDefault();
                                setEditingDiscountLineId(null);
                                setEditingDiscountError(null);
                              }
                            }}
                            className="min-h-[44px] w-20 rounded-lg border border-slate-900/15 bg-white px-2.5 tabular-nums text-[13px] font-semibold text-[var(--text-primary)] focus:border-[var(--accent-sky)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleApplyRowDiscount(item.lineId)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[var(--accent-emerald)] px-3 text-[12px] font-semibold text-white hover:bg-[var(--accent-emerald-hover)]"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Apply</span>
                          </button>
                          {item.manualDiscountOverride ? (
                            <button
                              type="button"
                              onClick={() => handleResetRowDiscount(item.lineId)}
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-900/10 bg-white px-2.5 text-[12px] font-semibold text-[var(--text-strong-muted)] hover:bg-slate-50"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              <span>Preset</span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDiscountLineId(null);
                              setEditingDiscountError(null);
                            }}
                            aria-label="Cancel row discount override"
                            className="ml-auto flex h-11 w-11 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-slate-100"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        {editingDiscountError ? (
                          <div
                            role="alert"
                            className="text-[12px] font-semibold text-[var(--status-rose-text)]"
                          >
                            {editingDiscountError}
                          </div>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {/* Quantity Stepper + Remove */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.lineId, -1)}
                          aria-label={`Decrease quantity for ${item.medicineName}`}
                          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-900/10 bg-white/90 text-[var(--text-primary)] transition-colors hover:bg-white"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <span className="min-w-[28px] text-center tabular-nums text-[15px] font-bold text-[var(--text-primary)]">
                          {item.packQuantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.lineId, 1)}
                          aria-disabled={!canIncrement}
                          aria-label={`Increase quantity for ${item.medicineName}`}
                          className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
                            canIncrement
                              ? "border-slate-900/10 bg-white/90 text-[var(--text-primary)] hover:bg-white"
                              : "border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)] opacity-85"
                          }`}
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveLine(item.lineId)}
                          aria-label={`Remove ${item.medicineName} from bill`}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--status-rose-bg)] hover:text-[var(--status-rose-text)]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="text-right">
                        <div className="tabular-nums text-[16px] font-bold text-[var(--text-primary)]">
                          {formatRs(lineTotals.netTotal)}
                        </div>
                        {lineTotals.discountAmount > 0 ? (
                          <div className="tabular-nums text-[12px] text-[var(--text-muted)] line-through">
                            {formatRs(lineTotals.grossTotal)}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Selective Discount Pills */}
          <div className="flex flex-col gap-2.5 border-t border-slate-900/8 pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                Selective Discount
              </span>
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                Eligible items only
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {DISCOUNT_PRESETS.map((preset) => {
                const isSelected = discountPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handlePresetChange(preset.id)}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] rounded-xl border px-2 text-[14px] font-semibold tabular-nums transition-colors ${
                      isSelected
                        ? "border-[var(--accent-emerald)] bg-[var(--accent-emerald)] text-white shadow-xs"
                        : "border-slate-900/10 bg-white/75 text-[var(--text-strong-muted)] hover:bg-white"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {discountPreset === "custom" ? (
              <div className="flex flex-col gap-1.5 pt-1">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="custom-discount-input"
                    className="text-[13px] font-medium text-[var(--text-secondary)]"
                  >
                    Custom %
                  </label>
                  <input
                    id="custom-discount-input"
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={customDiscount}
                    onChange={(e) => handleCustomDiscountChange(e.target.value)}
                    onBlur={() => {
                      const clamped = computePresetRate(
                        "custom",
                        customDiscount
                      );
                      setCustomDiscount(String(clamped));
                    }}
                    className="min-h-[44px] w-28 rounded-xl border border-slate-900/12 bg-white px-3 text-[15px] font-semibold tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-sky)] focus:outline-none"
                  />
                </div>
                {customDiscountValidationNotice ? (
                  <div
                    role="status"
                    className="text-[12px] font-medium text-[var(--status-amber-text)]"
                  >
                    {customDiscountValidationNotice}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Payment Method Pills */}
          <div className="flex flex-col gap-2.5">
            <span className="text-[14px] font-semibold text-[var(--text-primary)]">
              Payment Method
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.65fr)]">
              {PAYMENT_METHODS.map((method) => {
                const Icon = method.icon;
                const isSelected = paymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setPaymentMethod(method.id)}
                    aria-pressed={isSelected}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-[13px] font-semibold transition-colors ${
                      isSelected
                        ? "border-[var(--accent-sky)] bg-[var(--accent-sky-soft)] text-[var(--accent-sky-text)]"
                        : "border-slate-900/10 bg-white/75 text-[var(--text-strong-muted)] hover:bg-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{method.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Totals & Pass Bill CTA */}
          <div className="flex flex-col gap-3 border-t border-slate-900/8 pt-4">
            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--text-secondary)]">
                Subtotal
              </span>
              <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                {formatRs(totals.subtotal)}
              </span>
            </div>

            <div className="flex items-center justify-between text-[14px]">
              <span className="font-medium text-[var(--text-secondary)]">
                Discount Saved
              </span>
              <span className="tabular-nums font-semibold text-[var(--accent-emerald-text)]">
                -{formatRs(totals.discountAmount)}
              </span>
            </div>

            <div className="flex items-baseline justify-between border-t border-slate-900/8 pt-3">
              <span className="text-[16px] font-bold text-[var(--text-primary)]">
                Grand Total
              </span>
              <span className="tabular-nums text-[28px] font-bold leading-none tracking-[-0.025em] text-[var(--text-primary)] sm:text-[32px]">
                {formatRs(totals.totalAmount)}
              </span>
            </div>

            {hasOverLimitLine && syncedCart.length > 0 ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--status-rose-text)]"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {removedCartLineIds.length > 0
                      ? "Remove unavailable items or adjust quantities to match Live Stock."
                      : "Adjust item quantities to match current Live Stock before passing bill."}
                  </span>
                </div>
                {removedCartLineIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleRemoveUnavailableLines}
                    className="min-h-[44px] rounded-lg bg-[var(--status-rose)] px-3 text-[12px] font-semibold text-white hover:opacity-95"
                  >
                    Remove unavailable
                  </button>
                ) : null}
              </div>
            ) : null}

            {billError ? (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--status-rose-text)]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{billError}</span>
              </div>
            ) : null}

            {billSuccessBanner ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 rounded-xl border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--accent-emerald-text)]"
              >
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{billSuccessBanner}</span>
              </div>
            ) : null}

            <button
              type="button"
              disabled={syncedCart.length === 0 || hasOverLimitLine}
              onClick={handlePassBill}
              className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-[var(--accent-emerald)] px-5 text-[16px] font-semibold text-white shadow-sm transition-colors hover:bg-[var(--accent-emerald-hover)] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              <ReceiptText className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Pass Bill</span>
              <kbd className="ml-1 hidden rounded bg-black/12 px-2 py-0.5 font-mono text-[11px] font-medium text-inherit sm:inline-block">
                F9 / Ctrl+Enter
              </kbd>
            </button>
          </div>
        </GlassSurface>
      </div>
    </section>
  );
}
