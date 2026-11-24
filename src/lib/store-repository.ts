import { SEED_MEDICINES, createSeedMedicines, createSeedSales } from "@/data/seed-medicines";
import { roundCurrency } from "@/lib/pos-engine";
import type {
  Medicine,
  MedicineCategory,
  PaymentMethod,
  SaleItemRecord,
  SaleRecord,
  SoldUnitType,
} from "@/types/pos";

export const POS_STORAGE_KEY = "medpulse_pos_v1";
export const POS_SYNC_CHANNEL = "medpulse-pos-sync";
export const POS_SCHEMA_VERSION = 1;

export interface PosStoreSnapshot {
  version: number;
  medicines: Medicine[];
  sales: SaleRecord[];
  updatedAt: string;
}

export type PosSyncListener = (snapshot: PosStoreSnapshot) => void;

export interface PosRepository {
  load(): PosStoreSnapshot;
  getServerSnapshot(): PosStoreSnapshot;
  save(medicines: Medicine[], sales: SaleRecord[]): PosStoreSnapshot;
  applyExternalSnapshot(snapshot: PosStoreSnapshot): PosStoreSnapshot;
  resetToDemo(): PosStoreSnapshot;
  subscribe(listener: PosSyncListener): () => void;
}

/**
 * Future-ready remote sync contract for Phase 2-3 Supabase / Desktop / Mobile sync.
 * LocalPosRepository keeps local counter writes synchronous while adapters sync asynchronously.
 */
export interface RemotePosSyncAdapter {
  readonly providerName: string;
  pullLatest(): Promise<PosStoreSnapshot | null>;
  pushSnapshot(snapshot: PosStoreSnapshot): Promise<void>;
}

interface SyncBroadcastEnvelope {
  type: "SNAPSHOT_UPDATED";
  senderId: string;
  snapshot: PosStoreSnapshot;
}

const VALID_CATEGORIES = new Set<MedicineCategory>([
  "Tablet",
  "Syrup",
  "Injection",
  "Drops",
  "Cream",
  "Surgical",
]);

const VALID_UNIT_TYPES = new Set<SoldUnitType>(["LOOSE", "STRIP", "BOX"]);

function normalizePaymentMethod(raw: unknown): PaymentMethod | null {
  if (raw === "Cash") return "Cash";
  if (raw === "Debit Card" || raw === "Card") return "Debit Card";
  if (raw === "JazzCash" || raw === "JazzCash / EasyPaisa") return "JazzCash";
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

function sanitizeMedicine(raw: unknown): Medicine | null {
  if (!isRecord(raw)) return null;
  const id = asNonEmptyString(raw.id);
  const name = asNonEmptyString(raw.name);
  const genericName =
    typeof raw.genericName === "string" ? raw.genericName.trim() : "";
  const category = raw.category;
  const unitsPerStrip = asFiniteNumber(raw.unitsPerStrip);
  const stripsPerBox = asFiniteNumber(raw.stripsPerBox);
  const unitPrice = asFiniteNumber(raw.unitPrice);
  const stockQuantity = asFiniteNumber(raw.stockQuantity);
  const minStockThreshold = asFiniteNumber(raw.minStockThreshold);
  const updatedAt = asNonEmptyString(raw.updatedAt);

  if (
    !id ||
    !name ||
    typeof category !== "string" ||
    !VALID_CATEGORIES.has(category as MedicineCategory) ||
    unitsPerStrip === null ||
    stripsPerBox === null ||
    unitPrice === null ||
    stockQuantity === null ||
    minStockThreshold === null ||
    typeof raw.isDiscountEligible !== "boolean" ||
    typeof raw.isActive !== "boolean"
  ) {
    return null;
  }

  return {
    id,
    name,
    genericName: genericName || name,
    category: category as MedicineCategory,
    unitsPerStrip: Math.max(1, Math.trunc(unitsPerStrip)),
    stripsPerBox: Math.max(1, Math.trunc(stripsPerBox)),
    unitPrice: roundCurrency(Math.max(0.01, unitPrice)),
    isDiscountEligible: raw.isDiscountEligible,
    stockQuantity: Math.max(0, Math.trunc(stockQuantity)),
    minStockThreshold: Math.max(0, Math.trunc(minStockThreshold)),
    isActive: raw.isActive,
    updatedAt: updatedAt ?? new Date().toISOString(),
  };
}

function sanitizeSaleItem(raw: unknown): SaleItemRecord | null {
  if (!isRecord(raw)) return null;
  const medicineId = asNonEmptyString(raw.medicineId);
  const medicineName = asNonEmptyString(raw.medicineName);
  const soldUnitType = raw.soldUnitType;
  const packQuantitySold = asFiniteNumber(raw.packQuantitySold);
  const baseUnitsDeducted = asFiniteNumber(raw.baseUnitsDeducted);
  const unitPrice = asFiniteNumber(raw.unitPrice);
  const discountPercent = asFiniteNumber(raw.discountPercent);
  const grossTotal = asFiniteNumber(raw.grossTotal);
  const discountAmount = asFiniteNumber(raw.discountAmount);
  const netTotal = asFiniteNumber(raw.netTotal);

  if (
    !medicineId ||
    !medicineName ||
    typeof soldUnitType !== "string" ||
    !VALID_UNIT_TYPES.has(soldUnitType as SoldUnitType) ||
    packQuantitySold === null ||
    baseUnitsDeducted === null ||
    unitPrice === null ||
    discountPercent === null ||
    grossTotal === null ||
    discountAmount === null ||
    netTotal === null
  ) {
    return null;
  }

  return {
    medicineId,
    medicineName,
    soldUnitType: soldUnitType as SoldUnitType,
    packQuantitySold: Math.max(1, Math.trunc(packQuantitySold)),
    baseUnitsDeducted: Math.max(1, Math.trunc(baseUnitsDeducted)),
    unitPrice: roundCurrency(Math.max(0, unitPrice)),
    discountPercent: roundCurrency(Math.min(100, Math.max(0, discountPercent))),
    grossTotal: roundCurrency(Math.max(0, grossTotal)),
    discountAmount: roundCurrency(Math.max(0, discountAmount)),
    netTotal: roundCurrency(Math.max(0, netTotal)),
  };
}

function sanitizeSaleRecord(raw: unknown): SaleRecord | null {
  if (!isRecord(raw)) return null;
  const id = asNonEmptyString(raw.id);
  const invoiceNumber = asNonEmptyString(raw.invoiceNumber);
  const subtotal = asFiniteNumber(raw.subtotal);
  const discountAmount = asFiniteNumber(raw.discountAmount);
  const totalAmount = asFiniteNumber(raw.totalAmount);
  const paymentMethod = normalizePaymentMethod(raw.paymentMethod);
  const discountLabel =
    typeof raw.discountLabel === "string" ? raw.discountLabel.trim() : "Standard";
  const createdAt = asNonEmptyString(raw.createdAt);

  if (
    !id ||
    !invoiceNumber ||
    !Array.isArray(raw.items) ||
    subtotal === null ||
    discountAmount === null ||
    totalAmount === null ||
    paymentMethod === null ||
    !createdAt
  ) {
    return null;
  }

  const items: SaleItemRecord[] = [];
  for (const item of raw.items) {
    const cleanItem = sanitizeSaleItem(item);
    if (!cleanItem) return null;
    items.push(cleanItem);
  }
  if (items.length === 0) return null;

  const status = raw.status === "RETURNED" ? "RETURNED" : "COMPLETED";
  const returnedAt = asNonEmptyString(raw.returnedAt) ?? undefined;

  return {
    id,
    invoiceNumber,
    items,
    subtotal: roundCurrency(Math.max(0, subtotal)),
    discountAmount: roundCurrency(Math.max(0, discountAmount)),
    totalAmount: roundCurrency(Math.max(0, totalAmount)),
    paymentMethod,
    discountLabel: discountLabel || "Standard",
    createdAt,
    status,
    ...(returnedAt ? { returnedAt } : {}),
  };
}

export function sanitizePosSnapshot(raw: unknown): PosStoreSnapshot | null {
  if (!isRecord(raw)) return null;
  if (raw.version !== POS_SCHEMA_VERSION) return null;
  if (!Array.isArray(raw.medicines) || !Array.isArray(raw.sales)) return null;

  const medicines: Medicine[] = [];
  const seenMedIds = new Set<string>();
  for (const rawMed of raw.medicines) {
    const cleanMed = sanitizeMedicine(rawMed);
    if (cleanMed && !seenMedIds.has(cleanMed.id)) {
      seenMedIds.add(cleanMed.id);
      medicines.push(cleanMed);
    }
  }

  // Reject empty or completely corrupted catalogs on schema validation
  if (raw.medicines.length > 0 && medicines.length === 0) {
    return null;
  }

  const sales: SaleRecord[] = [];
  const seenSaleIds = new Set<string>();
  for (const rawSale of raw.sales) {
    const cleanSale = sanitizeSaleRecord(rawSale);
    if (cleanSale && !seenSaleIds.has(cleanSale.id)) {
      seenSaleIds.add(cleanSale.id);
      sales.push(cleanSale);
    }
  }

  const updatedAt =
    asNonEmptyString(raw.updatedAt) ?? new Date().toISOString();

  return {
    version: POS_SCHEMA_VERSION,
    medicines,
    sales,
    updatedAt,
  };
}

const SERVER_SNAPSHOT: PosStoreSnapshot = {
  version: POS_SCHEMA_VERSION,
  medicines: SEED_MEDICINES,
  sales: [],
  updatedAt: "2026-11-22T07:00:00.000Z",
};

export function createSeedSnapshot(
  referenceDate: Date = new Date()
): PosStoreSnapshot {
  return {
    version: POS_SCHEMA_VERSION,
    medicines: createSeedMedicines(),
    sales: createSeedSales(referenceDate),
    updatedAt: referenceDate.toISOString(),
  };
}

export class LocalPosRepository implements PosRepository {
  private readonly senderId: string;
  private cachedSnapshot: PosStoreSnapshot | null = null;
  private readonly listeners = new Set<PosSyncListener>();

  constructor() {
    this.senderId = `tab-${Math.random().toString(36).slice(2, 10)}`;
  }

  getServerSnapshot(): PosStoreSnapshot {
    return SERVER_SNAPSHOT;
  }

  load(): PosStoreSnapshot {
    if (typeof window === "undefined") {
      return SERVER_SNAPSHOT;
    }

    if (this.cachedSnapshot !== null) {
      return this.cachedSnapshot;
    }

    try {
      const rawText = window.localStorage.getItem(POS_STORAGE_KEY);
      if (rawText) {
        const parsed: unknown = JSON.parse(rawText);
        const sanitized = sanitizePosSnapshot(parsed);
        if (sanitized) {
          this.cachedSnapshot = sanitized;
          return sanitized;
        }
      }
    } catch {
      // Corrupted JSON or storage unavailable; regenerate clean seed below.
    }

    const seeded = createSeedSnapshot();
    this.cachedSnapshot = seeded;
    this.writeStorage(seeded);
    return seeded;
  }

  save(medicines: Medicine[], sales: SaleRecord[]): PosStoreSnapshot {
    const snapshot: PosStoreSnapshot = {
      version: POS_SCHEMA_VERSION,
      medicines,
      sales,
      updatedAt: new Date().toISOString(),
    };
    this.cachedSnapshot = snapshot;
    this.writeStorage(snapshot);
    this.notifyListeners(snapshot);
    this.broadcast(snapshot);
    return snapshot;
  }

  applyExternalSnapshot(snapshot: PosStoreSnapshot): PosStoreSnapshot {
    const sanitized = sanitizePosSnapshot(snapshot) ?? snapshot;
    const prev = this.cachedSnapshot;
    if (
      prev &&
      prev.updatedAt === sanitized.updatedAt &&
      prev.medicines.length === sanitized.medicines.length &&
      prev.sales.length === sanitized.sales.length
    ) {
      return prev;
    }
    this.cachedSnapshot = sanitized;
    this.writeStorage(sanitized);
    this.notifyListeners(sanitized);
    this.broadcast(sanitized);
    return sanitized;
  }

  resetToDemo(): PosStoreSnapshot {
    const seeded = createSeedSnapshot();
    this.cachedSnapshot = seeded;
    this.writeStorage(seeded);
    this.notifyListeners(seeded);
    this.broadcast(seeded);
    return seeded;
  }

  subscribe(listener: PosSyncListener): () => void {
    if (typeof window === "undefined") {
      return () => {};
    }

    this.listeners.add(listener);
    let channel: BroadcastChannel | null = null;

    const applyRemoteSnapshot = (snapshot: PosStoreSnapshot) => {
      this.cachedSnapshot = snapshot;
      listener(snapshot);
    };

    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(POS_SYNC_CHANNEL);
        channel.onmessage = (event: MessageEvent<unknown>) => {
          if (!isRecord(event.data)) return;
          if (event.data.type !== "SNAPSHOT_UPDATED") return;
          if (event.data.senderId === this.senderId) return;
          const sanitized = sanitizePosSnapshot(event.data.snapshot);
          if (sanitized) {
            applyRemoteSnapshot(sanitized);
          }
        };
      } catch {
        channel = null;
      }
    }

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key !== POS_STORAGE_KEY) return;
      if (!event.newValue) {
        this.cachedSnapshot = null;
        const seeded = this.load();
        listener(seeded);
        return;
      }
      try {
        const parsed: unknown = JSON.parse(event.newValue);
        const sanitized = sanitizePosSnapshot(parsed);
        if (sanitized) {
          applyRemoteSnapshot(sanitized);
        }
      } catch {
        // Ignore malformed external storage payloads
      }
    };

    window.addEventListener("storage", handleStorageEvent);

    return () => {
      this.listeners.delete(listener);
      window.removeEventListener("storage", handleStorageEvent);
      if (channel) {
        try {
          channel.close();
        } catch {
          // Ignore close errors
        }
      }
    };
  }

  private notifyListeners(snapshot: PosStoreSnapshot): void {
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private writeStorage(snapshot: PosStoreSnapshot): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Storage quota exceeded or private browsing restricted; continue in-memory
    }
  }

  private broadcast(snapshot: PosStoreSnapshot): void {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
      return;
    }
    try {
      const channel = new BroadcastChannel(POS_SYNC_CHANNEL);
      const payload: SyncBroadcastEnvelope = {
        type: "SNAPSHOT_UPDATED",
        senderId: this.senderId,
        snapshot,
      };
      channel.postMessage(payload);
      channel.close();
    } catch {
      // Ignore BroadcastChannel restriction errors
    }
  }
}

export const posRepository: PosRepository = new LocalPosRepository();
