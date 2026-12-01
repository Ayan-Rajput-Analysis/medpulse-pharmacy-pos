import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  applyRestockToMedicine,
  clampDiscountPercent,
  generateNextInvoiceNumber,
  getAvailableUnits,
  getUnitMultiplier,
  passBillAtomic,
  removeMedicineFromList,
  returnBillAtomic,
  roundCurrency,
  upsertMedicineInList,
} from "@/lib/pos-engine";
import type {
  BillCheckoutRequest,
  MedicineUpsertRequest,
} from "@/lib/pos-validation";
import {
  createSeedSnapshot,
  sanitizePosSnapshot,
  type PosStoreSnapshot,
} from "@/lib/store-repository";
import type { CartItem, Medicine, SaleRecord } from "@/types/pos";

export type DbSubscriber = (snapshot: PosStoreSnapshot) => void;

interface MedPulseGlobalState {
  mutex: Promise<void>;
  memoryCache: PosStoreSnapshot | null;
  subscribers: Set<DbSubscriber>;
}

declare global {
  var __medpulseDbGlobal: MedPulseGlobalState | undefined;
}

function getGlobalState(): MedPulseGlobalState {
  if (!globalThis.__medpulseDbGlobal) {
    globalThis.__medpulseDbGlobal = {
      mutex: Promise.resolve(),
      memoryCache: null,
      subscribers: new Set<DbSubscriber>(),
    };
  }
  return globalThis.__medpulseDbGlobal;
}

export function getDatabaseFilePath(): string {
  const override = process.env.MEDPULSE_DB_PATH?.trim();
  if (override) return path.resolve(override);
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "medpulse-data", "medpulse-db.json");
  }
  return path.join(process.cwd(), "data", "medpulse-db.json");
}

async function withWriteLock<T>(task: () => Promise<T>): Promise<T> {
  const state = getGlobalState();
  const previous = state.mutex;
  let release!: () => void;
  const nextLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  state.mutex = previous.then(() => nextLock).catch(() => nextLock);

  await previous;
  try {
    return await task();
  } finally {
    release();
  }
}

async function readOrSeedFromDisk(): Promise<PosStoreSnapshot> {
  const state = getGlobalState();
  const dbPath = getDatabaseFilePath();

  try {
    const rawText = await fs.readFile(/*turbopackIgnore: true*/ dbPath, "utf8");
    const parsed: unknown = JSON.parse(rawText);
    const sanitized = sanitizePosSnapshot(parsed);
    if (sanitized) {
      state.memoryCache = sanitized;
      return sanitized;
    }
  } catch {
    // Missing or unreadable DB file — recover or initialize cleanly below
  }

  if (state.memoryCache) {
    return state.memoryCache;
  }

  const seeded = createSeedSnapshot();
  state.memoryCache = seeded;
  await persistToDisk(seeded);
  return seeded;
}

async function persistToDisk(snapshot: PosStoreSnapshot): Promise<void> {
  const state = getGlobalState();
  state.memoryCache = snapshot;
  const dbPath = getDatabaseFilePath();
  const dir = path.dirname(dbPath);
  const payload = JSON.stringify(snapshot, null, 2);

  try {
    await fs.mkdir(/*turbopackIgnore: true*/ dir, { recursive: true });
    const tmpPath = path.join(
      dir,
      `.${path.basename(dbPath)}.${process.pid}.${Date.now()}.tmp`
    );
    await fs.writeFile(/*turbopackIgnore: true*/ tmpPath, payload, "utf8");
    try {
      await fs.rename(
        /*turbopackIgnore: true*/ tmpPath,
        /*turbopackIgnore: true*/ dbPath
      );
    } catch {
      await fs.writeFile(/*turbopackIgnore: true*/ dbPath, payload, "utf8");
      await fs.unlink(/*turbopackIgnore: true*/ tmpPath).catch(() => {});
    }
  } catch {
    // Graceful degradation on read-only environments: keep authoritative in-memory state
  }
}

function broadcastSnapshot(snapshot: PosStoreSnapshot): void {
  const { subscribers } = getGlobalState();
  for (const subscriber of subscribers) {
    try {
      subscriber(snapshot);
    } catch {
      // Subscriber cleanup happens on stream abort/close
    }
  }
}

export function subscribePosDb(subscriber: DbSubscriber): () => void {
  const { subscribers } = getGlobalState();
  subscribers.add(subscriber);
  return () => {
    subscribers.delete(subscriber);
  };
}

export async function getPosDbSnapshot(): Promise<PosStoreSnapshot> {
  return withWriteLock(async () => readOrSeedFromDisk());
}

export type ServerPassBillOutcome =
  | { ok: true; snapshot: PosStoreSnapshot; sale: SaleRecord }
  | { ok: false; status: 400 | 409; error: string };

export async function executeServerPassBill(
  request: BillCheckoutRequest
): Promise<ServerPassBillOutcome> {
  return withWriteLock(async () => {
    const current = await readOrSeedFromDisk();
    const medById = new Map<string, Medicine>();
    for (const med of current.medicines) {
      medById.set(med.id, med);
    }

    const safePresetRate = clampDiscountPercent(request.presetDiscountRate);
    const serverCart: CartItem[] = [];

    for (let idx = 0; idx < request.items.length; idx += 1) {
      const lineInput = request.items[idx];
      const med = medById.get(lineInput.medicineId);
      if (!med || !med.isActive) {
        return {
          ok: false,
          status: 409,
          error:
            "One or more selected medicines are no longer available in inventory.",
        };
      }

      const availableUnits = getAvailableUnits(med);
      if (!availableUnits.includes(lineInput.unitType)) {
        return {
          ok: false,
          status: 400,
          error: `Selected pack unit (${lineInput.unitType}) is not configured for ${med.name}.`,
        };
      }

      const unitsMultiplier = getUnitMultiplier(med, lineInput.unitType);
      const lineUnitPrice = roundCurrency(med.unitPrice * unitsMultiplier);
      const authoritativeDiscount = lineInput.manualDiscountOverride
        ? clampDiscountPercent(lineInput.discountPercent)
        : med.isDiscountEligible
          ? safePresetRate
          : 0;

      serverCart.push({
        lineId: `srv-${med.id}-${lineInput.unitType.toLowerCase()}-${idx}`,
        medicineId: med.id,
        medicineName: med.name,
        genericName: med.genericName,
        category: med.category,
        unitType: lineInput.unitType,
        packQuantity: lineInput.packQuantity,
        unitsMultiplier,
        baseUnitsCount: lineInput.packQuantity * unitsMultiplier,
        unitPrice: med.unitPrice,
        lineUnitPrice,
        unitsPerStrip: med.unitsPerStrip,
        isDiscountEligible: med.isDiscountEligible,
        discountPercent: authoritativeDiscount,
        manualDiscountOverride: lineInput.manualDiscountOverride,
      });
    }

    const now = new Date();
    const freshInvoiceNumber = generateNextInvoiceNumber(current.sales, now);
    const result = passBillAtomic(
      current.medicines,
      serverCart,
      request.paymentMethod,
      request.discountLabel,
      freshInvoiceNumber,
      now
    );

    if (!result.ok) {
      return {
        ok: false,
        status: 409,
        error: result.error,
      };
    }

    const nextSnapshot: PosStoreSnapshot = {
      version: current.version,
      medicines: result.medicines,
      sales: [result.sale, ...current.sales],
      updatedAt: now.toISOString(),
    };

    await persistToDisk(nextSnapshot);
    broadcastSnapshot(nextSnapshot);
    return { ok: true, snapshot: nextSnapshot, sale: result.sale };
  });
}

export async function executeServerUpsertMedicine(
  input: MedicineUpsertRequest,
  existingId?: string
): Promise<
  | { ok: true; snapshot: PosStoreSnapshot; medicine: Medicine }
  | { ok: false; status: 404; error: string }
> {
  return withWriteLock(async () => {
    const current = await readOrSeedFromDisk();
    if (existingId && !current.medicines.some((m) => m.id === existingId)) {
      return { ok: false, status: 404, error: "Medicine not found in live stock." };
    }

    const now = new Date();
    const nextMedicines = upsertMedicineInList(
      current.medicines,
      input,
      existingId,
      now
    );

    const savedMedicine = existingId
      ? nextMedicines.find((m) => m.id === existingId)!
      : nextMedicines[0];

    const nextSnapshot: PosStoreSnapshot = {
      version: current.version,
      medicines: nextMedicines,
      sales: current.sales,
      updatedAt: now.toISOString(),
    };

    await persistToDisk(nextSnapshot);
    broadcastSnapshot(nextSnapshot);
    return { ok: true, snapshot: nextSnapshot, medicine: savedMedicine };
  });
}

export async function executeServerRestockMedicine(
  medicineId: string,
  deltaBaseUnits: number
): Promise<
  | { ok: true; snapshot: PosStoreSnapshot; updatedMedicine: Medicine }
  | { ok: false; status: 400 | 404; error: string }
> {
  return withWriteLock(async () => {
    const current = await readOrSeedFromDisk();
    const now = new Date();
    const result = applyRestockToMedicine(
      current.medicines,
      medicineId,
      deltaBaseUnits,
      now
    );

    if (!result.ok) {
      const status = result.error.includes("not found") ? 404 : 400;
      return { ok: false, status, error: result.error };
    }

    const nextSnapshot: PosStoreSnapshot = {
      version: current.version,
      medicines: result.medicines,
      sales: current.sales,
      updatedAt: now.toISOString(),
    };

    await persistToDisk(nextSnapshot);
    broadcastSnapshot(nextSnapshot);
    return {
      ok: true,
      snapshot: nextSnapshot,
      updatedMedicine: result.updatedMedicine,
    };
  });
}

export async function executeServerRemoveMedicine(
  medicineId: string
): Promise<
  | { ok: true; snapshot: PosStoreSnapshot }
  | { ok: false; status: 404; error: string }
> {
  return withWriteLock(async () => {
    const current = await readOrSeedFromDisk();
    if (!current.medicines.some((m) => m.id === medicineId)) {
      return { ok: false, status: 404, error: "Medicine not found in live stock." };
    }

    const now = new Date();
    const nextSnapshot: PosStoreSnapshot = {
      version: current.version,
      medicines: removeMedicineFromList(current.medicines, medicineId),
      sales: current.sales,
      updatedAt: now.toISOString(),
    };

    await persistToDisk(nextSnapshot);
    broadcastSnapshot(nextSnapshot);
    return { ok: true, snapshot: nextSnapshot };
  });
}

export async function executeServerReturnBill(
  saleId: string
): Promise<
  | {
      ok: true;
      snapshot: PosStoreSnapshot;
      returnedSale: SaleRecord;
      totalUnitsRestored: number;
    }
  | { ok: false; status: 404 | 409; error: string }
> {
  return withWriteLock(async () => {
    const current = await readOrSeedFromDisk();
    const now = new Date();
    const result = returnBillAtomic(
      current.medicines,
      current.sales,
      saleId,
      now
    );

    if (!result.ok) {
      const status = result.error.includes("not found") ? 404 : 409;
      return { ok: false, status, error: result.error };
    }

    const nextSnapshot: PosStoreSnapshot = {
      version: current.version,
      medicines: result.medicines,
      sales: result.sales,
      updatedAt: now.toISOString(),
    };

    await persistToDisk(nextSnapshot);
    broadcastSnapshot(nextSnapshot);
    return {
      ok: true,
      snapshot: nextSnapshot,
      returnedSale: result.returnedSale,
      totalUnitsRestored: result.totalUnitsRestored,
    };
  });
}

export async function executeServerResetDemo(): Promise<PosStoreSnapshot> {
  return withWriteLock(async () => {
    const seeded = createSeedSnapshot();
    await persistToDisk(seeded);
    broadcastSnapshot(seeded);
    return seeded;
  });
}
