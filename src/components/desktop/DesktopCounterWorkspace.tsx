"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Banknote,
  Calculator,
  Check,
  LayoutGrid,
  Loader2,
  Minus,
  Monitor,
  PackagePlus,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  CapsuleStockMeter,
  CashPaymentIcon,
  DebitCardPaymentIcon,
  JazzCashPaymentIcon,
  MedicineStudioVisual,
} from "@/components/pos/MedicineAndPaymentVisuals";
import type { BackendSyncStatus } from "@/lib/pos-api-client";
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
  passBillAtomic,
  roundCurrency,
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
  SaleRecord,
  SoldUnitType,
} from "@/types/pos";

export type DesktopDisplayMode = "visual-strips" | "excel-sheet";

export type SymptomFilterId =
  | "all"
  | "fever-pain"
  | "antibiotic"
  | "stomach"
  | "sugar-heart"
  | "first-aid"
  | "low-stock";

export interface DesktopCounterWorkspaceProps {
  medicines: Medicine[];
  sales: SaleRecord[];
  todaySalesRs: number;
  lowStockCount: number;
  nextInvoiceNumber: string;
  syncStatus: BackendSyncStatus;
  isResetting: boolean;
  onResetDemo: () => Promise<void>;
  onPassBill: (payload: {
    cart: CartItem[];
    presetDiscountRate: number;
    paymentMethod: PaymentMethod;
    discountLabel: string;
  }) => Promise<PassBillResult>;
  onRestock: (
    medicineId: string,
    deltaBaseUnits: number
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onPrintReceipt: (sale: SaleRecord) => void;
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

const SYMPTOM_FILTERS: Array<{
  id: SymptomFilterId;
  title: string;
  urduHint: string;
  badgeColor: string;
}> = [
  {
    id: "all",
    title: "All Items",
    urduHint: "Tamam Dawaiyan",
    badgeColor: "bg-[#141519] text-[#E4F774]",
  },
  {
    id: "fever-pain",
    title: "Fever & Pain",
    urduHint: "Bukhar / Dard",
    badgeColor: "bg-blue-100 text-blue-900",
  },
  {
    id: "antibiotic",
    title: "Antibiotic",
    urduHint: "Infection",
    badgeColor: "bg-purple-100 text-purple-900",
  },
  {
    id: "stomach",
    title: "Stomach & Gas",
    urduHint: "Maida / Acidity",
    badgeColor: "bg-emerald-100 text-emerald-900",
  },
  {
    id: "sugar-heart",
    title: "Sugar & Critical",
    urduHint: "Insulin / Blood",
    badgeColor: "bg-rose-100 text-rose-900",
  },
  {
    id: "first-aid",
    title: "Drops, Cream & Syringe",
    urduHint: "Malham / Drops",
    badgeColor: "bg-amber-100 text-amber-950",
  },
  {
    id: "low-stock",
    title: "Low / Out Stock",
    urduHint: "Kam Stock",
    badgeColor: "bg-[#E4F774] text-[#141519]",
  },
];

const DISCOUNT_PRESETS: Array<{ id: DiscountPreset; label: string }> = [
  { id: "0", label: "0%" },
  { id: "10", label: "10%" },
  { id: "12", label: "12%" },
  { id: "custom", label: "Custom" },
];

const PKR_NOTE_PRESETS = [100, 500, 1000, 5000] as const;

function getMedicineSymptomBucket(med: Medicine): {
  bucket: SymptomFilterId;
  urduPurpose: string;
  borderAccent: string;
} {
  const haystack = `${med.name} ${med.genericName}`.toLowerCase();
  if (
    haystack.includes("brufen") ||
    haystack.includes("ibuprofen") ||
    haystack.includes("panadol") ||
    haystack.includes("paracetamol") ||
    haystack.includes("calpol") ||
    haystack.includes("disprin") ||
    haystack.includes("aspirin")
  ) {
    return {
      bucket: "fever-pain",
      urduPurpose: "Bukhar / Dard (Fever & Pain)",
      borderAccent: "border-l-blue-600",
    };
  }
  if (
    haystack.includes("augmentin") ||
    haystack.includes("amox") ||
    haystack.includes("ceftriaxone") ||
    haystack.includes("flagyl") ||
    haystack.includes("metronidazole")
  ) {
    return {
      bucket: "antibiotic",
      urduPurpose: "Infection / Antibiotic",
      borderAccent: "border-l-purple-600",
    };
  }
  if (
    haystack.includes("risek") ||
    haystack.includes("omeprazole") ||
    haystack.includes("gaviscon") ||
    haystack.includes("alginate")
  ) {
    return {
      bucket: "stomach",
      urduPurpose: "Maida / Acidity (Stomach)",
      borderAccent: "border-l-emerald-600",
    };
  }
  if (
    haystack.includes("humulin") ||
    haystack.includes("insulin") ||
    haystack.includes("clexane") ||
    haystack.includes("enoxaparin")
  ) {
    return {
      bucket: "sugar-heart",
      urduPurpose: "Sugar / Critical Injection",
      borderAccent: "border-l-rose-600",
    };
  }
  return {
    bucket: "first-aid",
    urduPurpose:
      med.category === "Drops"
        ? "Aankh / Eye Drops"
        : med.category === "Cream"
          ? "Zakham / Skin Ointment"
          : "First Aid / Surgical",
    borderAccent: "border-l-amber-500",
  };
}

function strictParseNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function computePresetRate(
  preset: DiscountPreset,
  customValue: string
): number {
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

export function DesktopCounterWorkspace({
  medicines,
  sales,
  todaySalesRs,
  lowStockCount,
  nextInvoiceNumber,
  syncStatus,
  isResetting,
  onResetDemo,
  onPassBill,
  onRestock,
  onPrintReceipt,
}: DesktopCounterWorkspaceProps) {
  const [displayMode, setDisplayMode] =
    useState<DesktopDisplayMode>("visual-strips");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    "All" | MedicineCategory
  >("All");
  const [symptomFilter, setSymptomFilter] = useState<SymptomFilterId>("all");
  const [unitSelectionById, setUnitSelectionById] = useState<
    Record<string, SoldUnitType>
  >({});
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountPreset, setDiscountPreset] = useState<DiscountPreset>("0");
  const [customDiscount, setCustomDiscount] = useState<string>("5");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Cash");
  const [cashReceivedInput, setCashReceivedInput] = useState<string>("");
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [restockingMedId, setRestockingMedId] = useState<string | null>(null);
  const [lastAddedLineId, setLastAddedLineId] = useState<string | null>(null);
  const [stockNotice, setStockNotice] = useState<string | null>(null);
  const [billError, setBillError] = useState<string | null>(null);
  const [billSuccessBanner, setBillSuccessBanner] = useState<string | null>(
    null
  );
  const [isPassingBill, setIsPassingBill] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const rowElementRefs = useRef<Map<string, HTMLElement>>(new Map());
  const currentBillPanelRef = useRef<HTMLDivElement>(null);
  const cartItemsListRef = useRef<HTMLUListElement>(null);
  const isSubmittingBillRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playPosTone = useCallback(
    (kind: "add" | "checkout" | "warn") => {
      if (!soundEnabled || typeof window === "undefined") return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtx();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") {
          void ctx.resume();
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        const now = ctx.currentTime;
        if (kind === "add") {
          osc.type = "sine";
          osc.frequency.setValueAtTime(880, now);
          gain.gain.setValueAtTime(0.06, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
          osc.start(now);
          osc.stop(now + 0.085);
        } else if (kind === "checkout") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(660, now);
          osc.frequency.setValueAtTime(990, now + 0.08);
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
          osc.start(now);
          osc.stop(now + 0.23);
        } else {
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(240, now);
          gain.gain.setValueAtTime(0.05, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          osc.start(now);
          osc.stop(now + 0.15);
        }
      } catch {
        // Ignore audio policy restrictions
      }
    },
    [soundEnabled]
  );

  const activeDiscountRate = useMemo(
    () => computePresetRate(discountPreset, customDiscount),
    [discountPreset, customDiscount]
  );

  const syncedCart = useMemo(
    () => syncCartWithMedicines(cart, medicines, activeDiscountRate),
    [cart, medicines, activeDiscountRate]
  );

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
      if (
        selectedCategory !== "All" &&
        medicine.category !== selectedCategory
      ) {
        return false;
      }
      if (symptomFilter === "low-stock") {
        const status = getStockStatus(medicine);
        if (status !== "low" && status !== "out") return false;
      } else if (symptomFilter !== "all") {
        const { bucket } = getMedicineSymptomBucket(medicine);
        if (bucket !== symptomFilter) return false;
      }
      if (!query) return true;
      const { urduPurpose } = getMedicineSymptomBucket(medicine);
      return (
        medicine.name.toLowerCase().includes(query) ||
        medicine.genericName.toLowerCase().includes(query) ||
        medicine.category.toLowerCase().includes(query) ||
        urduPurpose.toLowerCase().includes(query)
      );
    });
  }, [medicines, searchQuery, selectedCategory, symptomFilter]);

  const safeHighlightedIndex =
    filteredMedicines.length === 0
      ? -1
      : Math.min(highlightedIndex, filteredMedicines.length - 1);

  const totals = useMemo(() => calculateCartTotals(syncedCart), [syncedCart]);

  // Baqaya (Cash Change) Calculation
  const cashChangeSummary = useMemo(() => {
    const parsedCash = strictParseNumber(cashReceivedInput);
    if (parsedCash === null || parsedCash <= 0) {
      return {
        hasInput: false,
        received: 0,
        changeToReturn: 0,
        shortfall: 0,
      };
    }
    const diff = roundCurrency(parsedCash - totals.totalAmount);
    return {
      hasInput: true,
      received: roundCurrency(parsedCash),
      changeToReturn: diff >= 0 ? diff : 0,
      shortfall: diff < 0 ? Math.abs(diff) : 0,
    };
  }, [cashReceivedInput, totals.totalAmount]);

  const getEffectiveSelectedUnit = useCallback(
    (medicine: Medicine, remainingAvailable: number): SoldUnitType => {
      const availableUnits = getAvailableUnits(medicine);
      const explicitChoice = unitSelectionById[medicine.id];
      if (explicitChoice && availableUnits.includes(explicitChoice)) {
        const mult = getUnitMultiplier(medicine, explicitChoice);
        if (remainingAvailable === 0 || mult <= remainingAvailable) {
          return explicitChoice;
        }
      }
      return getDefaultSelectedUnit(medicine, remainingAvailable);
    },
    [unitSelectionById]
  );

  const handleAddUnitToCart = useCallback(
    (medicine: Medicine, explicitUnit?: SoldUnitType) => {
      const reserved = reservedByMedicineId.get(medicine.id) ?? 0;
      const remainingAvailable = Math.max(0, medicine.stockQuantity - reserved);
      const chosenUnit =
        explicitUnit ?? getEffectiveSelectedUnit(medicine, remainingAvailable);

      if (explicitUnit) {
        setUnitSelectionById((prev) => ({
          ...prev,
          [medicine.id]: explicitUnit,
        }));
      }

      const result = addMedicineToCart(
        syncedCart,
        medicine,
        chosenUnit,
        activeDiscountRate
      );

      if (!result.ok) {
        playPosTone("warn");
        setStockNotice(result.error);
        setBillError(null);
        return;
      }

      playPosTone("add");
      const targetLineId = `line-${medicine.id}-${chosenUnit.toLowerCase()}`;
      setLastAddedLineId(targetLineId);
      window.setTimeout(() => {
        setLastAddedLineId((curr) =>
          curr === targetLineId ? null : curr
        );
      }, 650);

      setCart(result.cart);
      setStockNotice(null);
      setBillError(null);
      setBillSuccessBanner(null);
    },
    [
      activeDiscountRate,
      getEffectiveSelectedUnit,
      playPosTone,
      reservedByMedicineId,
      syncedCart,
    ]
  );

  const handleUpdateQty = (lineId: string, delta: number) => {
    const line = syncedCart.find((item) => item.lineId === lineId);
    const medicine = line ? medicineById.get(line.medicineId) : undefined;
    const result = updateCartLineQuantity(syncedCart, medicine, lineId, delta);

    if (!result.ok) {
      playPosTone("warn");
      setStockNotice(result.error);
      return;
    }

    playPosTone("add");
    setCart(result.cart);
    setStockNotice(null);
    setBillError(null);
  };

  const handleRemoveLine = (lineId: string) => {
    setCart((prev) =>
      syncCartWithMedicines(prev, medicines, activeDiscountRate).filter(
        (item) => item.lineId !== lineId
      )
    );
    setStockNotice(null);
    setBillError(null);
  };

  const handlePresetChange = (preset: DiscountPreset) => {
    const nextPreset: DiscountPreset =
      discountPreset === preset && preset !== "0" ? "0" : preset;
    setDiscountPreset(nextPreset);
    const nextRate = computePresetRate(nextPreset, customDiscount);
    setCart((prev) =>
      applyDiscountPresetToCart(
        syncCartWithMedicines(prev, medicines, activeDiscountRate),
        nextRate
      )
    );
  };

  const handleClearBillAndDiscounts = () => {
    setCart([]);
    setDiscountPreset("0");
    setCustomDiscount("5");
    setPaymentMethod("Cash");
    setCashReceivedInput("");
    setStockNotice(null);
    setBillError(null);
    setBillSuccessBanner(null);
  };

  const handleScrollCurrentBill = (direction: "up" | "down") => {
    const delta = direction === "up" ? -180 : 180;
    const listEl = cartItemsListRef.current;
    if (
      listEl &&
      listEl.scrollHeight > listEl.clientHeight + 4 &&
      ((direction === "up" && listEl.scrollTop > 0) ||
        (direction === "down" &&
          listEl.scrollTop + listEl.clientHeight < listEl.scrollHeight - 2))
    ) {
      listEl.scrollBy({ top: delta, behavior: "smooth" });
      return;
    }
    currentBillPanelRef.current?.scrollBy({ top: delta, behavior: "smooth" });
  };

  const handleInlineQuickRestock = async (
    medicine: Medicine,
    deltaUnits: number,
    label: string
  ) => {
    if (restockingMedId) return;
    setRestockingMedId(medicine.id);
    const res = await onRestock(medicine.id, deltaUnits);
    setRestockingMedId(null);
    if (!res.ok) {
      playPosTone("warn");
      setStockNotice(res.error);
      return;
    }
    playPosTone("add");
    setBillSuccessBanner(
      `Restocked ${medicine.name}: +${label} (${medicine.stockQuantity + deltaUnits} units in stock)`
    );
  };

  const handlePassBill = useCallback(async () => {
    if (isSubmittingBillRef.current || syncedCart.length === 0) return;
    isSubmittingBillRef.current = true;
    setIsPassingBill(true);
    setBillError(null);

    const discountLabel = buildDiscountLabel(
      discountPreset,
      activeDiscountRate,
      syncedCart
    );

    const preflight = passBillAtomic(
      medicines,
      syncedCart,
      paymentMethod,
      discountLabel,
      nextInvoiceNumber
    );
    if (!preflight.ok) {
      isSubmittingBillRef.current = false;
      setIsPassingBill(false);
      playPosTone("warn");
      setBillError(preflight.error);
      return;
    }

    try {
      const result = await onPassBill({
        cart: syncedCart,
        presetDiscountRate: activeDiscountRate,
        paymentMethod,
        discountLabel,
      });

      if (!result.ok) {
        isSubmittingBillRef.current = false;
        setIsPassingBill(false);
        playPosTone("warn");
        setBillError(result.error);
        return;
      }

      playPosTone("checkout");
      setCart([]);
      setDiscountPreset("0");
      setCustomDiscount("5");
      setPaymentMethod("Cash");
      setCashReceivedInput("");
      setStockNotice(null);
      setBillError(null);
      setIsPassingBill(false);
      isSubmittingBillRef.current = false;
      setBillSuccessBanner(
        `${result.sale.invoiceNumber} passed · ${formatRs(result.sale.totalAmount)}`
      );
    } catch {
      isSubmittingBillRef.current = false;
      setIsPassingBill(false);
      playPosTone("warn");
      setBillError(
        "Unable to complete checkout. Check connection and try again."
      );
    }
  }, [
    activeDiscountRate,
    discountPreset,
    medicines,
    nextInvoiceNumber,
    onPassBill,
    paymentMethod,
    playPosTone,
    syncedCart,
  ]);

  // Desktop Hardware Keyboard Shortcuts (F2, F4, F5/F6/F7, F9, Up/Down, L/P/B, Enter)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;

      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName ?? "";
      const isEditable =
        tagName === "INPUT" ||
        tagName === "TEXTAREA" ||
        tagName === "SELECT" ||
        Boolean(target?.isContentEditable);

      if (event.key === "F2" || (event.key === "/" && !isEditable)) {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (event.key === "F4") {
        event.preventDefault();
        setDisplayMode((prev) =>
          prev === "visual-strips" ? "excel-sheet" : "visual-strips"
        );
        return;
      }

      if (event.key === "F5") {
        event.preventDefault();
        setPaymentMethod("Cash");
        return;
      }
      if (event.key === "F6") {
        event.preventDefault();
        setPaymentMethod("Debit Card");
        return;
      }
      if (event.key === "F7") {
        event.preventDefault();
        setPaymentMethod("JazzCash");
        return;
      }

      if (
        event.key === "F9" ||
        ((event.ctrlKey || event.metaKey) && event.key === "Enter")
      ) {
        if (syncedCart.length > 0 && !isPassingBill) {
          event.preventDefault();
          void handlePassBill();
        }
        return;
      }

      if (!isEditable && filteredMedicines.length > 0) {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const delta = event.key === "ArrowDown" ? 1 : -1;
          const base =
            safeHighlightedIndex >= 0 &&
            safeHighlightedIndex < filteredMedicines.length
              ? safeHighlightedIndex
              : 0;
          const next =
            (base + delta + filteredMedicines.length) %
            filteredMedicines.length;
          setHighlightedIndex(next);
          const nextMed = filteredMedicines[next];
          if (nextMed) {
            rowElementRefs.current
              .get(nextMed.id)
              ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
          }
          return;
        }

        const activeMed = filteredMedicines[safeHighlightedIndex];
        if (activeMed) {
          if (event.key === "Enter") {
            event.preventDefault();
            handleAddUnitToCart(activeMed);
            return;
          }
          if (event.key.toLowerCase() === "l") {
            event.preventDefault();
            handleAddUnitToCart(activeMed, "LOOSE");
            return;
          }
          if (
            event.key.toLowerCase() === "p" &&
            activeMed.unitsPerStrip > 1
          ) {
            event.preventDefault();
            handleAddUnitToCart(activeMed, "STRIP");
            return;
          }
          if (
            event.key.toLowerCase() === "b" &&
            activeMed.stripsPerBox > 1
          ) {
            event.preventDefault();
            handleAddUnitToCart(activeMed, "BOX");
            return;
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    filteredMedicines,
    handleAddUnitToCart,
    handlePassBill,
    isPassingBill,
    safeHighlightedIndex,
    syncedCart.length,
  ]);

  const latestSale = sales[0] ?? null;

  return (
    <div className="no-print mx-auto flex min-h-screen w-full max-w-[1600px] flex-col p-2 sm:p-3">
      <div className="medpulse-board-shell flex flex-1 flex-col gap-3.5 rounded-[24px] p-3 sm:rounded-[28px] sm:p-4">
        {/* TOP WINDOWS DESKTOP COUNTER APP BAR */}
        <header className="obsidian-rail flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-4 py-3 text-white">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-[#E4F774]">
              <Monitor className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[16px] font-extrabold tracking-[-0.02em] text-white sm:text-[18px]">
                  MedPulse Counter Desktop POS
                </h1>
                <span className="rounded-full bg-[#E4F774] px-2.5 py-0.5 text-[11px] font-extrabold text-[#141519]">
                  Phase 2 · Smart Counter
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/90">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${
                      syncStatus === "live"
                        ? "bg-[#E4F774]"
                        : syncStatus === "connecting"
                          ? "bg-amber-400"
                          : "bg-rose-400"
                    }`}
                  />
                  {syncStatus === "live"
                    ? "Live Stock Connected"
                    : syncStatus === "connecting"
                      ? "Connecting…"
                      : "Offline Local Mode"}
                </span>
              </div>
              <p className="text-[12px] font-medium text-white/70">
                1-Tap Low-Literacy Visual Billing + Pro Excel Matrix Sheet ·
                Real-time Stock Deduction (10 → 8)
              </p>
            </div>
          </div>

          {/* Right Controls: Mode Toggle (Smart Visual Strips vs Excel Sheet), Sound, Today Revenue, Web View Link */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Dual-Mode Toggle: Smart Visual Strips (Easy) vs Excel Sheet (Pro) */}
            <div
              role="group"
              aria-label="Desktop counter display mode"
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 p-1"
            >
              <button
                type="button"
                onClick={() => setDisplayMode("visual-strips")}
                aria-pressed={displayMode === "visual-strips"}
                className={`tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[12px] font-bold ${
                  displayMode === "visual-strips"
                    ? "bg-[#E4F774] text-[#141519] shadow-xs"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Smart Visual Strips (Easy)</span>
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode("excel-sheet")}
                aria-pressed={displayMode === "excel-sheet"}
                className={`tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[12px] font-bold ${
                  displayMode === "excel-sheet"
                    ? "bg-[#E4F774] text-[#141519] shadow-xs"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Excel Sheet (Pro · F4)</span>
              </button>
            </div>

            {/* Today Sales Chip */}
            <div className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 text-[12px] font-bold text-white">
              <Banknote
                className="h-4 w-4 text-[#E4F774]"
                aria-hidden="true"
              />
              <span>Today:</span>
              <span className="tabular-nums text-[#E4F774]">
                {formatRs(todaySalesRs)}
              </span>
            </div>

            {/* POS Scanner Sound Toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              aria-pressed={soundEnabled}
              title="Toggle POS scanner sound beep"
              className="tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 text-[12px] font-semibold text-white hover:bg-white/20"
            >
              {soundEnabled ? (
                <Volume2
                  className="h-4 w-4 text-[#E4F774]"
                  aria-hidden="true"
                />
              ) : (
                <VolumeX className="h-4 w-4 text-white/60" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? "Beep On" : "Muted"}
              </span>
            </button>

            {/* Reset Demo Button */}
            <button
              type="button"
              onClick={() => void onResetDemo()}
              disabled={isResetting}
              className="tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 text-[12px] font-semibold text-white hover:bg-white/20 disabled:opacity-50"
            >
              <RotateCcw
                className={`h-3.5 w-3.5 ${isResetting ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Reset Demo</span>
            </button>

            {/* Switch Back to Web Dashboard */}
            <Link
              href="/"
              className="tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white px-3.5 text-[12px] font-extrabold text-[#141519] hover:bg-[#E4F774]"
            >
              <span>Web Dashboard</span>
            </Link>
          </div>
        </header>

        {/* MAIN SPLIT COUNTER WORKSPACE: LEFT (62% CATALOG/EXCEL) + RIGHT (38% BILL & BAQAYA CALCULATOR) */}
        <div className="grid flex-1 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3.2fr)_minmax(370px,2fr)]">
          {/* LEFT PANE: Search Formula Bar + Bilingual Symptom Chips + Dual-Mode Counter Grid */}
          <div className="flex min-w-0 flex-col gap-3">
            {/* Search & Low-Literacy Bilingual Symptom Filter Bar */}
            <div className="porcelain-card flex flex-col gap-3 rounded-[20px] p-3.5">
              {/* Top Search Row */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <search className="relative flex flex-1 items-center">
                  <Search
                    aria-hidden="true"
                    strokeWidth={2}
                    className="pointer-events-none absolute left-3.5 h-5 w-5 text-[#141519]"
                  />
                  <input
                    ref={searchInputRef}
                    type="search"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setHighlightedIndex(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        const targetMed =
                          filteredMedicines[safeHighlightedIndex];
                        if (targetMed) {
                          e.preventDefault();
                          handleAddUnitToCart(targetMed);
                        }
                      } else if (e.key === "Escape" && searchQuery) {
                        e.preventDefault();
                        setSearchQuery("");
                        setHighlightedIndex(0);
                      }
                    }}
                    aria-label="Search medicine by name, generic formula, or Urdu symptom (e.g. Bukhar, Dard, Maida)"
                    placeholder="Type medicine name, formula, or purpose (e.g. Brufen, Bukhar, Dard, Maida)…"
                    className="min-h-[46px] w-full rounded-full border-2 border-[#141519]/20 bg-white pl-11 pr-24 text-[15px] font-semibold text-[#141519] placeholder:text-[var(--text-muted)] shadow-2xs focus:border-[#141519] focus:outline-none"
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
                      className="tactile-press absolute right-2 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-[#141519] hover:bg-slate-200"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <div className="pointer-events-none absolute right-3 hidden items-center gap-1 sm:flex">
                      <kbd className="rounded-md border border-slate-900/15 bg-[#F2F3F0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#141519]">
                        F2
                      </kbd>
                      <kbd className="rounded-md border border-slate-900/15 bg-[#F2F3F0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#141519]">
                        Enter ↵
                      </kbd>
                    </div>
                  )}
                </search>

                {/* Category Pill Filter */}
                <div
                  role="group"
                  aria-label="Filter by medicine form"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {CATEGORIES.map((cat) => {
                    const isSelected = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setSelectedCategory(cat);
                          setHighlightedIndex(0);
                        }}
                        aria-pressed={isSelected}
                        className={`tactile-press min-h-[36px] rounded-full px-3 text-[12px] font-bold ${
                          isSelected
                            ? "bg-[#141519] text-[#E4F774]"
                            : "border border-slate-900/10 bg-white text-[#272932] hover:bg-[#E4F774]/40"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Low-Literacy Visual Symptom / Roman-Urdu Quick Filter Chips */}
              <div
                role="group"
                aria-label="Quick filter by symptom or purpose"
                className="flex flex-wrap items-center gap-1.5 border-t border-slate-900/6 pt-2.5"
              >
                <span className="mr-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                  Easy Filter:
                </span>
                {SYMPTOM_FILTERS.map((chip) => {
                  const isSelected = symptomFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => {
                        setSymptomFilter(chip.id);
                        setHighlightedIndex(0);
                      }}
                      aria-pressed={isSelected}
                      className={`tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-bold transition-all ${
                        isSelected
                          ? "border-[#141519] bg-[#141519] text-white shadow-xs"
                          : "border-slate-900/10 bg-white text-[#141519] hover:border-[#141519]/30 hover:bg-[#F2F3F0]"
                      }`}
                    >
                      <span>{chip.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          isSelected
                            ? "bg-[#E4F774] text-[#141519]"
                            : chip.badgeColor
                        }`}
                      >
                        {chip.urduHint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {stockNotice ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-between gap-3 rounded-[16px] border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] px-4 py-2.5 text-[13px] font-bold text-[var(--status-amber-text)]"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{stockNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStockNotice(null)}
                  aria-label="Dismiss stock warning"
                  className="tactile-press flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : null}

            {/* MAIN CATALOG AREA: MODE 1 (SMART VISUAL STRIPS) OR MODE 2 (EXCEL MATRIX SHEET) */}
            {filteredMedicines.length === 0 ? (
              <div className="porcelain-card flex flex-col items-center justify-center gap-3 rounded-[20px] py-12 text-center">
                <p className="text-[16px] font-bold text-[#141519]">
                  No medicines match this filter
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCategory("All");
                    setSymptomFilter("all");
                    setHighlightedIndex(0);
                  }}
                  className="tactile-press min-h-[42px] rounded-full bg-[#141519] px-5 text-[13px] font-bold text-[#E4F774]"
                >
                  Show All 14 Medicines
                </button>
              </div>
            ) : displayMode === "visual-strips" ? (
              /* ============================================================
               * MODE 1: 2026 NEXT-GEN "SMART VISUAL STRIPS" (LOW-LITERACY EASY MODE)
               * 1-Click Direct Unit Buttons (+1 Loose / +1 Tablet Pack / +1 Full Box)
               * + Live "Before -> After Bill" Stock Deduction Pill + Color-Coded Category Edge
               * ============================================================ */
              <div
                role="list"
                aria-label="Smart visual medicine strips"
                className="mini-scrollbar flex max-h-[calc(100dvh-250px)] flex-col gap-2.5 overflow-y-auto overscroll-contain pr-1"
              >
                {filteredMedicines.map((medicine, index) => {
                  const reserved = reservedByMedicineId.get(medicine.id) ?? 0;
                  const remainingAvailable = Math.max(
                    0,
                    medicine.stockQuantity - reserved
                  );
                  const stockStatus = getStockStatus(medicine);
                  const isOutOfStock = stockStatus === "out";
                  const isLowStock = stockStatus === "low";
                  const isHighlighted = index === safeHighlightedIndex;
                  const isInCart = reserved > 0;
                  const availableUnits = getAvailableUnits(medicine);
                  const { urduPurpose, borderAccent } =
                    getMedicineSymptomBucket(medicine);
                  const stripUnits = getUnitMultiplier(medicine, "STRIP");
                  const boxUnits = getUnitMultiplier(medicine, "BOX");
                  const fullBoxCap = Math.max(
                    medicine.minStockThreshold * 3,
                    medicine.unitsPerStrip * medicine.stripsPerBox
                  );

                  return (
                    <div
                      key={medicine.id}
                      role="listitem"
                      ref={(el: HTMLDivElement | null) => {
                        if (el) {
                          rowElementRefs.current.set(medicine.id, el);
                        } else {
                          rowElementRefs.current.delete(medicine.id);
                        }
                      }}
                      onClick={() => setHighlightedIndex(index)}
                      className={`porcelain-card flex flex-col justify-between gap-3 rounded-[18px] border-l-[6px] ${borderAccent} p-3 transition-all sm:flex-row sm:items-center ${
                        isInCart
                          ? "bg-[#E4F774]/25 ring-2 ring-[#141519]"
                          : isHighlighted
                            ? "ring-2 ring-[#141519]/45"
                            : ""
                      } ${isOutOfStock ? "opacity-75" : ""}`}
                    >
                      {/* Left Section: Row # + 3D Category Icon + Name + Roman-Urdu Purpose Badge */}
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#141519]/8 font-mono text-[11px] font-extrabold text-[#141519] sm:flex">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <MedicineStudioVisual
                          category={medicine.category}
                          isHighlighted={isHighlighted}
                          isInCart={isInCart}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h2 className="text-[16px] font-extrabold text-[#141519]">
                              {medicine.name}
                            </h2>
                            <span className="rounded-full bg-[#141519]/8 px-2 py-0.5 text-[11px] font-bold text-[#141519]">
                              {medicine.category}
                            </span>
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#272932] shadow-2xs">
                              {urduPurpose}
                            </span>
                            {!medicine.isDiscountEligible ? (
                              <span className="rounded-full border border-slate-900/15 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-[#141519]">
                                Net Rate
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] font-medium text-[var(--text-secondary)]">
                            <span>{medicine.genericName}</span>
                            <span>·</span>
                            <span className="tabular-nums font-bold text-[#141519]">
                              {formatPackBreakdown(
                                medicine.stockQuantity,
                                medicine
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Middle Section: Traffic-Light Live Stock + Before -> After Bill Deduction Pill */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:flex-col sm:items-end sm:gap-1">
                        {isOutOfStock ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3 py-1 text-[12px] font-extrabold text-[var(--status-rose-text)]">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            Out of Stock (0)
                          </span>
                        ) : isLowStock ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#141519]/25 bg-[#E4F774] px-3 py-1 tabular-nums text-[12px] font-extrabold text-[#141519]">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            {medicine.stockQuantity} in Stock (Low)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/25 bg-emerald-50 px-3 py-1 tabular-nums text-[12px] font-extrabold text-emerald-900">
                            <span
                              aria-hidden="true"
                              className="h-2 w-2 rounded-full bg-emerald-600"
                            />
                            {medicine.stockQuantity} in Stock
                          </span>
                        )}

                        {/* Live Before -> After Deduction Preview */}
                        {reserved > 0 ? (
                          <span className="rounded-full bg-[#141519] px-2.5 py-0.5 tabular-nums text-[11px] font-extrabold text-[#E4F774]">
                            {medicine.stockQuantity} − {reserved} in bill ={" "}
                            {remainingAvailable} Left
                          </span>
                        ) : (
                          <CapsuleStockMeter
                            current={medicine.stockQuantity}
                            max={fullBoxCap}
                            segments={6}
                            status={stockStatus}
                            size="sm"
                          />
                        )}
                      </div>

                      {/* Right Section: 1-Click Direct Add Unit Buttons (+1 Loose / +1 Pack / +1 Box) + Quick Restock */}
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {availableUnits.map((unitType) => {
                          const mult = getUnitMultiplier(medicine, unitType);
                          const price = medicine.unitPrice * mult;
                          const canAdd =
                            !isOutOfStock && remainingAvailable >= mult;
                          const label = getUnitLabel(medicine, unitType);

                          return (
                            <button
                              key={unitType}
                              type="button"
                              disabled={!canAdd}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddUnitToCart(medicine, unitType);
                              }}
                              title={
                                canAdd
                                  ? `Click to add 1 ${label} (${mult} units) for ${formatRs(price)}`
                                  : `Needs ${mult} units (${remainingAvailable} available)`
                              }
                              className={`tactile-press flex min-h-[44px] min-w-[96px] flex-col items-center justify-center rounded-[13px] border px-2.5 py-1 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                                unitType === "STRIP"
                                  ? "border-[#141519] bg-[#141519] text-white hover:bg-[#E4F774] hover:text-[#141519]"
                                  : "border-slate-900/15 bg-white text-[#141519] hover:border-[#141519] hover:bg-[#E4F774]"
                              }`}
                            >
                              <span className="text-[11px] font-extrabold leading-tight">
                                +1 {label}
                              </span>
                              <span
                                className={`tabular-nums text-[11px] font-bold ${
                                  unitType === "STRIP"
                                    ? "text-[#E4F774] group-hover:text-[#141519]"
                                    : "text-[var(--text-secondary)]"
                                }`}
                              >
                                {formatRs(price)}
                                {mult > 1 ? ` (${mult}u)` : ""}
                              </span>
                            </button>
                          );
                        })}

                        {/* 1-Click Quick Restock Button */}
                        <button
                          type="button"
                          disabled={restockingMedId === medicine.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            const restockAmount =
                              stripUnits > 1
                                ? stripUnits
                                : boxUnits > 1
                                  ? boxUnits
                                  : 10;
                            const restockLabel =
                              stripUnits > 1
                                ? `1 Tablet Pack (+${stripUnits})`
                                : boxUnits > 1
                                  ? `1 Full Box (+${boxUnits})`
                                  : "10 Units";
                            void handleInlineQuickRestock(
                              medicine,
                              restockAmount,
                              restockLabel
                            );
                          }}
                          title="Quick Restock (+1 Pack or +10 Units)"
                          className="tactile-press inline-flex min-h-[44px] items-center gap-1 rounded-[13px] border border-emerald-700/20 bg-emerald-50 px-2.5 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                        >
                          {restockingMedId === medicine.id ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <PackagePlus
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                          <span>
                            +{stripUnits > 1 ? stripUnits : boxUnits > 1 ? boxUnits : 10}u
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* ============================================================
               * MODE 2: PRO EXCEL MATRIX SHEET (MARG ERP / CANDELA SPREADSHEET MODE)
               * Frozen Headers, Crisp Excel Cell Gridlines, Before -> After Stock Column
               * ============================================================ */
              <div className="porcelain-card overflow-hidden rounded-[20px] border border-slate-900/15">
                <div className="mini-scrollbar max-h-[calc(100dvh-250px)] overflow-auto overscroll-contain">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <caption className="sr-only">
                      Excel matrix counter billing and live stock sheet
                    </caption>
                    <thead className="sticky top-0 z-10 bg-[#141519] text-[11px] font-extrabold uppercase tracking-wider text-white">
                      <tr>
                        <th className="border-r border-white/15 px-2.5 py-2.5 text-center">
                          #
                        </th>
                        <th className="border-r border-white/15 px-3 py-2.5">
                          Medicine &amp; Form
                        </th>
                        <th className="border-r border-white/15 px-2.5 py-2.5 text-center">
                          In Stock
                        </th>
                        <th className="border-r border-white/15 px-2.5 py-2.5 text-center">
                          After Bill
                        </th>
                        <th className="border-r border-white/15 px-2.5 py-2.5 text-center">
                          Sell Unit (L / P / B)
                        </th>
                        <th className="border-r border-white/15 px-3 py-2.5 text-right">
                          Rate
                        </th>
                        <th className="px-3 py-2.5 text-center">
                          Quick Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/10">
                      {filteredMedicines.map((medicine, index) => {
                        const reserved =
                          reservedByMedicineId.get(medicine.id) ?? 0;
                        const remainingAvailable = Math.max(
                          0,
                          medicine.stockQuantity - reserved
                        );
                        const selectedUnit = getEffectiveSelectedUnit(
                          medicine,
                          remainingAvailable
                        );
                        const mult = getUnitMultiplier(medicine, selectedUnit);
                        const packPrice = medicine.unitPrice * mult;
                        const stockStatus = getStockStatus(medicine);
                        const isOutOfStock = stockStatus === "out";
                        const isLowStock = stockStatus === "low";
                        const isHighlighted = index === safeHighlightedIndex;
                        const isInCart = reserved > 0;
                        const availableUnits = getAvailableUnits(medicine);
                        const { urduPurpose } =
                          getMedicineSymptomBucket(medicine);
                        const stripUnits = getUnitMultiplier(medicine, "STRIP");

                        return (
                          <tr
                            key={medicine.id}
                            ref={(el: HTMLTableRowElement | null) => {
                              if (el) {
                                rowElementRefs.current.set(medicine.id, el);
                              } else {
                                rowElementRefs.current.delete(medicine.id);
                              }
                            }}
                            onClick={() => setHighlightedIndex(index)}
                            className={`transition-colors ${
                              isInCart
                                ? "bg-[#E4F774]/35 font-semibold"
                                : isHighlighted
                                  ? "bg-blue-50/90 outline-2 -outline-offset-2 outline-blue-600"
                                  : index % 2 === 0
                                    ? "bg-white"
                                    : "bg-[#F7F8F6]"
                            }`}
                          >
                            {/* Col 1: Excel Row # */}
                            <td className="border-r border-slate-900/10 bg-slate-100/80 px-2 py-2 text-center font-mono text-[12px] font-bold text-[#141519]">
                              {String(index + 1).padStart(2, "0")}
                            </td>

                            {/* Col 2: Icon + Brand + Generic + Urdu Purpose */}
                            <td className="border-r border-slate-900/10 px-3 py-2">
                              <div className="flex items-center gap-2.5">
                                <MedicineStudioVisual
                                  category={medicine.category}
                                  isHighlighted={isHighlighted}
                                  isInCart={isInCart}
                                />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-extrabold text-[#141519]">
                                      {medicine.name}
                                    </span>
                                    <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-[#141519]">
                                      {medicine.category}
                                    </span>
                                    {!medicine.isDiscountEligible ? (
                                      <span className="rounded bg-slate-900/10 px-1.5 py-0.5 text-[10px] font-bold text-[#141519]">
                                        Net
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                                    {medicine.genericName} ·{" "}
                                    <span className="font-bold text-[#141519]">
                                      {urduPurpose}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Col 3: Traffic-Light Live Stock Cell */}
                            <td
                              className={`border-r border-slate-900/10 px-2.5 py-2 text-center tabular-nums font-extrabold ${
                                isOutOfStock
                                  ? "bg-rose-100 text-rose-900"
                                  : isLowStock
                                    ? "bg-[#E4F774] text-[#141519]"
                                    : "bg-emerald-50 text-emerald-900"
                              }`}
                            >
                              <div className="text-[14px]">
                                {medicine.stockQuantity} u
                              </div>
                              <div className="text-[10px] font-semibold opacity-80">
                                {formatPackBreakdown(
                                  medicine.stockQuantity,
                                  medicine
                                )}
                              </div>
                            </td>

                            {/* Col 4: Live "After Bill" Deduction Column (10 -> 8 Rem) */}
                            <td className="border-r border-slate-900/10 px-2.5 py-2 text-center tabular-nums">
                              {reserved > 0 ? (
                                <span className="inline-flex flex-col items-center rounded-lg bg-[#141519] px-2 py-1 text-[11px] font-extrabold text-[#E4F774]">
                                  <span>
                                    {medicine.stockQuantity} − {reserved}
                                  </span>
                                  <span>= {remainingAvailable} Left</span>
                                </span>
                              ) : (
                                <span className="text-[12px] font-bold text-[var(--text-secondary)]">
                                  {remainingAvailable} Left
                                </span>
                              )}
                            </td>

                            {/* Col 5: Inline Unit Switcher Cell */}
                            <td className="border-r border-slate-900/10 px-2 py-2 text-center">
                              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                                {availableUnits.map((u) => {
                                  const uMult = getUnitMultiplier(medicine, u);
                                  const active = selectedUnit === u;
                                  const disabled =
                                    isOutOfStock || remainingAvailable < uMult;
                                  return (
                                    <button
                                      key={u}
                                      type="button"
                                      disabled={disabled}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setUnitSelectionById((prev) => ({
                                          ...prev,
                                          [medicine.id]: u,
                                        }));
                                      }}
                                      className={`rounded-md px-2 py-1 text-[11px] font-extrabold transition-colors disabled:opacity-35 ${
                                        active
                                          ? "bg-[#141519] text-[#E4F774]"
                                          : "bg-white text-[#141519] hover:bg-[#E4F774]/50"
                                      }`}
                                    >
                                      {getUnitLabel(medicine, u)}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>

                            {/* Col 6: Rate Cell */}
                            <td className="border-r border-slate-900/10 px-3 py-2 text-right tabular-nums">
                              <div className="text-[14px] font-extrabold text-[#141519]">
                                {formatRs(packPrice)}
                              </div>
                              <div className="text-[10px] font-semibold text-[var(--text-secondary)]">
                                {formatRs(medicine.unitPrice)} / u
                              </div>
                            </td>

                            {/* Col 7: Quick Add + Restock Cell */}
                            <td className="px-2.5 py-2 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={
                                    isOutOfStock || remainingAvailable < mult
                                  }
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAddUnitToCart(medicine, selectedUnit);
                                  }}
                                  className="tactile-press inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#141519] px-3 text-[12px] font-extrabold text-[#E4F774] hover:bg-[#272932] disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Add</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const amt =
                                      stripUnits > 1 ? stripUnits : 10;
                                    void handleInlineQuickRestock(
                                      medicine,
                                      amt,
                                      `${amt} units`
                                    );
                                  }}
                                  title={`Quick restock +${stripUnits > 1 ? stripUnits : 10} units`}
                                  className="tactile-press inline-flex min-h-[38px] items-center rounded-lg border border-emerald-700/20 bg-emerald-50 px-2 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100"
                                >
                                  +{stripUnits > 1 ? stripUnits : 10}u
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT PANE: Desktop Bill Voucher + Low-Literacy "Baqaya" (Cash Change) Calculator */}
          <div
            ref={currentBillPanelRef}
            id="desktop-bill-panel"
            role="region"
            aria-label="Desktop bill voucher and cash change calculator"
            className="glass-panel mini-scrollbar flex max-h-[calc(100dvh-110px)] min-w-0 flex-col gap-3.5 overflow-y-auto overscroll-contain rounded-[22px] p-4 lg:sticky lg:top-3"
          >
            {/* Voucher Header + Mini Up/Down Scroll Controls + Clear */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-900/10 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-[#141519]">
                    Current Bill
                  </h2>
                  <span className="rounded-full bg-[#E4F774] px-3 py-0.5 tabular-nums text-[12px] font-extrabold text-[#141519] ring-1 ring-[#141519]/15">
                    {syncedCart.length}{" "}
                    {syncedCart.length === 1 ? "item" : "items"}
                  </span>
                </div>
                <div className="mt-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                  Voucher #{nextInvoiceNumber}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div
                  role="group"
                  aria-label="Scroll bill upside or downside"
                  className="segmented-track inline-flex items-center gap-0.5 rounded-full p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => handleScrollCurrentBill("up")}
                    aria-label="Scroll bill upside"
                    className="tactile-press flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#141519] shadow-2xs hover:bg-[#141519] hover:text-[#E4F774]"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScrollCurrentBill("down")}
                    aria-label="Scroll bill downside"
                    className="tactile-press flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#141519] shadow-2xs hover:bg-[#141519] hover:text-[#E4F774]"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleClearBillAndDiscounts}
                  disabled={
                    (syncedCart.length === 0 &&
                      discountPreset === "0" &&
                      paymentMethod === "Cash" &&
                      !cashReceivedInput &&
                      !billSuccessBanner) ||
                    isPassingBill
                  }
                  className="tactile-press min-h-[36px] rounded-full border border-slate-900/15 bg-white px-3.5 text-[12px] font-bold text-[#141519] hover:bg-[#F2F3F0] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Bill Items List (Spreadsheet Voucher Rows) */}
            {syncedCart.length === 0 ? (
              <div className="segmented-track flex flex-col items-center justify-center gap-1.5 rounded-[16px] px-4 py-6 text-center">
                <ReceiptText
                  strokeWidth={1.8}
                  className="h-6 w-6 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <p className="text-[14px] font-extrabold text-[#141519]">
                  Bill Voucher is Empty
                </p>
                <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Click{" "}
                  <strong className="text-[#141519]">+1 Loose</strong>,{" "}
                  <strong className="text-[#141519]">+1 Tablet Pack</strong>, or{" "}
                  <strong className="text-[#141519]">+1 Full Box</strong> on any
                  row to add instantly.
                </p>
              </div>
            ) : (
              <ul
                ref={cartItemsListRef}
                aria-label="Active bill line items"
                className="mini-scrollbar flex max-h-[210px] flex-col gap-2 overflow-y-auto overscroll-contain pr-1"
              >
                {syncedCart.map((item, idx) => {
                  const lineTotals = calculateLineTotals(item);
                  const med = medicineById.get(item.medicineId);
                  const remainingOtherLines = med
                    ? getRemainingAvailableUnits(med, syncedCart, item.lineId)
                    : 0;
                  const canIncrement =
                    Boolean(med) &&
                    item.baseUnitsCount + item.unitsMultiplier <=
                      remainingOtherLines;
                  const isFresh = lastAddedLineId === item.lineId;

                  return (
                    <li
                      key={item.lineId}
                      className={`porcelain-card flex items-center justify-between gap-2 rounded-[14px] px-3 py-2 transition-colors ${
                        isFresh ? "bg-[#E4F774]/50 ring-1 ring-[#141519]" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-[var(--text-secondary)]">
                            {idx + 1}.
                          </span>
                          <span className="truncate text-[14px] font-extrabold text-[#141519]">
                            {item.medicineName}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded-full bg-[#141519] px-2 py-0.5 font-bold text-[#E4F774]">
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
                          <span className="tabular-nums font-bold text-[var(--text-secondary)]">
                            ({item.baseUnitsCount}u deducted ·{" "}
                            {med
                              ? `${Math.max(0, med.stockQuantity - (reservedByMedicineId.get(med.id) ?? 0))} left`
                              : ""}
                            )
                          </span>
                        </div>
                      </div>

                      {/* Quantity Stepper */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.lineId, -1)}
                          aria-label={`Decrease ${item.medicineName}`}
                          className="tactile-press flex h-8 w-8 items-center justify-center rounded-full border border-slate-900/15 bg-white text-[#141519] hover:bg-[#141519] hover:text-white"
                        >
                          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="min-w-[22px] text-center tabular-nums text-[14px] font-extrabold text-[#141519]">
                          {item.packQuantity}
                        </span>
                        <button
                          type="button"
                          disabled={!canIncrement}
                          onClick={() => handleUpdateQty(item.lineId, 1)}
                          aria-label={`Increase ${item.medicineName}`}
                          className="tactile-press flex h-8 w-8 items-center justify-center rounded-full border border-slate-900/15 bg-white text-[#141519] hover:bg-[#141519] hover:text-white disabled:opacity-35"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      {/* Net Total + Remove */}
                      <div className="flex items-center gap-2">
                        <div className="text-right tabular-nums">
                          <div className="text-[14px] font-extrabold text-[#141519]">
                            {formatRs(lineTotals.netTotal)}
                          </div>
                          {lineTotals.discountAmount > 0 ? (
                            <div className="text-[10px] text-[var(--text-muted)] line-through">
                              {formatRs(lineTotals.grossTotal)}
                            </div>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveLine(item.lineId)}
                          aria-label={`Remove ${item.medicineName}`}
                          className="tactile-press flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-rose-100 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Selective Discount Presets (Auto-clears to 0% after Pass Bill or Clear or Toggle) */}
            <div className="flex flex-col gap-2 border-t border-slate-900/8 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-extrabold text-[#141519]">
                  Selective Discount
                </span>
                <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Click active % again to clear to 0%
                </span>
              </div>
              <div className="segmented-track grid grid-cols-4 gap-1 rounded-full p-1">
                {DISCOUNT_PRESETS.map((preset) => {
                  const isSelected = discountPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handlePresetChange(preset.id)}
                      aria-pressed={isSelected}
                      className={`tactile-press min-h-[36px] rounded-full px-2 text-[12px] font-extrabold tabular-nums ${
                        isSelected
                          ? "bg-[#141519] text-[#E4F774]"
                          : "text-[#272932] hover:bg-white/80"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {discountPreset === "custom" ? (
                <div className="flex items-center gap-2 pt-1">
                  <label
                    htmlFor="desktop-custom-disc"
                    className="text-[12px] font-bold text-[#141519]"
                  >
                    Custom %:
                  </label>
                  <input
                    id="desktop-custom-disc"
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={customDiscount}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomDiscount(val);
                      const nextRate = computePresetRate("custom", val);
                      setCart((prev) =>
                        applyDiscountPresetToCart(
                          syncCartWithMedicines(
                            prev,
                            medicines,
                            activeDiscountRate
                          ),
                          nextRate
                        )
                      );
                    }}
                    className="min-h-[36px] w-24 rounded-full border border-slate-900/15 bg-white px-3 text-[13px] font-extrabold tabular-nums text-[#141519]"
                  />
                </div>
              ) : null}
            </div>

            {/* Payment Method Buttons with Custom Icons */}
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-extrabold text-[#141519]">
                Payment Method (F5 / F6 / F7)
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: "Cash" as const,
                      label: "Cash (F5)",
                      icon: <CashPaymentIcon className="h-5 w-7" />,
                    },
                    {
                      id: "Debit Card" as const,
                      label: "Debit Card",
                      icon: <DebitCardPaymentIcon className="h-5 w-7" />,
                    },
                    {
                      id: "JazzCash" as const,
                      label: "JazzCash",
                      icon: <JazzCashPaymentIcon className="h-5 w-7" />,
                    },
                  ] as const
                ).map((m) => {
                  const isSelected = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      aria-pressed={isSelected}
                      className={`tactile-press flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-[14px] border px-2 py-1 text-[11px] font-extrabold ${
                        isSelected
                          ? "border-[#141519] bg-[#E4F774] text-[#141519] shadow-xs"
                          : "border-slate-900/10 bg-white text-[#272932] hover:bg-[#F2F3F0]"
                      }`}
                    >
                      {m.icon}
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* LOW-LITERACY "BAQAYA" (CASH RECEIVED -> CHANGE TO RETURN) CALCULATOR */}
            {paymentMethod === "Cash" ? (
              <div className="rounded-[16px] border border-slate-900/12 bg-[#F4F6F2] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12px] font-extrabold text-[#141519]">
                    <Calculator className="h-4 w-4" aria-hidden="true" />
                    <span>Cash &amp; Baqaya (Change) Calculator</span>
                  </div>
                  {cashReceivedInput ? (
                    <button
                      type="button"
                      onClick={() => setCashReceivedInput("")}
                      className="text-[11px] font-bold text-[var(--text-secondary)] underline hover:text-[#141519]"
                    >
                      Reset Cash
                    </button>
                  ) : null}
                </div>

                {/* 1-Tap Pakistani Note Buttons */}
                <div className="mt-2 grid grid-cols-5 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCashReceivedInput(
                        totals.totalAmount > 0
                          ? String(totals.totalAmount)
                          : ""
                      )
                    }
                    className="tactile-press min-h-[34px] rounded-lg border border-slate-900/15 bg-white px-1.5 text-[11px] font-extrabold text-[#141519] hover:bg-[#E4F774]"
                  >
                    Exact
                  </button>
                  {PKR_NOTE_PRESETS.map((note) => (
                    <button
                      key={note}
                      type="button"
                      onClick={() => setCashReceivedInput(String(note))}
                      className={`tactile-press min-h-[34px] rounded-lg border px-1.5 tabular-nums text-[11px] font-extrabold ${
                        cashReceivedInput === String(note)
                          ? "border-[#141519] bg-[#141519] text-[#E4F774]"
                          : "border-slate-900/15 bg-white text-[#141519] hover:bg-[#E4F774]"
                      }`}
                    >
                      Rs.{note}
                    </button>
                  ))}
                </div>

                {/* Cash Input + Big Baqaya Return Box */}
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-0.5">
                    <label
                      htmlFor="cash-wusool-input"
                      className="text-[10px] font-bold uppercase text-[var(--text-secondary)]"
                    >
                      Cash Received (Wusool)
                    </label>
                    <input
                      id="cash-wusool-input"
                      type="number"
                      min={0}
                      step="any"
                      value={cashReceivedInput}
                      onChange={(e) => setCashReceivedInput(e.target.value)}
                      placeholder="e.g. 1000"
                      className="min-h-[38px] w-full rounded-xl border border-slate-900/15 bg-white px-3 text-[14px] font-extrabold tabular-nums text-[#141519] focus:border-[#141519] focus:outline-none"
                    />
                  </div>

                  <div
                    className={`flex flex-col justify-center rounded-xl px-3 py-1.5 ${
                      !cashChangeSummary.hasInput
                        ? "border border-slate-900/10 bg-white text-[#141519]"
                        : cashChangeSummary.shortfall > 0
                          ? "bg-amber-100 text-amber-950"
                          : "bg-[#141519] text-[#E4F774]"
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase opacity-85">
                      {cashChangeSummary.shortfall > 0
                        ? "More Cash Needed"
                        : "Change (Baqaya Wapsi)"}
                    </span>
                    <span className="tabular-nums text-[17px] font-extrabold leading-tight">
                      {!cashChangeSummary.hasInput
                        ? "Rs. 0"
                        : cashChangeSummary.shortfall > 0
                          ? formatRs(cashChangeSummary.shortfall)
                          : formatRs(cashChangeSummary.changeToReturn)}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Totals & Giant Pass Bill Button */}
            <div className="flex flex-col gap-2.5 border-t border-slate-900/10 pt-3">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Subtotal
                </span>
                <span className="tabular-nums font-extrabold text-[#141519]">
                  {formatRs(totals.subtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between text-[13px]">
                <span className="font-semibold text-[var(--text-secondary)]">
                  Discount Saved
                </span>
                <span className="rounded-full bg-[#E4F774] px-2.5 py-0.5 tabular-nums text-[12px] font-extrabold text-[#141519]">
                  -{formatRs(totals.discountAmount)}
                </span>
              </div>

              <div className="flex items-baseline justify-between border-t border-slate-900/10 pt-2">
                <span className="text-[15px] font-extrabold text-[#141519]">
                  Grand Total
                </span>
                <span className="tabular-nums text-[28px] font-extrabold leading-none tracking-[-0.03em] text-[#141519]">
                  {formatRs(totals.totalAmount)}
                </span>
              </div>

              {billError ? (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3 py-2 text-[12px] font-bold text-[var(--status-rose-text)]"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{billError}</span>
                </div>
              ) : null}

              {billSuccessBanner ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#141519]/20 bg-[#E4F774] px-3 py-2 text-[12px] font-extrabold text-[#141519]"
                >
                  <div className="flex items-center gap-1.5">
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{billSuccessBanner}</span>
                  </div>
                  {latestSale ? (
                    <button
                      type="button"
                      onClick={() => onPrintReceipt(latestSale)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#141519] px-2.5 py-0.5 text-[11px] font-bold text-[#E4F774]"
                    >
                      <Printer className="h-3 w-3" aria-hidden="true" />
                      <span>Slip</span>
                    </button>
                  ) : null}
                </div>
              ) : null}

              <button
                type="button"
                aria-busy={isPassingBill}
                disabled={syncedCart.length === 0 || isPassingBill}
                onClick={() => void handlePassBill()}
                className="tactile-press flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#141519] px-5 text-[15px] font-extrabold text-white shadow-md hover:bg-[#23252D] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none"
              >
                {isPassingBill ? (
                  <Loader2
                    className="h-5 w-5 animate-spin text-[#E4F774]"
                    aria-hidden="true"
                  />
                ) : (
                  <Sparkles
                    className="h-5 w-5 text-[#E4F774]"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {isPassingBill ? "Passing Bill…" : "Pass Bill & Print"}
                </span>
                {!isPassingBill ? (
                  <kbd className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#E4F774]">
                    F9
                  </kbd>
                ) : null}
              </button>
            </div>
          </div>
        </div>

        {/* BOTTOM HARDWARE SHORTCUT RIBBON FOR COUNTER OPERATORS */}
        <footer className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-[#141519] px-4 py-2 text-[11px] font-semibold text-white/85">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              <strong className="text-[#E4F774]">F2 /</strong> Search Medicine
            </span>
            <span>
              <strong className="text-[#E4F774]">↑↓</strong> Select Row
            </span>
            <span>
              <strong className="text-[#E4F774]">L / P / B</strong> Add Loose /
              Pack / Box
            </span>
            <span>
              <strong className="text-[#E4F774]">F4</strong> Toggle Smart Visual
              Strips ↔ Excel Sheet
            </span>
            <span>
              <strong className="text-[#E4F774]">F5 / F6 / F7</strong> Cash /
              Debit Card / JazzCash
            </span>
            <span>
              <strong className="text-[#E4F774]">F9</strong> Pass Bill &amp;
              Deduct Stock
            </span>
          </div>
          <div className="tabular-nums font-bold text-[#E4F774]">
            {medicines.length} SKUs · {lowStockCount} Low/Empty Alerts
          </div>
        </footer>
      </div>
    </div>
  );
}
