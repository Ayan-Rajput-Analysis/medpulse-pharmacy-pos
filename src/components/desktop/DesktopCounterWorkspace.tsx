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
  getStockStatus,
  getUnitLabel,
  getUnitMultiplier,
  passBillAtomic,
  roundCurrency,
  setMedicineCartQuantity,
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

export type SymptomFilterId =
  | "all"
  | "fever-pain"
  | "antibiotic"
  | "stomach"
  | "sugar-heart"
  | "first-aid"
  | "low-stock";

export interface ShortfallAlertState {
  medicineId: string;
  medicineName: string;
  unitType: SoldUnitType;
  requestedQty: number;
  availableUnits: number;
  maxAvailableQty: number;
  shortfallUnits: number;
  shortfallQty: number;
  message: string;
}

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
  onReturnBill?: (
    saleId: string
  ) => Promise<{ ok: true; invoiceNumber: string } | { ok: false; error: string }>;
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

const QUICK_QTY_PRESETS = [2, 5, 10, 12] as const;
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
  onReturnBill,
  onPrintReceipt,
}: DesktopCounterWorkspaceProps) {
  const [returningSaleId, setReturningSaleId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    "All" | MedicineCategory
  >("All");
  const [symptomFilter, setSymptomFilter] = useState<SymptomFilterId>("all");
  const [unitSelectionById, setUnitSelectionById] = useState<
    Record<string, SoldUnitType>
  >({});
  const [qtyDraftByMedId, setQtyDraftByMedId] = useState<
    Record<string, string>
  >({});
  const [billQtyDraftByLineId, setBillQtyDraftByLineId] = useState<
    Record<string, string>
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
  const [shortfallAlert, setShortfallAlert] =
    useState<ShortfallAlertState | null>(null);
  const [stockNotice, setStockNotice] = useState<string | null>(null);
  const [billError, setBillError] = useState<string | null>(null);
  const [billSuccessBanner, setBillSuccessBanner] = useState<string | null>(
    null
  );
  const [isPassingBill, setIsPassingBill] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const rowElementRefs = useRef<Map<string, HTMLElement>>(new Map());
  const qtyInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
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
        // Ignore browser audio policy restrictions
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

  // Baqaya (Cash Change) + "Customer Has Less Cash (Auto-Minus Suggestion)"
  const cashChangeSummary = useMemo(() => {
    const parsedCash = strictParseNumber(cashReceivedInput);
    if (parsedCash === null || parsedCash <= 0) {
      return {
        hasInput: false,
        received: 0,
        changeToReturn: 0,
        shortfall: 0,
        budgetFitSuggestion: null as null | {
          lineId: string;
          medicineId: string;
          medicineName: string;
          unitType: SoldUnitType;
          currentQty: number;
          affordableQty: number;
          unitsToMinus: number;
          newTotalRs: number;
        },
      };
    }
    const diff = roundCurrency(parsedCash - totals.totalAmount);
    const shortfall = diff < 0 ? Math.abs(diff) : 0;

    // If customer has less cash than the total bill, check if reducing the last/primary cart line fits their budget!
    let budgetFitSuggestion: null | {
      lineId: string;
      medicineId: string;
      medicineName: string;
      unitType: SoldUnitType;
      currentQty: number;
      affordableQty: number;
      unitsToMinus: number;
      newTotalRs: number;
    } = null;

    if (shortfall > 0 && syncedCart.length > 0) {
      const targetLine = syncedCart[syncedCart.length - 1];
      if (targetLine && targetLine.packQuantity > 1) {
        const effectiveOnePackNet = roundCurrency(
          targetLine.lineUnitPrice * (1 - targetLine.discountPercent / 100)
        );
        if (effectiveOnePackNet > 0) {
          const packsToReduce = Math.ceil(shortfall / effectiveOnePackNet);
          const affordableQty = targetLine.packQuantity - packsToReduce;
          if (affordableQty >= 1 && packsToReduce >= 1) {
            const newTotalRs = roundCurrency(
              totals.totalAmount - packsToReduce * effectiveOnePackNet
            );
            budgetFitSuggestion = {
              lineId: targetLine.lineId,
              medicineId: targetLine.medicineId,
              medicineName: targetLine.medicineName,
              unitType: targetLine.unitType,
              currentQty: targetLine.packQuantity,
              affordableQty,
              unitsToMinus: packsToReduce,
              newTotalRs,
            };
          }
        }
      }
    }

    return {
      hasInput: true,
      received: roundCurrency(parsedCash),
      changeToReturn: diff >= 0 ? diff : 0,
      shortfall,
      budgetFitSuggestion,
    };
  }, [cashReceivedInput, syncedCart, totals.totalAmount]);

  // Default unit on Desktop Counter is LOOSE so operator can type 5, 10, 12 tablets directly
  const getSelectedUnit = useCallback(
    (medicine: Medicine): SoldUnitType => {
      const availableUnits = getAvailableUnits(medicine);
      const explicitChoice = unitSelectionById[medicine.id];
      if (explicitChoice && availableUnits.includes(explicitChoice)) {
        return explicitChoice;
      }
      return "LOOSE";
    },
    [unitSelectionById]
  );

  // Set exact quantity in one shot (e.g. operator types 5, 10, 12 or clicks preset 5, 10, 12)
  const handleSetExactQuantity = useCallback(
    (
      medicine: Medicine,
      unitType: SoldUnitType,
      requestedQty: number,
      clearDraftAfter: boolean = false
    ) => {
      const res = setMedicineCartQuantity(
        syncedCart,
        medicine,
        unitType,
        requestedQty,
        activeDiscountRate,
        true
      );

      setCart(res.cart);
      const lineId = `line-${medicine.id}-${unitType.toLowerCase()}`;

      if (res.appliedPackQty > 0) {
        setLastAddedLineId(lineId);
        window.setTimeout(() => {
          setLastAddedLineId((curr) => (curr === lineId ? null : curr));
        }, 650);
      }

      if (clearDraftAfter) {
        setQtyDraftByMedId((prev) => ({
          ...prev,
          [medicine.id]: res.appliedPackQty > 0 ? String(res.appliedPackQty) : "",
        }));
      }

      setBillQtyDraftByLineId((prev) => {
        const next = { ...prev };
        delete next[lineId];
        return next;
      });

      if (!res.ok && res.shortfallMessage) {
        playPosTone("warn");
        setShortfallAlert({
          medicineId: medicine.id,
          medicineName: medicine.name,
          unitType,
          requestedQty: res.requestedPackQty,
          availableUnits: res.availableBaseUnits,
          maxAvailableQty: res.maxAvailablePacks,
          shortfallUnits: res.shortfallBaseUnits,
          shortfallQty: res.shortfallPacks,
          message: res.shortfallMessage,
        });
        setStockNotice(null);
        setBillError(null);
        return;
      }

      playPosTone("add");
      setShortfallAlert((prev) =>
        prev?.medicineId === medicine.id ? null : prev
      );
      setStockNotice(null);
      setBillError(null);
      setBillSuccessBanner(null);
    },
    [activeDiscountRate, playPosTone, syncedCart]
  );

  const handleAddUnitToCart = useCallback(
    (medicine: Medicine, explicitUnit?: SoldUnitType) => {
      const chosenUnit = explicitUnit ?? getSelectedUnit(medicine);
      if (explicitUnit) {
        setUnitSelectionById((prev) => ({
          ...prev,
          [medicine.id]: explicitUnit,
        }));
      }

      const lineId = `line-${medicine.id}-${chosenUnit.toLowerCase()}`;
      const existingLine = syncedCart.find((item) => item.lineId === lineId);
      const nextDesiredQty = (existingLine?.packQuantity ?? 0) + 1;

      const result = addMedicineToCart(
        syncedCart,
        medicine,
        chosenUnit,
        activeDiscountRate
      );

      if (!result.ok) {
        // Trigger exact shortfall calculation for +1 attempt
        handleSetExactQuantity(medicine, chosenUnit, nextDesiredQty, true);
        return;
      }

      playPosTone("add");
      setLastAddedLineId(lineId);
      window.setTimeout(() => {
        setLastAddedLineId((curr) => (curr === lineId ? null : curr));
      }, 650);

      setCart(result.cart);
      setQtyDraftByMedId((prev) => ({
        ...prev,
        [medicine.id]: String(nextDesiredQty),
      }));
      setShortfallAlert((prev) =>
        prev?.medicineId === medicine.id ? null : prev
      );
      setStockNotice(null);
      setBillError(null);
      setBillSuccessBanner(null);
    },
    [
      activeDiscountRate,
      getSelectedUnit,
      handleSetExactQuantity,
      playPosTone,
      syncedCart,
    ]
  );

  const handleUpdateQty = (lineId: string, delta: number) => {
    const line = syncedCart.find((item) => item.lineId === lineId);
    const medicine = line ? medicineById.get(line.medicineId) : undefined;
    if (line && medicine && delta > 0) {
      handleSetExactQuantity(
        medicine,
        line.unitType,
        line.packQuantity + delta,
        true
      );
      return;
    }

    const result = updateCartLineQuantity(syncedCart, medicine, lineId, delta);
    if (!result.ok) {
      playPosTone("warn");
      setStockNotice(result.error);
      return;
    }

    playPosTone("add");
    setCart(result.cart);
    if (line) {
      const updatedLine = result.cart.find((item) => item.lineId === lineId);
      setQtyDraftByMedId((prev) => ({
        ...prev,
        [line.medicineId]: updatedLine ? String(updatedLine.packQuantity) : "",
      }));
    }
    setBillQtyDraftByLineId((prev) => {
      const next = { ...prev };
      delete next[lineId];
      return next;
    });
    setShortfallAlert(null);
    setStockNotice(null);
    setBillError(null);
  };

  const handleRemoveLine = (lineId: string) => {
    const line = syncedCart.find((item) => item.lineId === lineId);
    setCart((prev) =>
      syncCartWithMedicines(prev, medicines, activeDiscountRate).filter(
        (item) => item.lineId !== lineId
      )
    );
    if (line) {
      setQtyDraftByMedId((prev) => ({
        ...prev,
        [line.medicineId]: "",
      }));
    }
    setShortfallAlert(null);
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
    setQtyDraftByMedId({});
    setBillQtyDraftByLineId({});
    setDiscountPreset("0");
    setCustomDiscount("5");
    setPaymentMethod("Cash");
    setCashReceivedInput("");
    setShortfallAlert(null);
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
    label: string,
    autoFulfillRequestedQty?: { unitType: SoldUnitType; requestedQty: number }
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
    setShortfallAlert(null);

    if (autoFulfillRequestedQty) {
      const updatedMed: Medicine = {
        ...medicine,
        stockQuantity: medicine.stockQuantity + deltaUnits,
      };
      const setRes = setMedicineCartQuantity(
        syncedCart,
        updatedMed,
        autoFulfillRequestedQty.unitType,
        autoFulfillRequestedQty.requestedQty,
        activeDiscountRate,
        true
      );
      setCart(setRes.cart);
      setQtyDraftByMedId((prev) => ({
        ...prev,
        [medicine.id]: String(setRes.appliedPackQty),
      }));
    }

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
      setQtyDraftByMedId({});
      setBillQtyDraftByLineId({});
      setDiscountPreset("0");
      setCustomDiscount("5");
      setPaymentMethod("Cash");
      setCashReceivedInput("");
      setShortfallAlert(null);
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

  // Desktop Hardware Keyboard Shortcuts (F2, F5/F6/F7, F9, Up/Down, Enter)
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
        if (activeMed && event.key === "Enter") {
          event.preventDefault();
          const qtyInput = qtyInputRefs.current.get(activeMed.id);
          if (qtyInput) {
            qtyInput.focus();
            qtyInput.select();
          } else {
            handleAddUnitToCart(activeMed);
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
                  1-Shot Direct Qty &amp; Smart Stock Check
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
                Select Medicine → Type Quantity (5, 10, 12…) or Click Minus (−) ·
                Auto Shortfall Alert if Stock is Less
              </p>
            </div>
          </div>

          {/* Right Controls: Today Revenue, Sound Toggle, Reset Demo, Web Dashboard Link */}
          <div className="flex flex-wrap items-center gap-2">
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

            <Link
              href="/"
              className="tactile-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white px-3.5 text-[12px] font-extrabold text-[#141519] hover:bg-[#E4F774]"
            >
              <span>Owner Admin Portal</span>
            </Link>
          </div>
        </header>

        {/* MAIN SPLIT COUNTER WORKSPACE: LEFT (60% SMART VISUAL COUNTER MODULE) + RIGHT (40% BILL & BAQAYA CALCULATOR) */}
        <div className="grid flex-1 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3.1fr)_minmax(390px,2fr)]">
          {/* LEFT PANE: Search Bar + Bilingual Symptom Chips + 1-Shot Quantity Medicine Strips */}
          <div className="flex min-w-0 flex-col gap-3">
            {/* Search & Low-Literacy Bilingual Symptom Filter Bar */}
            <div className="porcelain-card flex flex-col gap-3 rounded-[20px] p-3.5">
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
                          const qtyInput = qtyInputRefs.current.get(
                            targetMed.id
                          );
                          if (qtyInput) {
                            qtyInput.focus();
                            qtyInput.select();
                          } else {
                            handleAddUnitToCart(targetMed);
                          }
                        }
                      } else if (e.key === "Escape" && searchQuery) {
                        e.preventDefault();
                        setSearchQuery("");
                        setHighlightedIndex(0);
                      }
                    }}
                    aria-label="Search medicine by name, generic formula, or Urdu symptom (e.g. Brufen, Bukhar, Dard, Maida)"
                    placeholder="Search medicine or purpose (e.g. Brufen, Bukhar, Dard, Maida) → Press Enter to type Qty…"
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

            {/* PROMINENT SMART STOCK SHORTFALL ALERT CARD (e.g. 12 requested, 10 or 11 in stock -> "1 Goli Kam Hai" / "2 Goliyan Kam Hain") */}
            {shortfallAlert ? (
              <div
                role="alert"
                className="flex flex-col gap-2.5 rounded-[18px] border-2 border-rose-600 bg-rose-50 px-4 py-3 text-rose-950 shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white">
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-[14px] font-extrabold text-rose-950">
                        {shortfallAlert.shortfallUnits === 1
                          ? `⚠️ 1 Goli (Unit) Kam Hai — Stock Shortfall on ${shortfallAlert.medicineName}!`
                          : `⚠️ ${shortfallAlert.shortfallUnits} Goliyan (Units) Kam Hain — Stock Shortfall on ${shortfallAlert.medicineName}!`}
                      </div>
                      <p className="mt-0.5 text-[13px] font-semibold text-rose-900">
                        Customer asked for{" "}
                        <strong className="underline">
                          {shortfallAlert.requestedQty}
                        </strong>
                        ,{" "}
                        mgar stock mein sirf{" "}
                        <strong className="underline">
                          {shortfallAlert.availableUnits}
                        </strong>{" "}
                        hain (
                        <strong>
                          {shortfallAlert.shortfallUnits} out of stock / kam{" "}
                          {shortfallAlert.shortfallUnits === 1 ? "hai" : "hain"}
                        </strong>
                        ). Bill mein max available{" "}
                        <strong>{shortfallAlert.maxAvailableQty}</strong> लगा
                        di gayi hain.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShortfallAlert(null)}
                    aria-label="Dismiss shortfall alert"
                    className="tactile-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-200/70 text-rose-950 hover:bg-rose-300"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* 1-Click Resolution Actions for Counter Operator */}
                <div className="flex flex-wrap items-center gap-2 pl-10">
                  <button
                    type="button"
                    onClick={() => setShortfallAlert(null)}
                    className="tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#141519] px-3.5 text-[12px] font-extrabold text-[#E4F774]"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      OK, Sell Available ({shortfallAlert.maxAvailableQty})
                    </span>
                  </button>

                  {(() => {
                    const med = medicineById.get(shortfallAlert.medicineId);
                    if (!med || shortfallAlert.shortfallUnits <= 0) return null;
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          void handleInlineQuickRestock(
                            med,
                            shortfallAlert.shortfallUnits,
                            `${shortfallAlert.shortfallUnits} missing units`,
                            {
                              unitType: shortfallAlert.unitType,
                              requestedQty: shortfallAlert.requestedQty,
                            }
                          )
                        }
                        className="tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-rose-800/30 bg-white px-3.5 text-[12px] font-extrabold text-rose-950 hover:bg-rose-100"
                      >
                        <PackagePlus
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>
                          + Add Missing {shortfallAlert.shortfallUnits} to Stock
                          &amp; Sell All {shortfallAlert.requestedQty}
                        </span>
                      </button>
                    );
                  })()}
                </div>
              </div>
            ) : null}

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

            {/* SMART VISUAL MEDICINE STRIPS WITH 1-SHOT KEYBOARD QUANTITY INPUT + MINUS & PLUS */}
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
            ) : (
              <div
                role="list"
                aria-label="Smart visual medicine strips with direct quantity input"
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
                  const selectedUnit = getSelectedUnit(medicine);
                  const selectedUnitMult = getUnitMultiplier(
                    medicine,
                    selectedUnit
                  );
                  const selectedUnitPrice =
                    medicine.unitPrice * selectedUnitMult;
                  const selectedUnitLabel = getUnitLabel(
                    medicine,
                    selectedUnit
                  );

                  const activeLineId = `line-${medicine.id}-${selectedUnit.toLowerCase()}`;
                  const activeLineInCart = syncedCart.find(
                    (item) => item.lineId === activeLineId
                  );
                  const currentPackQtyInCart =
                    activeLineInCart?.packQuantity ?? 0;

                  const draftValue =
                    qtyDraftByMedId[medicine.id] !== undefined
                      ? qtyDraftByMedId[medicine.id]
                      : currentPackQtyInCart > 0
                        ? String(currentPackQtyInCart)
                        : "";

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
                      className={`porcelain-card flex flex-col gap-3 rounded-[18px] border-l-[6px] ${borderAccent} p-3.5 transition-all ${
                        isInCart
                          ? "bg-[#E4F774]/25 ring-2 ring-[#141519]"
                          : isHighlighted
                            ? "ring-2 ring-[#141519]/45"
                            : ""
                      } ${isOutOfStock ? "opacity-80" : ""}`}
                    >
                      {/* TOP ROW OF STRIP: Icon + Name + Urdu Purpose on Left, Live Stock & Remaining on Right */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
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

                        {/* Traffic-Light Stock Status + Live Before -> After Bill Pill + Quick Restock */}
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <div className="flex flex-col items-end gap-1">
                            {isOutOfStock ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3 py-1 text-[12px] font-extrabold text-[var(--status-rose-text)]">
                                <AlertTriangle
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                Out of Stock (0)
                              </span>
                            ) : isLowStock ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#141519]/25 bg-[#E4F774] px-3 py-1 tabular-nums text-[12px] font-extrabold text-[#141519]">
                                <AlertTriangle
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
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
                            className="tactile-press inline-flex min-h-[38px] items-center gap-1 rounded-[12px] border border-emerald-700/20 bg-emerald-50 px-2.5 text-[11px] font-extrabold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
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
                              +
                              {stripUnits > 1
                                ? stripUnits
                                : boxUnits > 1
                                  ? boxUnits
                                  : 10}
                              u
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* BOTTOM ROW OF STRIP: Unit Selector + 1-Shot Direct Quantity Typing Box + Quick Presets (2, 5, 10, 12) + Minus & Plus */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[14px] border border-slate-900/8 bg-[#F4F6F2] px-3 py-2">
                        {/* Left: Unit Selector Pills (Loose / Tablet Pack / Full Box) */}
                        <div
                          role="group"
                          aria-label={`Unit type for ${medicine.name}`}
                          className="flex flex-wrap items-center gap-1"
                        >
                          {availableUnits.map((unitType) => {
                            const mult = getUnitMultiplier(medicine, unitType);
                            const price = medicine.unitPrice * mult;
                            const label = getUnitLabel(medicine, unitType);
                            const isSelectedUnit = selectedUnit === unitType;
                            const lineForUnit = syncedCart.find(
                              (c) =>
                                c.lineId ===
                                `line-${medicine.id}-${unitType.toLowerCase()}`
                            );

                            return (
                              <button
                                key={unitType}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setUnitSelectionById((prev) => ({
                                    ...prev,
                                    [medicine.id]: unitType,
                                  }));
                                  setQtyDraftByMedId((prev) => ({
                                    ...prev,
                                    [medicine.id]: lineForUnit
                                      ? String(lineForUnit.packQuantity)
                                      : "",
                                  }));
                                }}
                                aria-pressed={isSelectedUnit}
                                className={`tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] font-extrabold transition-colors ${
                                  isSelectedUnit
                                    ? "border-[#141519] bg-[#141519] text-[#E4F774]"
                                    : "border-slate-900/12 bg-white text-[#141519] hover:bg-[#E4F774]/40"
                                }`}
                              >
                                <span>{label}</span>
                                <span
                                  className={`tabular-nums text-[11px] font-bold ${
                                    isSelectedUnit
                                      ? "text-white"
                                      : "text-[var(--text-secondary)]"
                                  }`}
                                >
                                  {formatRs(price)}
                                  {mult > 1 ? ` (${mult}u)` : ""}
                                </span>
                                {lineForUnit ? (
                                  <span className="rounded-full bg-[#E4F774] px-1.5 py-0.2 text-[10px] font-extrabold text-[#141519]">
                                    ×{lineForUnit.packQuantity}
                                  </span>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>

                        {/* Right: 1-Shot Quantity Module: [-1] [Type Qty Input: e.g. 5, 10, 12] [+1] + Quick Presets (2, 5, 10, 12) */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {/* Quick 1-Tap Number Pills: 2, 5, 10, 12 */}
                          <div
                            role="group"
                            aria-label={`Quick quantity presets for ${medicine.name}`}
                            className="flex items-center gap-1"
                          >
                            <span className="mr-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                              Quick Qty:
                            </span>
                            {QUICK_QTY_PRESETS.map((presetQty) => {
                              const isCurrentQty =
                                currentPackQtyInCart === presetQty;
                              return (
                                <button
                                  key={presetQty}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSetExactQuantity(
                                      medicine,
                                      selectedUnit,
                                      presetQty,
                                      true
                                    );
                                  }}
                                  title={`Set ${presetQty} ${selectedUnitLabel} of ${medicine.name}`}
                                  className={`tactile-press min-h-[34px] min-w-[34px] rounded-[9px] border px-2 font-mono text-[12px] font-extrabold tabular-nums ${
                                    isCurrentQty
                                      ? "border-[#141519] bg-[#E4F774] text-[#141519]"
                                      : "border-slate-900/12 bg-white text-[#141519] hover:border-[#141519] hover:bg-[#E4F774]/50"
                                  }`}
                                >
                                  {presetQty}
                                </button>
                              );
                            })}
                          </div>

                          {/* Minus (-1) + Direct Keyboard Qty Input Box + Plus (+1) */}
                          <div className="flex items-center gap-1 rounded-[11px] border border-slate-900/15 bg-white p-0.5">
                            <button
                              type="button"
                              disabled={currentPackQtyInCart <= 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSetExactQuantity(
                                  medicine,
                                  selectedUnit,
                                  Math.max(0, currentPackQtyInCart - 1),
                                  true
                                );
                              }}
                              aria-label={`Minus 1 ${selectedUnitLabel} of ${medicine.name}`}
                              title="Minus 1 (Kam karein)"
                              className="tactile-press flex h-8 w-8 items-center justify-center rounded-[8px] bg-rose-50 text-rose-900 hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>

                            <input
                              ref={(el: HTMLInputElement | null) => {
                                if (el) {
                                  qtyInputRefs.current.set(medicine.id, el);
                                } else {
                                  qtyInputRefs.current.delete(medicine.id);
                                }
                              }}
                              type="number"
                              min={0}
                              step={1}
                              value={draftValue}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                const raw = e.target.value;
                                setQtyDraftByMedId((prev) => ({
                                  ...prev,
                                  [medicine.id]: raw,
                                }));
                                const parsed = strictParseNumber(raw);
                                if (
                                  parsed !== null &&
                                  Number.isInteger(parsed) &&
                                  parsed >= 0
                                ) {
                                  handleSetExactQuantity(
                                    medicine,
                                    selectedUnit,
                                    parsed,
                                    false
                                  );
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const parsed = strictParseNumber(draftValue);
                                  if (parsed !== null && parsed >= 0) {
                                    handleSetExactQuantity(
                                      medicine,
                                      selectedUnit,
                                      Math.trunc(parsed),
                                      true
                                    );
                                  } else {
                                    handleAddUnitToCart(
                                      medicine,
                                      selectedUnit
                                    );
                                  }
                                }
                              }}
                              aria-label={`Type exact ${selectedUnitLabel} quantity for ${medicine.name}`}
                              placeholder="Qty"
                              className="h-8 w-16 rounded-[7px] bg-[#F4F6F2] px-1.5 text-center font-mono text-[14px] font-extrabold tabular-nums text-[#141519] placeholder:text-[11px] placeholder:font-semibold placeholder:text-[var(--text-muted)] focus:bg-[#E4F774]/40 focus:outline-none"
                            />

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSetExactQuantity(
                                  medicine,
                                  selectedUnit,
                                  currentPackQtyInCart + 1,
                                  true
                                );
                              }}
                              aria-label={`Plus 1 ${selectedUnitLabel} of ${medicine.name}`}
                              title={`Plus 1 ${selectedUnitLabel} (${formatRs(selectedUnitPrice)})`}
                              className="tactile-press flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#141519] text-[#E4F774] hover:bg-[#272932]"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT PANE: Desktop Bill Voucher + Direct Qty / Minus Controls + Low-Literacy "Baqaya" Calculator */}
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
                      !shortfallAlert &&
                      !billSuccessBanner) ||
                    isPassingBill
                  }
                  className="tactile-press min-h-[36px] rounded-full border border-slate-900/15 bg-white px-3.5 text-[12px] font-bold text-[#141519] hover:bg-[#F2F3F0] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Bill Items List with Direct Editable Qty Box + Minus (-1 / -2) & Plus (+1) */}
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
                  Type any quantity (e.g.{" "}
                  <strong className="text-[#141519]">5</strong>,{" "}
                  <strong className="text-[#141519]">10</strong>,{" "}
                  <strong className="text-[#141519]">12</strong>) in the{" "}
                  <strong className="text-[#141519]">Qty</strong> box or click{" "}
                  <strong className="text-[#141519]">Quick Qty</strong> on any
                  medicine.
                </p>
              </div>
            ) : (
              <ul
                ref={cartItemsListRef}
                aria-label="Active bill line items"
                className="mini-scrollbar flex max-h-[240px] flex-col gap-2 overflow-y-auto overscroll-contain pr-1"
              >
                {syncedCart.map((item, idx) => {
                  const lineTotals = calculateLineTotals(item);
                  const med = medicineById.get(item.medicineId);
                  const isFresh = lastAddedLineId === item.lineId;
                  const lineQtyDraft =
                    billQtyDraftByLineId[item.lineId] ??
                    String(item.packQuantity);

                  return (
                    <li
                      key={item.lineId}
                      className={`porcelain-card flex flex-col gap-2 rounded-[14px] px-3 py-2.5 transition-colors ${
                        isFresh ? "bg-[#E4F774]/50 ring-1 ring-[#141519]" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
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
                                ? `${Math.max(0, med.stockQuantity - (reservedByMedicineId.get(med.id) ?? 0))} left in stock`
                                : ""}
                              )
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="text-right tabular-nums">
                            <div className="text-[15px] font-extrabold text-[#141519]">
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
                            className="tactile-press flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-rose-100 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* Bottom Row of Bill Item: Quick Minus (-2, -1) + Editable Direct Qty Input + Plus (+1, +2) */}
                      <div className="flex items-center justify-between gap-2 border-t border-slate-900/6 pt-1.5">
                        <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                          Adjust / Minus Qty:
                        </span>

                        <div className="flex items-center gap-1">
                          {item.packQuantity > 2 ? (
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.lineId, -2)}
                              title="Minus 2 tablets/units"
                              className="tactile-press h-7 rounded-lg border border-rose-600/25 bg-rose-50 px-2 font-mono text-[11px] font-extrabold text-rose-900 hover:bg-rose-600 hover:text-white"
                            >
                              −2
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => handleUpdateQty(item.lineId, -1)}
                            aria-label={`Minus 1 from ${item.medicineName}`}
                            title="Minus 1 (Kam karein)"
                            className="tactile-press flex h-7 w-7 items-center justify-center rounded-lg border border-rose-600/25 bg-rose-50 text-rose-900 hover:bg-rose-600 hover:text-white"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={lineQtyDraft}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setBillQtyDraftByLineId((prev) => ({
                                ...prev,
                                [item.lineId]: raw,
                              }));
                              const parsed = strictParseNumber(raw);
                              if (
                                med &&
                                parsed !== null &&
                                Number.isInteger(parsed) &&
                                parsed >= 0
                              ) {
                                handleSetExactQuantity(
                                  med,
                                  item.unitType,
                                  parsed,
                                  false
                                );
                              }
                            }}
                            aria-label={`Bill quantity for ${item.medicineName}`}
                            className="h-7 w-14 rounded-lg border border-slate-900/15 bg-white px-1 text-center font-mono text-[13px] font-extrabold tabular-nums text-[#141519] focus:border-[#141519] focus:outline-none"
                          />

                          <button
                            type="button"
                            onClick={() => handleUpdateQty(item.lineId, 1)}
                            aria-label={`Plus 1 to ${item.medicineName}`}
                            title="Plus 1"
                            className="tactile-press flex h-7 w-7 items-center justify-center rounded-lg bg-[#141519] text-[#E4F774] hover:bg-[#272932]"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Selective Discount Presets */}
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

            {/* LOW-LITERACY "BAQAYA" CALCULATOR + "CUSTOMER HAS LESS CASH (AUTO-MINUS TABLETS)" HELPER */}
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
                        ? "Customer Cash Short"
                        : "Change (Baqaya Wapsi)"}
                    </span>
                    <span className="tabular-nums text-[17px] font-extrabold leading-tight">
                      {!cashChangeSummary.hasInput
                        ? "Rs. 0"
                        : cashChangeSummary.shortfall > 0
                          ? `-${formatRs(cashChangeSummary.shortfall)}`
                          : formatRs(cashChangeSummary.changeToReturn)}
                    </span>
                  </div>
                </div>

                {/* Smart Auto-Minus Suggestion When Customer Has Less Money! */}
                {cashChangeSummary.budgetFitSuggestion ? (
                  <div className="mt-2 flex flex-col gap-1.5 rounded-xl border border-amber-500/40 bg-amber-50 p-2.5 text-[12px] text-amber-950">
                    <div className="font-bold">
                      💡 Customer ke paas{" "}
                      <strong>{formatRs(cashChangeSummary.received)}</strong>{" "}
                      hain ({formatRs(cashChangeSummary.shortfall)} kam):
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const sug = cashChangeSummary.budgetFitSuggestion;
                        if (!sug) return;
                        const med = medicineById.get(sug.medicineId);
                        if (!med) return;
                        handleSetExactQuantity(
                          med,
                          sug.unitType,
                          sug.affordableQty,
                          true
                        );
                      }}
                      className="tactile-press inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg bg-[#141519] px-3 py-1 text-[11px] font-extrabold text-[#E4F774]"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        Minus {cashChangeSummary.budgetFitSuggestion.unitsToMinus}{" "}
                        from {cashChangeSummary.budgetFitSuggestion.medicineName}{" "}
                        → Set {cashChangeSummary.budgetFitSuggestion.affordableQty}{" "}
                        ({formatRs(cashChangeSummary.budgetFitSuggestion.newTotalRs)}
                        )
                      </span>
                    </button>
                  </div>
                ) : null}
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

            {/* RECENT BILLS & 1-CLICK BILL RETURN (BILL WAPSI -> AUTO ADD BACK TO INVENTORY) */}
            {sales.length > 0 ? (
              <div className="flex flex-col gap-2 border-t border-slate-900/10 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-extrabold uppercase tracking-wider text-[#141519]">
                    Recent Bills &amp; Bill Return (Wapsi)
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Restores stock automatically
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  {sales.slice(0, 3).map((sale) => {
                    const isReturned = sale.status === "RETURNED";
                    const isReturning = returningSaleId === sale.id;
                    const totalUnitsInBill = sale.items.reduce(
                      (acc, it) => acc + it.baseUnitsDeducted,
                      0
                    );
                    const itemsPreview = sale.items
                      .map((it) => `${it.medicineName} (${it.baseUnitsDeducted}u)`)
                      .join(", ");

                    return (
                      <div
                        key={sale.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-[14px] border px-3 py-2 text-[12px] ${
                          isReturned
                            ? "border-slate-900/10 bg-slate-100/80 opacity-75"
                            : "border-slate-900/10 bg-white"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-extrabold text-[#141519]">
                              {sale.invoiceNumber}
                            </span>
                            <span className="tabular-nums font-extrabold text-[#141519]">
                              · {formatRs(sale.totalAmount)}
                            </span>
                            {isReturned ? (
                              <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-extrabold text-amber-950">
                                RETURNED (+{totalUnitsInBill}u Restored)
                              </span>
                            ) : null}
                          </div>
                          <div className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
                            {itemsPreview}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPrintReceipt(sale)}
                            title="View / Print Receipt"
                            className="tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full border border-slate-900/12 bg-[#F4F6F2] px-2.5 text-[11px] font-bold text-[#141519] hover:bg-slate-200"
                          >
                            <Printer className="h-3 w-3" aria-hidden="true" />
                            <span>Slip</span>
                          </button>

                          {!isReturned && onReturnBill ? (
                            <button
                              type="button"
                              disabled={isReturning}
                              onClick={async () => {
                                setReturningSaleId(sale.id);
                                const res = await onReturnBill(sale.id);
                                setReturningSaleId(null);
                                if (!res.ok) {
                                  playPosTone("warn");
                                  setBillError(res.error);
                                } else {
                                  playPosTone("checkout");
                                  setBillSuccessBanner(
                                    `${sale.invoiceNumber} Returned (Wapsi) · +${totalUnitsInBill} units restored back to inventory!`
                                  );
                                }
                              }}
                              title={`Return ${sale.invoiceNumber} and add +${totalUnitsInBill} units back into stock`}
                              className="tactile-press inline-flex min-h-[32px] items-center gap-1 rounded-full bg-rose-600 px-2.5 text-[11px] font-extrabold text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              {isReturning ? (
                                <Loader2
                                  className="h-3 w-3 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <RotateCcw
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                              )}
                              <span>Return (+{totalUnitsInBill}u)</span>
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* BOTTOM HARDWARE SHORTCUT RIBBON FOR COUNTER OPERATORS */}
        <footer className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] bg-[#141519] px-4 py-2 text-[11px] font-semibold text-white/85">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              <strong className="text-[#E4F774]">F2 /</strong> Search Medicine
            </span>
            <span>
              <strong className="text-[#E4F774]">↑↓ + Enter</strong> Focus
              Direct Qty Input
            </span>
            <span>
              <strong className="text-[#E4F774]">Type 5, 10, 12…</strong> Set
              Tablets in 1 Shot
            </span>
            <span>
              <strong className="text-[#E4F774]">− / −2</strong> Minus Tablets if
              Customer Has Less Cash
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
