"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Loader2,
  Minus,
  Pencil,
  Play,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { GlassSurface } from "@/components/layout/GlassSurface";
import {
  CapsuleStockMeter,
  CashPaymentIcon,
  DebitCardPaymentIcon,
  JazzCashPaymentIcon,
  MedicineStudioVisual,
} from "@/components/pos/MedicineAndPaymentVisuals";
import {
  addMedicineToCart,
  applyDiscountPresetToCart,
  calculateCartTotals,
  calculateLineTotals,
  clampDiscountPercent,
  formatPackBreakdown,
  formatRs,
  getAvailableUnits,
  getBaseUnitRateNoun,
  getDefaultSelectedUnit,
  getRemainingAvailableUnits,
  getStockStatus,
  getUnitLabel,
  getUnitMultiplier,
  getUnitShortSubtitle,
  passBillAtomic,
  setCartLineDiscount,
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
  SoldUnitType,
} from "@/types/pos";

export interface PosTerminalProps {
  isActive?: boolean;
  medicines: Medicine[];
  todaySalesRs?: number;
  lowStockCount?: number;
  nextInvoiceNumber: string;
  onLowStockClick?: () => void;
  onPassBill: (payload: {
    cart: CartItem[];
    presetDiscountRate: number;
    paymentMethod: PaymentMethod;
    discountLabel: string;
  }) => Promise<PassBillResult> | PassBillResult;
}

interface FlyingCartToken {
  id: string;
  medicineName: string;
  category: MedicineCategory;
  unitLabel: string;
  priceText: string;
  startX: number;
  startY: number;
  startWidth: number;
  endX: number;
  endY: number;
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
  renderIcon: (className?: string) => React.ReactNode;
}> = [
  {
    id: "Cash",
    label: "Cash",
    renderIcon: (cls) => <CashPaymentIcon className={cls} />,
  },
  {
    id: "Debit Card",
    label: "Debit Card",
    renderIcon: (cls) => <DebitCardPaymentIcon className={cls} />,
  },
  {
    id: "JazzCash",
    label: "JazzCash",
    renderIcon: (cls) => <JazzCashPaymentIcon className={cls} />,
  },
];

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

export function PosTerminal({
  isActive = true,
  medicines,
  todaySalesRs = 0,
  lowStockCount = 0,
  nextInvoiceNumber,
  onLowStockClick,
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
  const [discountPreset, setDiscountPreset] = useState<DiscountPreset>("0");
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
  const [isPassingBill, setIsPassingBill] = useState(false);

  // Add-to-Shopping-Cart Flight Animation State (Image 2 / animmasterlib.dev/grids)
  const [flyingTokens, setFlyingTokens] = useState<FlyingCartToken[]>([]);
  const [cartBadgePulse, setCartBadgePulse] = useState(false);
  const [lastAddedLineId, setLastAddedLineId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const cardElementRefs = useRef<Map<string, HTMLElement>>(new Map());
  const visualStageRefs = useRef<Map<string, HTMLElement>>(new Map());
  const cartTargetBadgeRef = useRef<HTMLDivElement>(null);
  const currentBillPanelRef = useRef<HTMLElement>(null);
  const cartItemsListRef = useRef<HTMLUListElement>(null);
  const isSubmittingBillRef = useRef(false);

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

  const storeStats = useMemo(() => {
    const active = medicines.filter((m) => m.isActive);
    let inStockCount = 0;
    let totalUnits = 0;
    for (const med of active) {
      if (med.stockQuantity > 0) inStockCount += 1;
      totalUnits += med.stockQuantity;
    }
    const readyPct =
      active.length > 0 ? Math.round((inStockCount / active.length) * 100) : 100;
    return {
      activeCount: active.length,
      inStockCount,
      totalUnits,
      readyPct,
    };
  }, [medicines]);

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

  const discountEligibilityBreakdown = useMemo(() => {
    let eligibleCount = 0;
    let netRateCount = 0;
    for (const line of syncedCart) {
      if (line.isDiscountEligible || line.manualDiscountOverride) {
        eligibleCount += 1;
      } else {
        netRateCount += 1;
      }
    }
    return { eligibleCount, netRateCount };
  }, [syncedCart]);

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

  const launchAddToCartFlight = (
    medicine: Medicine,
    chosenUnit: SoldUnitType
  ) => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const sourceEl =
      visualStageRefs.current.get(medicine.id) ??
      cardElementRefs.current.get(medicine.id);
    const targetEl = cartTargetBadgeRef.current;
    if (!sourceEl || !targetEl) return;

    const sRect = sourceEl.getBoundingClientRect();
    const tRect = targetEl.getBoundingClientRect();
    if (sRect.width === 0 || tRect.width === 0) return;

    const mult = getUnitMultiplier(medicine, chosenUnit);
    const token: FlyingCartToken = {
      id: `fly-${medicine.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      medicineName: medicine.name,
      category: medicine.category,
      unitLabel: `+1 ${getUnitLabel(medicine, chosenUnit)}`,
      priceText: formatRs(medicine.unitPrice * mult),
      startX: sRect.left + sRect.width / 2 - 84,
      startY: sRect.top + sRect.height / 2 - 28,
      startWidth: 168,
      endX: tRect.left + tRect.width / 2 - 60,
      endY: tRect.top + tRect.height / 2 - 18,
    };

    setFlyingTokens((prev) => [...prev.slice(-4), token]);
    window.setTimeout(() => {
      setCartBadgePulse(true);
      window.setTimeout(() => setCartBadgePulse(false), 360);
    }, 340);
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

    const targetLineId = `line-${medicine.id}-${chosenUnit.toLowerCase()}`;
    launchAddToCartFlight(medicine, chosenUnit);
    setLastAddedLineId(targetLineId);
    window.setTimeout(() => {
      setLastAddedLineId((curr) => (curr === targetLineId ? null : curr));
    }, 650);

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
    // Clicking an active non-zero preset (e.g. 10% or 12%) toggles it off back to 0%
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
    setEditingDiscountLineId(null);
    setEditingDiscountError(null);
    setStockNotice(null);
    setBillError(null);
    setBillSuccessBanner(null);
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

  const handlePassBill = async () => {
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
        setBillError(result.error);
        return;
      }

      setCart([]);
      setDiscountPreset("0");
      setCustomDiscount("5");
      setPaymentMethod("Cash");
      setEditingDiscountLineId(null);
      setEditingDiscountError(null);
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
      setBillError("Unable to complete checkout. Check connection and try again.");
    }
  };

  const keyboardHandlersRef = useRef({
    isActive,
    filteredMedicines,
    safeHighlightedIndex,
    cartLength: syncedCart.length,
    isPassingBill,
    handlePassBill,
    handleAddToCart,
  });

  useEffect(() => {
    keyboardHandlersRef.current = {
      isActive,
      filteredMedicines,
      safeHighlightedIndex,
      cartLength: syncedCart.length,
      isPassingBill,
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
        if (
          keyboardHandlersRef.current.cartLength > 0 &&
          !keyboardHandlersRef.current.isPassingBill
        ) {
          event.preventDefault();
          void keyboardHandlersRef.current.handlePassBill();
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
    <MotionConfig reducedMotion="user">
      <section
        aria-label="Counter billing workspace"
        className={`w-full ${syncedCart.length > 0 ? "pb-24 lg:pb-4" : "pb-4"}`}
      >
        {/* Flying Add-to-Shopping-Cart Layer (Image 2 / animmasterlib.dev/grids) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
        >
          <AnimatePresence>
            {flyingTokens.map((token) => (
              <motion.div
                key={token.id}
                initial={{
                  opacity: 0.98,
                  x: token.startX,
                  y: token.startY,
                  scale: 1,
                }}
                animate={{
                  opacity: [1, 1, 0.25],
                  x: [
                    token.startX,
                    token.startX + (token.endX - token.startX) * 0.45,
                    token.endX,
                  ],
                  y: [
                    token.startY,
                    Math.min(token.startY, token.endY) - 48,
                    token.endY,
                  ],
                  scale: [1, 0.9, 0.45],
                }}
                exit={{ opacity: 0 }}
                transition={{
                  duration: 0.48,
                  ease: [0.22, 1, 0.36, 1],
                }}
                onAnimationComplete={() => {
                  setFlyingTokens((prev) =>
                    prev.filter((item) => item.id !== token.id)
                  );
                }}
                style={{ width: token.startWidth }}
                className="fixed left-0 top-0 flex items-center justify-between gap-2 rounded-[16px] border-2 border-[#141519] bg-[#E4F774] px-3 py-2 text-[#141519] shadow-2xl"
              >
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-bold leading-tight">
                    {token.medicineName}
                  </div>
                  <div className="text-[10px] font-semibold opacity-80">
                    {token.unitLabel}
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-[#141519] px-2 py-0.5 tabular-nums text-[10px] font-bold text-[#E4F774]">
                  {token.priceText}
                </span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(360px,2fr)]">
          {/* LEFT COLUMN (~60%): Bento Summary Row + Search & Category Pills + Animmasterlib Medicine Grid */}
          <div className="flex min-w-0 flex-col gap-4">
            {/* IMAGE 1 SIGNATURE 3-CARD BENTO METRICS ROW */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              {/* Bento Card 1: Warm Alabaster Operations Card */}
              <div className="porcelain-card flex flex-col justify-between gap-3 rounded-[22px] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-[#141519]">
                    Catalog Stock
                  </span>
                  <span className="rounded-full bg-[#E4F774] px-2 py-0.5 tabular-nums text-[11px] font-bold text-[#141519]">
                    {storeStats.readyPct}% Ready
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="tabular-nums text-[30px] font-bold leading-none tracking-[-0.03em] text-[#141519]">
                    {storeStats.inStockCount}
                  </span>
                  <span className="tabular-nums text-[13px] font-semibold text-[var(--text-secondary)]">
                    / {storeStats.activeCount} items
                  </span>
                </div>
                <CapsuleStockMeter
                  current={storeStats.inStockCount}
                  max={storeStats.activeCount}
                  segments={8}
                  size="lg"
                />
              </div>

              {/* Bento Card 2: Signature Electric Lime-Chartreuse Card (#E4F774) */}
              <div className="volt-bento-card flex flex-col justify-between gap-3 rounded-[22px] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-[#141519]">
                    Today&apos;s Revenue
                  </span>
                  <span className="rounded-full bg-white/90 px-2 py-0.5 tabular-nums text-[11px] font-bold text-[#141519]">
                    {activeDiscountRate}% Preset
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="tabular-nums text-[26px] font-bold leading-none tracking-[-0.03em] text-[#141519]">
                    {formatRs(todaySalesRs)}
                  </span>
                </div>
                <CapsuleStockMeter
                  current={Math.min(8, Math.max(2, Math.round(todaySalesRs / 400)))}
                  max={8}
                  segments={8}
                  size="lg"
                />
              </div>

              {/* Bento Card 3: Deep Obsidian Feature Action Card (#141519) */}
              <div className="obsidian-bento-card flex flex-col justify-between gap-3 rounded-[22px] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[14px] font-semibold leading-snug text-white">
                    Take Stock Control to the Next Level
                  </div>
                  <Sparkles
                    className="h-4 w-4 shrink-0 text-[#E4F774]"
                    aria-hidden="true"
                  />
                </div>
                <div className="text-[12px] font-medium text-white/70">
                  {lowStockCount} medicines need restock attention.
                </div>
                <button
                  type="button"
                  onClick={onLowStockClick}
                  className="tactile-press inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full bg-white px-3.5 text-[12px] font-bold text-[#141519] shadow-sm hover:bg-[#E4F774]"
                >
                  <span>Inspect Low Stock</span>
                  <Play
                    className="h-3 w-3 fill-current"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {/* Search & Category Pill Bar (Image 1 Pill Row Reference) */}
            <div className="porcelain-card flex flex-col gap-3.5 rounded-[22px] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-[18px] font-bold tracking-[-0.02em] text-[#141519]">
                  Counter Billing
                </h1>
                <div className="flex flex-wrap items-center gap-3 text-[12px] font-medium text-[var(--text-secondary)]">
                  <span className="hidden items-center gap-1.5 sm:inline-flex">
                    <kbd className="rounded-[6px] border border-slate-900/12 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#141519]">
                      ↑↓
                    </kbd>
                    <span>select</span>
                    <kbd className="rounded-[6px] border border-slate-900/12 bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#141519]">
                      Enter
                    </kbd>
                    <span>add</span>
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 tabular-nums font-bold text-[#141519] shadow-2xs">
                    {filteredMedicines.length}{" "}
                    {filteredMedicines.length === 1 ? "item" : "items"} ready
                  </span>
                </div>
              </div>

              {/* Semantic Search Landmark */}
              <search className="relative flex items-center">
                <Search
                  aria-hidden="true"
                  strokeWidth={1.9}
                  className="pointer-events-none absolute left-4 h-5 w-5 text-[var(--text-secondary)]"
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
                  onKeyDown={handleSearchKeyDown}
                  aria-label="Search medicines by brand or generic name"
                  aria-activedescendant={
                    safeHighlightedIndex >= 0 &&
                    filteredMedicines[safeHighlightedIndex]
                      ? `medicine-card-${filteredMedicines[safeHighlightedIndex].id}`
                      : undefined
                  }
                  placeholder="Search medicine or generic…"
                  className={`min-h-[48px] w-full rounded-full border border-slate-900/12 bg-white pl-12 text-base font-medium text-[#141519] placeholder:text-[var(--text-muted)] shadow-2xs transition-colors focus:border-[#141519] focus:outline-none sm:text-[15px] ${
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
                    className="tactile-press absolute right-1.5 flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-900/5 hover:text-[#141519]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : (
                  <div className="pointer-events-none absolute right-3.5 hidden items-center gap-1 sm:flex">
                    <kbd className="rounded-md border border-slate-900/10 bg-[#F2F3F0] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                      /
                    </kbd>
                    <kbd className="rounded-md border border-slate-900/10 bg-[#F2F3F0] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                      F2
                    </kbd>
                  </div>
                )}
              </search>

              {/* Image 1 Pill Tabs: Active Obsidian (#141519), Inactive Crisp White */}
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
                      className={`tactile-press min-h-[42px] rounded-full px-4 text-[13px] font-semibold ${
                        isSelected
                          ? "bg-[#141519] text-white shadow-xs"
                          : "border border-slate-900/8 bg-white text-[#272932] hover:bg-[#E4F774]/40 hover:text-[#141519]"
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Inline Stock Limit Notice */}
            {stockNotice ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-between gap-3 rounded-[18px] border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] px-4 py-3 text-[14px] font-semibold text-[var(--status-amber-text)] shadow-2xs"
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle
                    strokeWidth={1.9}
                    className="h-4 w-4 shrink-0 text-[var(--status-amber)]"
                    aria-hidden="true"
                  />
                  <span>{stockNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStockNotice(null)}
                  aria-label="Dismiss stock notice"
                  className="tactile-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : null}

            {/* IMAGE 2 (ANIMMASTERLIB.DEV/GRIDS) INTERACTIVE MEDICINE GRID */}
            {filteredMedicines.length === 0 ? (
              <GlassSurface
                variant="porcelain"
                padding="lg"
                className="flex flex-col items-center justify-center gap-3 py-14 text-center"
              >
                <ShoppingBag
                  strokeWidth={1.75}
                  className="h-8 w-8 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <p className="text-[16px] font-semibold text-[#141519]">
                  No medicines match &ldquo;{searchQuery || selectedCategory}
                  &rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCategory("All");
                    setHighlightedIndex(0);
                  }}
                  className="tactile-press min-h-[44px] rounded-full bg-[#141519] px-5 text-[13px] font-semibold text-white"
                >
                  Show all medicines
                </button>
              </GlassSurface>
            ) : (
              <div className="med-grid-stage grid grid-cols-1 gap-4 md:grid-cols-2">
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
                  const isInCart = reserved > 0;
                  const unitRateNoun = getBaseUnitRateNoun(medicine.category);
                  const fullBoxCap = Math.max(
                    medicine.minStockThreshold * 3,
                    medicine.unitsPerStrip * medicine.stripsPerBox
                  );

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
                      className="med-grid-item flex"
                    >
                      <GlassSurface
                        variant="porcelain"
                        padding="md"
                        interactive={!isOutOfStock}
                        as="article"
                        onClick={() => setHighlightedIndex(index)}
                        className={`flex w-full flex-col justify-between gap-3.5 rounded-[22px] ${
                          isOutOfStock ? "opacity-75" : ""
                        } ${
                          isInCart
                            ? "ring-2 ring-[#141519]"
                            : isHighlighted
                              ? "ring-2 ring-[#141519]/45"
                              : ""
                        }`}
                      >
                        {/* Compact Non-Overlapping Studio Header: Icon + Category on Left, Clear Stock Numbers & Meter on Right */}
                        <div
                          ref={(el: HTMLDivElement | null) => {
                            if (el) {
                              visualStageRefs.current.set(medicine.id, el);
                            } else {
                              visualStageRefs.current.delete(medicine.id);
                            }
                          }}
                          className="flex items-center justify-between gap-3 rounded-[16px] border border-slate-900/6 bg-[#EFF1ED]/85 px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <MedicineStudioVisual
                              category={medicine.category}
                              isHighlighted={isHighlighted}
                              isInCart={isInCart}
                            />
                            <div className="flex flex-col items-start gap-1">
                              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#141519] shadow-2xs">
                                {medicine.category}
                              </span>
                              {!medicine.isDiscountEligible ? (
                                <span className="rounded-full border border-slate-900/10 bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-[#272932]">
                                  Net Rate
                                </span>
                              ) : null}
                            </div>
                          </div>

                          {/* Unobstructed Stock Numbers & Status Pill Top-Right */}
                          <div className="flex shrink-0 flex-col items-end gap-1.5">
                            {isOutOfStock ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3 py-1 text-[12px] font-extrabold text-[var(--status-rose-text)]">
                                <AlertTriangle
                                  strokeWidth={2}
                                  className="h-3.5 w-3.5 text-[var(--status-rose)]"
                                  aria-hidden="true"
                                />
                                Out of stock (0)
                              </span>
                            ) : isLowStock ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#141519]/25 bg-[#E4F774] px-3 py-1 tabular-nums text-[12px] font-extrabold text-[#141519] shadow-2xs">
                                <AlertTriangle
                                  strokeWidth={2}
                                  className="h-3.5 w-3.5 text-[#141519]"
                                  aria-hidden="true"
                                />
                                {medicine.stockQuantity} left
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/8 bg-white px-3 py-1 tabular-nums text-[12px] font-extrabold text-[#141519] shadow-2xs">
                                <span
                                  aria-hidden="true"
                                  className="h-2 w-2 rounded-full bg-[#16A34A]"
                                />
                                {medicine.stockQuantity} in stock
                              </span>
                            )}

                            <CapsuleStockMeter
                              current={medicine.stockQuantity}
                              max={fullBoxCap}
                              segments={6}
                              status={stockStatus}
                              size="sm"
                            />
                          </div>
                        </div>

                        {/* Title + Generic + Pack Breakdown + Reserved Status Row */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h2 className="truncate text-[17px] font-bold leading-snug text-[#141519]">
                                {medicine.name}
                              </h2>
                              <ArrowUpRight
                                className="h-4 w-4 shrink-0 text-[var(--text-secondary)] opacity-60"
                                aria-hidden="true"
                              />
                            </div>
                            <p className="mt-0.5 truncate text-[13px] font-medium text-[var(--text-secondary)]">
                              {medicine.genericName}
                            </p>
                            <p className="mt-1 tabular-nums text-[12px] font-bold text-[#141519]/80">
                              {formatPackBreakdown(
                                medicine.stockQuantity,
                                medicine
                              )}
                            </p>
                          </div>

                          {reserved > 0 ? (
                            <div className="flex shrink-0 flex-col items-end">
                              <span className="rounded-full bg-[#141519] px-2.5 py-1 tabular-nums text-[11px] font-bold text-[#E4F774]">
                                {reserved} in bill · {remainingAvailable} avail
                              </span>
                            </div>
                          ) : null}
                        </div>

                        {/* English Unit Switcher (Loose / Tablet Pack / Full Box) */}
                        <div
                          role="group"
                          aria-label={`Select pack unit for ${medicine.name}`}
                          className={`segmented-track grid gap-1 rounded-[14px] p-1 ${
                            availableUnits.length === 3
                              ? "grid-cols-3"
                              : availableUnits.length === 2
                                ? "grid-cols-2"
                                : "grid-cols-1"
                          }`}
                        >
                          {availableUnits.map((unitType) => {
                            const isUnitSelected = selectedUnit === unitType;
                            const unitMult = getUnitMultiplier(
                              medicine,
                              unitType
                            );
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
                                className={`tactile-press flex min-h-[44px] flex-col items-center justify-center rounded-[10px] border px-2 py-1 text-center disabled:cursor-not-allowed disabled:opacity-40 ${
                                  isUnitSelected && !unitDisabled
                                    ? "border-[#141519] bg-[#141519] text-white shadow-xs"
                                    : "border-transparent bg-transparent text-[#272932] hover:bg-white/80 hover:text-[#141519]"
                                }`}
                              >
                                <span className="text-[12px] font-bold leading-tight">
                                  {getUnitLabel(medicine, unitType)}
                                </span>
                                <span
                                  className={`tabular-nums text-[10px] font-medium ${
                                    isUnitSelected && !unitDisabled
                                      ? "text-[#E4F774]"
                                      : "text-[var(--text-secondary)]"
                                  }`}
                                >
                                  {getUnitShortSubtitle(medicine, unitType)}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Price + Animmasterlib Add to Cart CTA */}
                        <div className="flex items-center justify-between gap-3 border-t border-slate-900/7 pt-3">
                          <div>
                            <div className="tabular-nums text-[20px] font-bold tracking-[-0.02em] text-[#141519]">
                              {formatRs(packPrice)}
                            </div>
                            <div className="tabular-nums text-[12px] font-medium text-[var(--text-secondary)]">
                              {formatRs(medicine.unitPrice)} / {unitRateNoun}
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
                            className={`tactile-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-bold shadow-xs ${
                              isOutOfStock
                                ? "cursor-not-allowed bg-slate-200 text-slate-500 shadow-none"
                                : isAtCartLimit
                                  ? "border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]"
                                  : "bg-[#141519] text-white hover:bg-[#E4F774] hover:text-[#141519]"
                            }`}
                          >
                            <Plus
                              strokeWidth={2.2}
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{isAtCartLimit ? "Maxed" : "Add to Cart"}</span>
                          </button>
                        </div>
                      </GlassSurface>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT COLUMN (~40%): Sticky Bill Register with Mini Scrollbar & Flight Landing Target */}
          <div
            ref={(el: HTMLDivElement | null) => {
              currentBillPanelRef.current = el;
            }}
            id="current-bill-panel"
            role="region"
            aria-label="Current bill drawer"
            className="glass-panel mini-scrollbar flex max-h-[540px] min-w-0 flex-col gap-4 overflow-y-auto overscroll-contain rounded-[24px] p-4 sm:p-5 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)]"
          >
            {/* Drawer Header with Cart Landing Target Badge, Mini Up/Down Scroll Controls & Clear */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-900/8 pb-3.5">
              <div className="min-w-0">
                <div
                  ref={cartTargetBadgeRef}
                  className="flex items-center gap-2.5"
                >
                  <h2 className="text-[19px] font-bold tracking-[-0.02em] text-[#141519]">
                    Current Bill
                  </h2>
                  <motion.span
                    animate={
                      cartBadgePulse
                        ? { scale: [1, 1.24, 1] }
                        : { scale: 1 }
                    }
                    transition={{ duration: 0.32 }}
                    className="rounded-full bg-[#E4F774] px-3 py-0.5 tabular-nums text-[12px] font-bold text-[#141519] ring-1 ring-[#141519]/15"
                  >
                    {syncedCart.length}{" "}
                    {syncedCart.length === 1 ? "item" : "items"}
                  </motion.span>
                </div>
                <div className="mt-1 font-mono text-[12px] font-medium text-[var(--text-secondary)]">
                  {nextInvoiceNumber}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {/* Mini Scroll Upside / Downside Controls for Current Bill */}
                <div
                  role="group"
                  aria-label="Scroll current bill upside or downside"
                  className="segmented-track inline-flex items-center gap-0.5 rounded-full p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => handleScrollCurrentBill("up")}
                    aria-label="Scroll bill upside"
                    title="Scroll bill upside"
                    className="tactile-press flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#141519] shadow-2xs hover:bg-[#141519] hover:text-[#E4F774]"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScrollCurrentBill("down")}
                    aria-label="Scroll bill downside"
                    title="Scroll bill downside"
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
                      !billSuccessBanner) ||
                    isPassingBill
                  }
                  className="tactile-press min-h-[38px] rounded-full border border-slate-900/10 bg-white px-3.5 text-[13px] font-semibold text-[#141519] hover:bg-[#F2F3F0] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Cart Items with Mini Scrollbar, Scroll Containment & Landing Highlight */}
            {syncedCart.length === 0 ? (
              <div className="segmented-track flex flex-col items-center justify-center gap-2 rounded-[18px] px-4 py-8 text-center">
                <ReceiptText
                  strokeWidth={1.75}
                  className="h-7 w-7 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <p className="text-[15px] font-bold text-[#141519]">
                  Bill is empty
                </p>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  Select Loose, Tablet Pack, or Full Box and click Add to Cart.
                </p>
              </div>
            ) : (
              <ul
                ref={cartItemsListRef}
                aria-label="Bill line items"
                className="mini-scrollbar flex max-h-[250px] flex-col gap-2.5 overflow-y-auto overscroll-contain pr-1.5"
              >
                <AnimatePresence initial={false} mode="popLayout">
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
                    const isEditingDiscount =
                      editingDiscountLineId === item.lineId;
                    const isFreshlyAdded = lastAddedLineId === item.lineId;

                    return (
                      <motion.li
                        key={item.lineId}
                        layout="position"
                        initial={{ opacity: 0, y: 8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{
                          opacity: 0,
                          y: -6,
                          scale: 0.98,
                          transition: {
                            duration: 0.15,
                            ease: [0.23, 1, 0.32, 1],
                          },
                        }}
                        transition={{
                          duration: 0.22,
                          ease: [0.23, 1, 0.32, 1],
                        }}
                        className={`porcelain-card flex flex-col gap-3 rounded-[18px] p-3.5 transition-colors duration-300 ${
                          exceedsLiveStock
                            ? "border-[var(--status-rose-border)] bg-[var(--status-rose-bg)]"
                            : isFreshlyAdded
                              ? "border-[#141519]/30 bg-[#E4F774]/45"
                              : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[15px] font-bold leading-snug text-[#141519]">
                              {item.medicineName}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-[#141519] px-2.5 py-0.5 text-[11px] font-bold text-[#E4F774]">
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
                              <span className="tabular-nums text-[12px] font-semibold text-[var(--text-secondary)]">
                                {item.baseUnitsCount}{" "}
                                {item.baseUnitsCount === 1 ? "unit" : "units"}{" "}
                                total
                              </span>
                            </div>
                            {isRemovedFromCatalog ? (
                              <div className="mt-1 text-[12px] font-semibold text-[var(--status-rose-text)]">
                                Removed from Live Stock — remove from bill to
                                pass
                              </div>
                            ) : exceedsLiveStock ? (
                              <div className="mt-1 text-[12px] font-semibold text-[var(--status-rose-text)]">
                                Exceeds live stock ({med.stockQuantity} in
                                stock, {remainingOtherLines} available for this
                                line)
                              </div>
                            ) : null}
                          </div>

                          {/* Clickable Per-Row Discount Override Trigger */}
                          <button
                            type="button"
                            onClick={() => handleStartRowDiscountEdit(item)}
                            aria-expanded={isEditingDiscount}
                            aria-label={`Override discount for ${item.medicineName}`}
                            title="Click to set a custom % discount for this row"
                            className={`tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-full px-3 py-1 tabular-nums text-[11px] font-bold ${
                              item.manualDiscountOverride
                                ? "border border-[#141519] bg-[#141519] text-[#E4F774]"
                                : item.discountPercent > 0
                                  ? "bg-[#E4F774] text-[#141519] ring-1 ring-[#141519]/15"
                                  : "bg-white text-[var(--text-secondary)] ring-1 ring-slate-900/10"
                            }`}
                          >
                            <span>
                              {item.manualDiscountOverride
                                ? `${item.discountPercent}% Custom`
                                : item.isDiscountEligible
                                  ? `${item.discountPercent}% off`
                                  : "Net Rate"}
                            </span>
                            <Pencil
                              strokeWidth={1.85}
                              className="h-3 w-3 opacity-75"
                              aria-hidden="true"
                            />
                          </button>
                        </div>

                        {/* Inline Compact Row Discount Override Editor */}
                        {isEditingDiscount ? (
                          <div className="flex flex-col gap-2 rounded-[14px] border border-slate-900/15 bg-white p-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <label
                                htmlFor={`row-discount-${item.lineId}`}
                                className="text-[12px] font-bold text-[#141519]"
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
                                className="min-h-[42px] w-20 rounded-[10px] border border-slate-900/15 bg-[#F2F3F0] px-2.5 text-base font-bold tabular-nums text-[#141519] focus:border-[#141519] focus:outline-none sm:text-[13px]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleApplyRowDiscount(item.lineId)
                                }
                                className="tactile-press inline-flex min-h-[42px] items-center gap-1 rounded-full bg-[#141519] px-3.5 text-[12px] font-bold text-white"
                              >
                                <Check
                                  strokeWidth={2}
                                  className="h-3.5 w-3.5 text-[#E4F774]"
                                  aria-hidden="true"
                                />
                                <span>Apply</span>
                              </button>
                              {item.manualDiscountOverride ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleResetRowDiscount(item.lineId)
                                  }
                                  className="tactile-press inline-flex min-h-[42px] items-center gap-1 rounded-full border border-slate-900/10 bg-[#F2F3F0] px-3 text-[12px] font-semibold text-[#141519]"
                                >
                                  <RotateCcw
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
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
                                className="tactile-press ml-auto flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-slate-200/70"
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
                          {/* Quantity Stepper + Direct Keyboard Qty Input + Remove */}
                          <div className="flex items-center gap-1.5">
                            {item.packQuantity > 2 ? (
                              <button
                                type="button"
                                onClick={() => handleUpdateQty(item.lineId, -2)}
                                title="Minus 2"
                                className="tactile-press flex h-9 items-center justify-center rounded-full border border-rose-600/20 bg-rose-50 px-2.5 font-mono text-[12px] font-bold text-rose-900 hover:bg-rose-600 hover:text-white"
                              >
                                −2
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.lineId, -1)}
                              aria-label={`Decrease quantity for ${item.medicineName}`}
                              className="tactile-press flex h-9 w-9 items-center justify-center rounded-full border border-slate-900/10 bg-white text-[#141519] shadow-2xs hover:bg-[#141519] hover:text-white"
                            >
                              <Minus
                                strokeWidth={2}
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </button>
                            <input
                              type="number"
                              min={1}
                              step={1}
                              value={item.packQuantity}
                              onChange={(e) => {
                                const parsed = strictParseNumber(
                                  e.target.value
                                );
                                if (
                                  med &&
                                  parsed !== null &&
                                  Number.isInteger(parsed) &&
                                  parsed >= 0
                                ) {
                                  const res = setMedicineCartQuantity(
                                    syncedCart,
                                    med,
                                    item.unitType,
                                    parsed,
                                    activeDiscountRate,
                                    true
                                  );
                                  setCart(res.cart);
                                  if (!res.ok && res.shortfallMessage) {
                                    setStockNotice(res.shortfallMessage);
                                  } else {
                                    setStockNotice(null);
                                  }
                                }
                              }}
                              aria-label={`Quantity for ${item.medicineName}`}
                              className="h-9 w-14 rounded-xl border border-slate-900/15 bg-white px-1.5 text-center font-mono text-[14px] font-extrabold tabular-nums text-[#141519] focus:border-[#141519] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.lineId, 1)}
                              aria-disabled={!canIncrement}
                              aria-label={`Increase quantity for ${item.medicineName}`}
                              className={`tactile-press flex h-9 w-9 items-center justify-center rounded-full border ${
                                canIncrement
                                  ? "border-slate-900/10 bg-white text-[#141519] shadow-2xs hover:bg-[#141519] hover:text-white"
                                  : "border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)] opacity-85"
                              }`}
                            >
                              <Plus
                                strokeWidth={2}
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(item.lineId)}
                              aria-label={`Remove ${item.medicineName} from bill`}
                              className="tactile-press flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--status-rose-bg)] hover:text-[var(--status-rose-text)]"
                            >
                              <Trash2
                                strokeWidth={1.85}
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </button>
                          </div>

                          <div className="text-right">
                            <div className="tabular-nums text-[16px] font-bold text-[#141519]">
                              {formatRs(lineTotals.netTotal)}
                            </div>
                            {lineTotals.discountAmount > 0 ? (
                              <div className="tabular-nums text-[12px] text-[var(--text-muted)] line-through">
                                {formatRs(lineTotals.grossTotal)}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            )}

            {/* Selective Discount Presets (Obsidian & Volt Track) */}
            <div className="flex flex-col gap-2.5 border-t border-slate-900/8 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[14px] font-bold text-[#141519]">
                  Selective Discount
                </span>
                <span className="tabular-nums text-[12px] font-semibold text-[var(--text-secondary)]">
                  {syncedCart.length > 0 &&
                  discountEligibilityBreakdown.netRateCount > 0
                    ? `${discountEligibilityBreakdown.eligibleCount} eligible · ${discountEligibilityBreakdown.netRateCount} net rate`
                    : "Eligible items only"}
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
                      className={`tactile-press min-h-[40px] rounded-full px-2 text-[13px] font-bold tabular-nums ${
                        isSelected
                          ? "bg-[#141519] text-[#E4F774] shadow-xs"
                          : "text-[#272932] hover:bg-white/80 hover:text-[#141519]"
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
                      className="text-[13px] font-semibold text-[var(--text-secondary)]"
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
                      onChange={(e) =>
                        handleCustomDiscountChange(e.target.value)
                      }
                      onBlur={() => {
                        const clamped = computePresetRate(
                          "custom",
                          customDiscount
                        );
                        setCustomDiscount(String(clamped));
                      }}
                      className="min-h-[42px] w-28 rounded-full border border-slate-900/15 bg-white px-3.5 text-base font-bold tabular-nums text-[#141519] focus:border-[#141519] focus:outline-none sm:text-[14px]"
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

            {/* Custom Branded Payment Methods: Cash, Debit Card, JazzCash */}
            <div className="flex flex-col gap-2.5">
              <span className="text-[14px] font-bold text-[#141519]">
                Payment Method
              </span>
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_METHODS.map((method) => {
                  const isSelected = paymentMethod === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setPaymentMethod(method.id)}
                      aria-pressed={isSelected}
                      className={`tactile-press flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-[16px] border px-2 py-1.5 text-[12px] font-bold ${
                        isSelected
                          ? "border-[#141519] bg-[#E4F774] text-[#141519] shadow-xs"
                          : "border-slate-900/10 bg-white text-[#272932] hover:bg-[#F2F3F0]"
                      }`}
                    >
                      {method.renderIcon("h-5 w-7 shrink-0")}
                      <span className="truncate">{method.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Totals & Atomic Pass Bill Obsidian CTA */}
            <div className="flex flex-col gap-3 border-t border-slate-900/8 pt-4">
              <div className="flex items-center justify-between text-[14px]">
                <span className="font-medium text-[var(--text-secondary)]">
                  Subtotal
                </span>
                <span className="tabular-nums font-bold text-[#141519]">
                  {formatRs(totals.subtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between text-[14px]">
                <span className="font-medium text-[var(--text-secondary)]">
                  Discount Saved
                </span>
                <span className="rounded-full bg-[#E4F774] px-2.5 py-0.5 tabular-nums text-[13px] font-bold text-[#141519]">
                  -{formatRs(totals.discountAmount)}
                </span>
              </div>

              <div className="flex items-baseline justify-between border-t border-slate-900/8 pt-3">
                <span className="text-[16px] font-bold text-[#141519]">
                  Grand Total
                </span>
                <span className="tabular-nums text-[28px] font-bold leading-none tracking-[-0.03em] text-[#141519] sm:text-[32px]">
                  {formatRs(totals.totalAmount)}
                </span>
              </div>

              {hasOverLimitLine && syncedCart.length > 0 ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--status-rose-text)]"
                >
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      strokeWidth={1.9}
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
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
                      className="tactile-press min-h-[40px] rounded-full bg-[var(--status-rose)] px-3 text-[12px] font-semibold text-white"
                    >
                      Remove unavailable
                    </button>
                  ) : null}
                </div>
              ) : null}

              {billError ? (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-[14px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--status-rose-text)]"
                >
                  <AlertTriangle
                    strokeWidth={1.9}
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{billError}</span>
                </div>
              ) : null}

              {billSuccessBanner ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-2 rounded-[14px] border border-[#141519]/20 bg-[#E4F774] px-3.5 py-2.5 text-[13px] font-bold text-[#141519]"
                >
                  <Check
                    strokeWidth={2.2}
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{billSuccessBanner}</span>
                </div>
              ) : null}

              <button
                type="button"
                aria-busy={isPassingBill}
                disabled={
                  syncedCart.length === 0 || hasOverLimitLine || isPassingBill
                }
                onClick={() => void handlePassBill()}
                className="tactile-press flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-[#141519] px-5 text-[16px] font-bold text-white shadow-md hover:bg-[#23252D] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none"
              >
                {isPassingBill ? (
                  <Loader2
                    className="h-5 w-5 shrink-0 animate-spin text-[#E4F774]"
                    aria-hidden="true"
                  />
                ) : (
                  <ReceiptText
                    strokeWidth={2}
                    className="h-5 w-5 shrink-0 text-[#E4F774]"
                    aria-hidden="true"
                  />
                )}
                <span>{isPassingBill ? "Passing Bill…" : "Pass Bill"}</span>
                {!isPassingBill ? (
                  <kbd className="ml-1 hidden rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#E4F774] sm:inline-block">
                    F9 / Ctrl+Enter
                  </kbd>
                ) : null}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Floating Checkout Dock */}
        {syncedCart.length > 0 ? (
          <div className="fixed inset-x-4 bottom-4 z-20 lg:hidden">
            <div className="obsidian-bento-card flex items-center justify-between gap-3 rounded-full px-5 py-3 shadow-2xl">
              <div className="min-w-0">
                <div className="tabular-nums text-[11px] font-semibold text-white/75">
                  {syncedCart.length}{" "}
                  {syncedCart.length === 1 ? "item" : "items"} in bill
                </div>
                <div className="tabular-nums text-[18px] font-bold text-[#E4F774]">
                  {formatRs(totals.totalAmount)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  document
                    .getElementById("current-bill-panel")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="tactile-press inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#E4F774] px-4 text-[13px] font-bold text-[#141519]"
              >
                <span>Review Bill</span>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </MotionConfig>
  );
}
