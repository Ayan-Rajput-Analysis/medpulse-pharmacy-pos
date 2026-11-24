import type {
  CartItem,
  Medicine,
  MedicineCategory,
  PaymentMethod,
  SaleItemRecord,
  SaleRecord,
  SoldUnitType,
} from "@/types/pos";

export type StockStatus = "out" | "low" | "healthy";

export interface CartLineTotals {
  grossTotal: number;
  discountAmount: number;
  netTotal: number;
}

export interface CartTotals {
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  totalBaseUnits: number;
}

export type CartMutationResult =
  | { ok: true; cart: CartItem[] }
  | { ok: false; cart: CartItem[]; error: string; remainingUnits?: number };

export type PassBillResult =
  | { ok: true; medicines: Medicine[]; sale: SaleRecord }
  | { ok: false; error: string };

export type RestockResult =
  | { ok: true; medicines: Medicine[]; updatedMedicine: Medicine }
  | { ok: false; error: string };

export interface MedicineUpsertInput {
  name: string;
  genericName: string;
  category: MedicineCategory;
  unitsPerStrip: number;
  stripsPerBox: number;
  unitPrice: number;
  isDiscountEligible: boolean;
  stockQuantity: number;
  minStockThreshold: number;
}

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const scaled = value * 100;
  const rounded = Math.round(scaled + Math.sign(scaled) * 1e-9) / 100;
  return rounded === 0 ? 0 : rounded;
}

export function clampDiscountPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return roundCurrency(Math.min(100, Math.max(0, value)));
}

export function formatRs(amount: number): string {
  const rounded = roundCurrency(amount);
  const safeRounded = rounded === 0 ? 0 : rounded;
  const hasDecimals = Math.abs(safeRounded - Math.round(safeRounded)) >= 0.005;
  const intRounded = Math.round(safeRounded) === 0 ? 0 : Math.round(safeRounded);
  return `Rs. ${new Intl.NumberFormat("en-PK", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(hasDecimals ? safeRounded : intRounded)}`;
}

export function getUnitMultiplier(
  medicine: Pick<Medicine, "unitsPerStrip" | "stripsPerBox">,
  unitType: SoldUnitType
): number {
  const unitsPerStrip = Math.max(1, Math.trunc(medicine.unitsPerStrip));
  const stripsPerBox = Math.max(1, Math.trunc(medicine.stripsPerBox));
  if (unitType === "LOOSE") return 1;
  if (unitType === "STRIP") return unitsPerStrip;
  return unitsPerStrip * stripsPerBox;
}

export function getAvailableUnits(
  medicine: Pick<Medicine, "unitsPerStrip" | "stripsPerBox">
): SoldUnitType[] {
  const units: SoldUnitType[] = ["LOOSE"];
  if (Math.trunc(medicine.unitsPerStrip) > 1) {
    units.push("STRIP");
  }
  if (Math.trunc(medicine.stripsPerBox) > 1) {
    units.push("BOX");
  }
  return units;
}

function getBaseSingleUnitNoun(category: MedicineCategory): string {
  switch (category) {
    case "Syrup":
    case "Drops":
      return "Bottle";
    case "Injection":
      return "Vial";
    case "Cream":
      return "Tube";
    default:
      return "Unit";
  }
}

export function getBaseUnitRateNoun(category: MedicineCategory): string {
  switch (category) {
    case "Tablet":
      return "tab";
    case "Syrup":
    case "Drops":
      return "bottle";
    case "Injection":
      return "vial";
    case "Cream":
      return "tube";
    default:
      return "unit";
  }
}

export function getUnitLabel(
  medicine: Pick<Medicine, "unitsPerStrip" | "category">,
  unitType: SoldUnitType
): string {
  if (unitType === "LOOSE") {
    return Math.trunc(medicine.unitsPerStrip) > 1
      ? "Loose"
      : getBaseSingleUnitNoun(medicine.category);
  }
  if (unitType === "STRIP") return "Tablet Pack";
  return "Full Box";
}

export function getUnitShortSubtitle(
  medicine: Pick<Medicine, "unitsPerStrip" | "stripsPerBox">,
  unitType: SoldUnitType
): string {
  const multiplier = getUnitMultiplier(medicine, unitType);
  if (unitType === "LOOSE") return "1 unit";
  if (unitType === "STRIP") return `Pack · ${multiplier}u`;
  return `Box · ${multiplier}u`;
}

export function formatPackBreakdown(
  stockQuantity: number,
  medicine: Pick<Medicine, "unitsPerStrip" | "stripsPerBox">
): string {
  const qty = Math.max(0, Math.floor(stockQuantity));
  if (qty === 0) return "0 units";

  const unitsPerStrip = Math.max(1, Math.floor(medicine.unitsPerStrip));
  const stripsPerBox = Math.max(1, Math.floor(medicine.stripsPerBox));
  const unitsPerBox = unitsPerStrip * stripsPerBox;

  if (unitsPerStrip === 1 && stripsPerBox === 1) {
    return `${qty} ${qty === 1 ? "unit" : "units"}`;
  }

  if (unitsPerStrip === 1 && stripsPerBox > 1) {
    const boxes = Math.floor(qty / unitsPerBox);
    const rem = qty % unitsPerBox;
    const parts: string[] = [];
    if (boxes > 0) parts.push(`${boxes} Full Box`);
    if (rem > 0) parts.push(`${rem} ${rem === 1 ? "unit" : "units"}`);
    return parts.join(" · ");
  }

  const boxes = stripsPerBox > 1 ? Math.floor(qty / unitsPerBox) : 0;
  const afterBoxes = stripsPerBox > 1 ? qty % unitsPerBox : qty;
  const strips = Math.floor(afterBoxes / unitsPerStrip);
  const loose = afterBoxes % unitsPerStrip;

  const parts: string[] = [];
  if (boxes > 0) parts.push(`${boxes} Full Box`);
  if (strips > 0) parts.push(`${strips} Tablet Pack`);
  if (loose > 0) parts.push(`${loose} Loose`);

  return parts.join(" · ");
}

export function getStockStatus(
  medicine: Pick<Medicine, "stockQuantity" | "minStockThreshold">
): StockStatus {
  if (medicine.stockQuantity <= 0) return "out";
  if (medicine.stockQuantity <= medicine.minStockThreshold) return "low";
  return "healthy";
}

export function countLowAndOutStock(medicines: readonly Medicine[]): number {
  let count = 0;
  for (const med of medicines) {
    if (med.isActive && med.stockQuantity <= med.minStockThreshold) {
      count += 1;
    }
  }
  return count;
}

export function getReservedBaseUnits(
  cart: readonly CartItem[],
  medicineId: string,
  excludeLineId?: string
): number {
  let total = 0;
  for (const line of cart) {
    if (line.medicineId === medicineId && line.lineId !== excludeLineId) {
      total += line.baseUnitsCount;
    }
  }
  return total;
}

export function getRemainingAvailableUnits(
  medicine: Pick<Medicine, "id" | "stockQuantity">,
  cart: readonly CartItem[],
  excludeLineId?: string
): number {
  const reserved = getReservedBaseUnits(cart, medicine.id, excludeLineId);
  return Math.max(0, Math.trunc(medicine.stockQuantity) - reserved);
}

export function getDefaultSelectedUnit(
  medicine: Pick<Medicine, "unitsPerStrip" | "stripsPerBox">,
  availableUnitsCount: number
): SoldUnitType {
  if (
    Math.trunc(medicine.unitsPerStrip) > 1 &&
    availableUnitsCount >= Math.trunc(medicine.unitsPerStrip)
  ) {
    return "STRIP";
  }
  return "LOOSE";
}

export function calculateLineTotals(item: CartItem): CartLineTotals {
  const grossTotal = roundCurrency(item.lineUnitPrice * item.packQuantity);
  const discountPct = clampDiscountPercent(item.discountPercent);
  const discountAmount = roundCurrency((grossTotal * discountPct) / 100);
  const netTotal = roundCurrency(Math.max(0, grossTotal - discountAmount));
  return { grossTotal, discountAmount, netTotal };
}

export function calculateCartTotals(cart: readonly CartItem[]): CartTotals {
  let subtotal = 0;
  let discountAmount = 0;
  let totalBaseUnits = 0;

  for (const item of cart) {
    const line = calculateLineTotals(item);
    subtotal += line.grossTotal;
    discountAmount += line.discountAmount;
    totalBaseUnits += item.baseUnitsCount;
  }

  const roundedSubtotal = roundCurrency(subtotal);
  const roundedDiscount = roundCurrency(discountAmount);
  const totalAmount = roundCurrency(Math.max(0, roundedSubtotal - roundedDiscount));

  return {
    subtotal: roundedSubtotal,
    discountAmount: roundedDiscount,
    totalAmount,
    totalBaseUnits,
  };
}

export function applyDiscountPresetToCart(
  cart: readonly CartItem[],
  rate: number
): CartItem[] {
  const safeRate = clampDiscountPercent(rate);
  return cart.map((line) => {
    if (line.manualDiscountOverride) return line;
    return {
      ...line,
      discountPercent: line.isDiscountEligible ? safeRate : 0,
    };
  });
}

export function addMedicineToCart(
  cart: readonly CartItem[],
  medicine: Medicine,
  unitType: SoldUnitType,
  activeDiscountRate: number
): CartMutationResult {
  if (!medicine.isActive || medicine.stockQuantity <= 0) {
    return {
      ok: false,
      cart: [...cart],
      remainingUnits: 0,
      error: `${medicine.name} is currently out of stock.`,
    };
  }

  const availableUnits = getAvailableUnits(medicine);
  const safeUnitType: SoldUnitType = availableUnits.includes(unitType)
    ? unitType
    : "LOOSE";
  const unitsMultiplier = getUnitMultiplier(medicine, safeUnitType);
  const remaining = getRemainingAvailableUnits(medicine, cart);

  if (remaining < unitsMultiplier) {
    const unitLabel = getUnitLabel(medicine, safeUnitType);
    const alreadyReserved = getReservedBaseUnits(cart, medicine.id);
    const detail =
      remaining === 0
        ? `All ${medicine.stockQuantity} units of ${medicine.name} are already in this bill.`
        : `Only ${remaining} base ${remaining === 1 ? "unit" : "units"} remaining for ${medicine.name} (${alreadyReserved} in bill) — cannot add 1 ${unitLabel} (${unitsMultiplier}u).`;
    return {
      ok: false,
      cart: [...cart],
      remainingUnits: remaining,
      error: detail,
    };
  }

  const lineId = `line-${medicine.id}-${safeUnitType.toLowerCase()}`;
  const existing = cart.find((item) => item.lineId === lineId);
  const lineUnitPrice = roundCurrency(medicine.unitPrice * unitsMultiplier);
  const safeUnitsPerStrip = Math.max(1, Math.trunc(medicine.unitsPerStrip));

  if (existing) {
    const nextCart = cart.map((item) => {
      if (item.lineId !== lineId) return item;
      const nextPack = item.packQuantity + 1;
      return {
        ...item,
        medicineName: medicine.name,
        genericName: medicine.genericName,
        category: medicine.category,
        unitsPerStrip: safeUnitsPerStrip,
        unitsMultiplier,
        packQuantity: nextPack,
        baseUnitsCount: nextPack * unitsMultiplier,
        unitPrice: medicine.unitPrice,
        lineUnitPrice,
        isDiscountEligible: medicine.isDiscountEligible,
      };
    });
    return { ok: true, cart: nextCart };
  }

  const safeRate = clampDiscountPercent(activeDiscountRate);
  const newLine: CartItem = {
    lineId,
    medicineId: medicine.id,
    medicineName: medicine.name,
    genericName: medicine.genericName,
    category: medicine.category,
    unitType: safeUnitType,
    packQuantity: 1,
    unitsMultiplier,
    baseUnitsCount: unitsMultiplier,
    unitPrice: medicine.unitPrice,
    lineUnitPrice,
    unitsPerStrip: safeUnitsPerStrip,
    isDiscountEligible: medicine.isDiscountEligible,
    discountPercent: medicine.isDiscountEligible ? safeRate : 0,
    manualDiscountOverride: false,
  };

  return { ok: true, cart: [...cart, newLine] };
}

export function syncCartWithMedicines(
  cart: readonly CartItem[],
  medicines: readonly Medicine[],
  activeDiscountRate: number
): CartItem[] {
  if (cart.length === 0) return [];

  const medicineById = new Map<string, Medicine>();
  for (const med of medicines) {
    medicineById.set(med.id, med);
  }

  const safeRate = clampDiscountPercent(activeDiscountRate);
  const synced: CartItem[] = [];
  const lineIndexById = new Map<string, number>();

  for (const line of cart) {
    const med = medicineById.get(line.medicineId);
    if (!med || !med.isActive) {
      synced.push(line);
      continue;
    }

    const availableUnits = getAvailableUnits(med);
    const unitRemainsAvailable = availableUnits.includes(line.unitType);
    const nextUnitType: SoldUnitType = unitRemainsAvailable
      ? line.unitType
      : "LOOSE";
    const nextMultiplier = getUnitMultiplier(med, nextUnitType);
    const nextPackQuantity = unitRemainsAvailable
      ? line.packQuantity
      : Math.max(1, line.baseUnitsCount);
    const nextLineId = `line-${med.id}-${nextUnitType.toLowerCase()}`;
    const nextLineUnitPrice = roundCurrency(med.unitPrice * nextMultiplier);
    const safeUnitsPerStrip = Math.max(1, Math.trunc(med.unitsPerStrip));
    const nextDiscountPercent = line.manualDiscountOverride
      ? clampDiscountPercent(line.discountPercent)
      : med.isDiscountEligible
        ? safeRate
        : 0;

    const existingIdx = lineIndexById.get(nextLineId);
    if (existingIdx !== undefined) {
      const target = synced[existingIdx];
      const mergedPackQty = target.packQuantity + nextPackQuantity;
      synced[existingIdx] = {
        ...target,
        packQuantity: mergedPackQty,
        baseUnitsCount: mergedPackQty * nextMultiplier,
      };
      continue;
    }

    lineIndexById.set(nextLineId, synced.length);
    synced.push({
      ...line,
      lineId: nextLineId,
      medicineName: med.name,
      genericName: med.genericName,
      category: med.category,
      unitType: nextUnitType,
      packQuantity: nextPackQuantity,
      unitsMultiplier: nextMultiplier,
      baseUnitsCount: nextPackQuantity * nextMultiplier,
      unitPrice: med.unitPrice,
      lineUnitPrice: nextLineUnitPrice,
      unitsPerStrip: safeUnitsPerStrip,
      isDiscountEligible: med.isDiscountEligible,
      discountPercent: nextDiscountPercent,
    });
  }

  return synced;
}

export function updateCartLineQuantity(
  cart: readonly CartItem[],
  medicine: Medicine | undefined,
  lineId: string,
  delta: number
): CartMutationResult {
  const target = cart.find((item) => item.lineId === lineId);
  if (!target) {
    return { ok: true, cart: [...cart] };
  }

  const nextPack = target.packQuantity + delta;
  if (nextPack <= 0) {
    return {
      ok: true,
      cart: cart.filter((item) => item.lineId !== lineId),
    };
  }

  if (delta > 0) {
    if (!medicine || !medicine.isActive) {
      return {
        ok: false,
        cart: [...cart],
        remainingUnits: 0,
        error: `${target.medicineName} is no longer active in inventory.`,
      };
    }

    const availableForThisLine = getRemainingAvailableUnits(
      medicine,
      cart,
      lineId
    );
    const neededBaseUnits = nextPack * target.unitsMultiplier;
    if (neededBaseUnits > availableForThisLine) {
      const remainingToAdd = Math.max(
        0,
        availableForThisLine - target.baseUnitsCount
      );
      return {
        ok: false,
        cart: [...cart],
        remainingUnits: remainingToAdd,
        error:
          remainingToAdd === 0
            ? `Stock limit reached for ${medicine.name} (${medicine.stockQuantity} base units in stock).`
            : `Only ${remainingToAdd} base ${remainingToAdd === 1 ? "unit" : "units"} remaining for ${medicine.name}; cannot add another ${getUnitLabel(medicine, target.unitType)} (${target.unitsMultiplier}u).`,
      };
    }
  }

  return {
    ok: true,
    cart: cart.map((item) => {
      if (item.lineId !== lineId) return item;
      return {
        ...item,
        packQuantity: nextPack,
        baseUnitsCount: nextPack * item.unitsMultiplier,
      };
    }),
  };
}

export interface SetCartQuantityResult {
  ok: boolean;
  cart: CartItem[];
  appliedPackQty: number;
  requestedPackQty: number;
  maxAvailablePacks: number;
  availableBaseUnits: number;
  shortfallPacks: number;
  shortfallBaseUnits: number;
  shortfallMessage: string | null;
}

/**
 * Sets an exact quantity (e.g. 5, 10, 12 tablets/packs) in one shot for a medicine + unit type.
 * If requested quantity exceeds live stock (e.g. customer asks for 12 tablets when 10 or 11 are in stock),
 * it computes the exact shortfall ("1 Goli Kam Hai" / "2 Goliyan Kam Hain") and optionally clamps to max available.
 */
export function setMedicineCartQuantity(
  cart: readonly CartItem[],
  medicine: Medicine,
  unitType: SoldUnitType,
  requestedPackQty: number,
  activeDiscountRate: number,
  clampToAvailable: boolean = true
): SetCartQuantityResult {
  const cleanRequested = Math.max(0, Math.trunc(requestedPackQty));
  const availableUnits = getAvailableUnits(medicine);
  const safeUnitType: SoldUnitType = availableUnits.includes(unitType)
    ? unitType
    : "LOOSE";
  const lineId = `line-${medicine.id}-${safeUnitType.toLowerCase()}`;
  const unitsMultiplier = getUnitMultiplier(medicine, safeUnitType);
  const availableForThisLine = getRemainingAvailableUnits(
    medicine,
    cart,
    lineId
  );
  const maxAvailablePacks = Math.max(
    0,
    Math.floor(availableForThisLine / unitsMultiplier)
  );

  if (cleanRequested <= 0) {
    return {
      ok: true,
      cart: cart.filter((item) => item.lineId !== lineId),
      appliedPackQty: 0,
      requestedPackQty: 0,
      maxAvailablePacks,
      availableBaseUnits: availableForThisLine,
      shortfallPacks: 0,
      shortfallBaseUnits: 0,
      shortfallMessage: null,
    };
  }

  const requestedBaseUnits = cleanRequested * unitsMultiplier;
  const hasShortfall =
    !medicine.isActive ||
    medicine.stockQuantity <= 0 ||
    requestedBaseUnits > availableForThisLine;

  const appliedPackQty = hasShortfall
    ? clampToAvailable
      ? maxAvailablePacks
      : cleanRequested
    : cleanRequested;

  const shortfallBaseUnits = Math.max(
    0,
    requestedBaseUnits - availableForThisLine
  );
  const shortfallPacks = Math.max(0, cleanRequested - maxAvailablePacks);

  let shortfallMessage: string | null = null;
  if (hasShortfall) {
    const isLooseTablet =
      medicine.category === "Tablet" && safeUnitType === "LOOSE";
    const unitLabel = getUnitLabel(medicine, safeUnitType);
    if (availableForThisLine <= 0) {
      shortfallMessage = `${medicine.name} Out of Stock (0 available)! Customer asked for ${cleanRequested} ${isLooseTablet ? "tablets" : unitLabel}, all ${cleanRequested} are missing from stock.`;
    } else if (isLooseTablet) {
      const urduGoli =
        shortfallBaseUnits === 1
          ? "1 Goli (Tablet) Kam Hai"
          : `${shortfallBaseUnits} Goliyan (Tablets) Kam Hain`;
      shortfallMessage = `${urduGoli} for ${medicine.name}! Customer asked for ${cleanRequested} tablets, but only ${availableForThisLine} in stock (${shortfallBaseUnits} not in stock). Bill set to max available ${maxAvailablePacks} tablets.`;
    } else {
      shortfallMessage = `${shortfallPacks} ${unitLabel} (${shortfallBaseUnits} base units) short for ${medicine.name}! Customer asked for ${cleanRequested} ${unitLabel} (${requestedBaseUnits}u), but only ${availableForThisLine} units in stock. Bill set to max available ${maxAvailablePacks}.`;
    }
  }

  let nextCart: CartItem[];
  if (appliedPackQty <= 0) {
    nextCart = cart.filter((item) => item.lineId !== lineId);
  } else {
    const existing = cart.find((item) => item.lineId === lineId);
    const lineUnitPrice = roundCurrency(medicine.unitPrice * unitsMultiplier);
    const safeUnitsPerStrip = Math.max(1, Math.trunc(medicine.unitsPerStrip));
    const safeRate = clampDiscountPercent(activeDiscountRate);

    if (existing) {
      nextCart = cart.map((item) => {
        if (item.lineId !== lineId) return item;
        return {
          ...item,
          medicineName: medicine.name,
          genericName: medicine.genericName,
          category: medicine.category,
          unitsPerStrip: safeUnitsPerStrip,
          unitsMultiplier,
          packQuantity: appliedPackQty,
          baseUnitsCount: appliedPackQty * unitsMultiplier,
          unitPrice: medicine.unitPrice,
          lineUnitPrice,
          isDiscountEligible: medicine.isDiscountEligible,
        };
      });
    } else {
      const newLine: CartItem = {
        lineId,
        medicineId: medicine.id,
        medicineName: medicine.name,
        genericName: medicine.genericName,
        category: medicine.category,
        unitType: safeUnitType,
        packQuantity: appliedPackQty,
        unitsMultiplier,
        baseUnitsCount: appliedPackQty * unitsMultiplier,
        unitPrice: medicine.unitPrice,
        lineUnitPrice,
        unitsPerStrip: safeUnitsPerStrip,
        isDiscountEligible: medicine.isDiscountEligible,
        discountPercent: medicine.isDiscountEligible ? safeRate : 0,
        manualDiscountOverride: false,
      };
      nextCart = [...cart, newLine];
    }
  }

  return {
    ok: !hasShortfall,
    cart: nextCart,
    appliedPackQty,
    requestedPackQty: cleanRequested,
    maxAvailablePacks,
    availableBaseUnits: availableForThisLine,
    shortfallPacks,
    shortfallBaseUnits,
    shortfallMessage,
  };
}

export function setCartLineDiscount(
  cart: readonly CartItem[],
  lineId: string,
  discountPercent: number,
  manualOverride: boolean,
  activeDiscountRate: number
): CartItem[] {
  const safeCustom = clampDiscountPercent(discountPercent);
  const safePreset = clampDiscountPercent(activeDiscountRate);

  return cart.map((line) => {
    if (line.lineId !== lineId) return line;
    if (!manualOverride) {
      return {
        ...line,
        manualDiscountOverride: false,
        discountPercent: line.isDiscountEligible ? safePreset : 0,
      };
    }
    return {
      ...line,
      manualDiscountOverride: true,
      discountPercent: safeCustom,
    };
  });
}

export function generateNextInvoiceNumber(
  sales: readonly SaleRecord[],
  now: Date = new Date()
): string {
  const year = now.getFullYear();
  const prefix = `INV-${year}-`;
  let maxSeq = 0;

  for (const sale of sales) {
    if (sale.invoiceNumber.startsWith(prefix)) {
      const tail = sale.invoiceNumber.slice(prefix.length);
      const parsed = Number.parseInt(tail, 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }

  const nextSeq = String(maxSeq + 1).padStart(4, "0");
  return `${prefix}${nextSeq}`;
}

export function passBillAtomic(
  medicines: readonly Medicine[],
  cart: readonly CartItem[],
  paymentMethod: PaymentMethod,
  discountLabel: string,
  invoiceNumber: string,
  now: Date = new Date()
): PassBillResult {
  if (cart.length === 0) {
    return { ok: false, error: "Add at least one medicine before passing a bill." };
  }

  const requestedByMedicine = new Map<string, number>();
  for (const line of cart) {
    if (!Number.isInteger(line.packQuantity) || line.packQuantity <= 0) {
      return {
        ok: false,
        error: `Invalid quantity for ${line.medicineName}.`,
      };
    }
    if (!Number.isFinite(line.lineUnitPrice) || line.lineUnitPrice < 0) {
      return {
        ok: false,
        error: `Invalid unit price for ${line.medicineName}.`,
      };
    }
    const expectedBase = line.packQuantity * line.unitsMultiplier;
    if (!Number.isInteger(expectedBase) || expectedBase <= 0) {
      return {
        ok: false,
        error: `Invalid unit multiplier for ${line.medicineName}.`,
      };
    }
    requestedByMedicine.set(
      line.medicineId,
      (requestedByMedicine.get(line.medicineId) ?? 0) + expectedBase
    );
  }

  const medicineById = new Map<string, Medicine>();
  for (const med of medicines) {
    medicineById.set(med.id, med);
  }

  for (const [medicineId, requestedUnits] of requestedByMedicine.entries()) {
    const med = medicineById.get(medicineId);
    if (!med || !med.isActive) {
      return {
        ok: false,
        error: "One or more medicines in the bill are no longer available.",
      };
    }
    if (requestedUnits > med.stockQuantity) {
      return {
        ok: false,
        error: `Insufficient stock for ${med.name}: requested ${requestedUnits} units, only ${med.stockQuantity} in stock.`,
      };
    }
  }

  const nowIso = now.toISOString();
  const nextMedicines = medicines.map((med) => {
    const deducted = requestedByMedicine.get(med.id);
    if (!deducted) return med;
    const nextStock = Math.max(0, Math.trunc(med.stockQuantity) - deducted);
    return {
      ...med,
      stockQuantity: nextStock,
      updatedAt: nowIso,
    };
  });

  const saleItems: SaleItemRecord[] = cart.map((line) => {
    const totals = calculateLineTotals(line);
    const baseUnitsDeducted = line.packQuantity * line.unitsMultiplier;
    return {
      medicineId: line.medicineId,
      medicineName: line.medicineName,
      soldUnitType: line.unitType,
      packQuantitySold: line.packQuantity,
      baseUnitsDeducted,
      unitPrice: roundCurrency(line.lineUnitPrice),
      discountPercent: clampDiscountPercent(line.discountPercent),
      grossTotal: totals.grossTotal,
      discountAmount: totals.discountAmount,
      netTotal: totals.netTotal,
    };
  });

  const billTotals = calculateCartTotals(cart);
  const randomTag = Math.random().toString(36).slice(2, 7);
  const sale: SaleRecord = {
    id: `sale-${now.getTime()}-${randomTag}`,
    invoiceNumber: invoiceNumber.trim() || generateNextInvoiceNumber([], now),
    items: saleItems,
    subtotal: billTotals.subtotal,
    discountAmount: billTotals.discountAmount,
    totalAmount: billTotals.totalAmount,
    paymentMethod,
    discountLabel: discountLabel.trim() || "Standard",
    createdAt: nowIso,
  };

  return {
    ok: true,
    medicines: nextMedicines,
    sale,
  };
}

export type ReturnBillResult =
  | {
      ok: true;
      medicines: Medicine[];
      sales: SaleRecord[];
      returnedSale: SaleRecord;
      totalUnitsRestored: number;
    }
  | {
      ok: false;
      error: string;
    };

export function applyRestockToMedicine(
  medicines: readonly Medicine[],
  medicineId: string,
  deltaBaseUnits: number,
  now: Date = new Date()
): RestockResult {
  const safeDelta = Math.trunc(deltaBaseUnits);
  if (!Number.isFinite(deltaBaseUnits) || safeDelta === 0) {
    return {
      ok: false,
      error: "Stock adjustment quantity must be a non-zero whole number.",
    };
  }

  const targetMed = medicines.find((m) => m.id === medicineId);
  if (!targetMed) {
    return { ok: false, error: "Medicine not found in live stock." };
  }

  if (safeDelta < 0 && targetMed.stockQuantity <= 0) {
    return {
      ok: false,
      error: `${targetMed.name} is already at 0 units in stock.`,
    };
  }

  let updatedMedicine: Medicine | undefined;
  const nowIso = now.toISOString();
  const nextMedicines = medicines.map((med) => {
    if (med.id !== medicineId) return med;
    updatedMedicine = {
      ...med,
      stockQuantity: Math.max(0, Math.trunc(med.stockQuantity) + safeDelta),
      updatedAt: nowIso,
    };
    return updatedMedicine;
  });

  if (!updatedMedicine) {
    return { ok: false, error: "Medicine not found in live stock." };
  }

  return { ok: true, medicines: nextMedicines, updatedMedicine };
}

/**
 * Atomically returns a passed bill (Bill Wapsi) and restores all sold base units back into live stock.
 */
export function returnBillAtomic(
  medicines: readonly Medicine[],
  sales: readonly SaleRecord[],
  saleIdOrInvoice: string,
  now: Date = new Date()
): ReturnBillResult {
  const cleanKey = saleIdOrInvoice.trim();
  const targetSale = sales.find(
    (s) =>
      s.id === cleanKey ||
      s.invoiceNumber.toLowerCase() === cleanKey.toLowerCase()
  );

  if (!targetSale) {
    return { ok: false, error: "Bill not found in sales ledger." };
  }

  if (targetSale.status === "RETURNED") {
    return {
      ok: false,
      error: `${targetSale.invoiceNumber} has already been returned to inventory.`,
    };
  }

  const restoreByMedId = new Map<string, number>();
  let totalUnitsRestored = 0;

  for (const item of targetSale.items) {
    const units = Math.max(0, Math.trunc(item.baseUnitsDeducted));
    if (units > 0) {
      restoreByMedId.set(
        item.medicineId,
        (restoreByMedId.get(item.medicineId) ?? 0) + units
      );
      totalUnitsRestored += units;
    }
  }

  const nowIso = now.toISOString();
  const nextMedicines = medicines.map((med) => {
    const addBack = restoreByMedId.get(med.id);
    if (!addBack) return med;
    return {
      ...med,
      stockQuantity: Math.max(0, Math.trunc(med.stockQuantity) + addBack),
      updatedAt: nowIso,
    };
  });

  const returnedSale: SaleRecord = {
    ...targetSale,
    status: "RETURNED",
    returnedAt: nowIso,
  };

  const nextSales = sales.map((s) =>
    s.id === targetSale.id ? returnedSale : s
  );

  return {
    ok: true,
    medicines: nextMedicines,
    sales: nextSales,
    returnedSale,
    totalUnitsRestored,
  };
}

export function upsertMedicineInList(
  medicines: readonly Medicine[],
  input: MedicineUpsertInput,
  existingId?: string,
  now: Date = new Date()
): Medicine[] {
  const nowIso = now.toISOString();
  const safeUnitsPerStrip = Number.isFinite(input.unitsPerStrip)
    ? Math.max(1, Math.trunc(input.unitsPerStrip))
    : 1;
  const safeStripsPerBox = Number.isFinite(input.stripsPerBox)
    ? Math.max(1, Math.trunc(input.stripsPerBox))
    : 1;
  const safeUnitPrice = Number.isFinite(input.unitPrice)
    ? roundCurrency(Math.max(0.01, input.unitPrice))
    : 0.01;
  const safeStockQty = Number.isFinite(input.stockQuantity)
    ? Math.max(0, Math.trunc(input.stockQuantity))
    : 0;
  const safeMinThreshold = Number.isFinite(input.minStockThreshold)
    ? Math.max(0, Math.trunc(input.minStockThreshold))
    : 0;

  const sanitized: Omit<Medicine, "id" | "isActive" | "updatedAt"> = {
    name: input.name.trim(),
    genericName: input.genericName.trim(),
    category: input.category,
    unitsPerStrip: safeUnitsPerStrip,
    stripsPerBox: safeStripsPerBox,
    unitPrice: safeUnitPrice,
    isDiscountEligible: Boolean(input.isDiscountEligible),
    stockQuantity: safeStockQty,
    minStockThreshold: safeMinThreshold,
  };

  if (existingId) {
    let found = false;
    const updated = medicines.map((med) => {
      if (med.id !== existingId) return med;
      found = true;
      return {
        ...med,
        ...sanitized,
        updatedAt: nowIso,
      };
    });
    if (found) return updated;
  }

  const slug = sanitized.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  const baseId = `med-${slug || "item"}-${now.getTime().toString(36)}`;
  let newId = baseId;
  let suffix = 1;
  while (medicines.some((med) => med.id === newId)) {
    newId = `${baseId}-${suffix}`;
    suffix += 1;
  }

  const created: Medicine = {
    id: newId,
    ...sanitized,
    isActive: true,
    updatedAt: nowIso,
  };

  return [created, ...medicines];
}

export function removeMedicineFromList(
  medicines: readonly Medicine[],
  medicineId: string
): Medicine[] {
  return medicines.filter((med) => med.id !== medicineId);
}

export function isSameLocalDay(
  isoString: string,
  referenceDate: Date = new Date()
): boolean {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return false;
  return (
    parsed.getFullYear() === referenceDate.getFullYear() &&
    parsed.getMonth() === referenceDate.getMonth() &&
    parsed.getDate() === referenceDate.getDate()
  );
}
