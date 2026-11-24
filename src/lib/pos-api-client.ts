import type { MedicineUpsertInput } from "@/lib/pos-engine";
import {
  sanitizePosSnapshot,
  type PosStoreSnapshot,
} from "@/lib/store-repository";
import type {
  CartItem,
  Medicine,
  PaymentMethod,
  SaleRecord,
} from "@/types/pos";

export type BackendSyncStatus = "connecting" | "live" | "offline";

interface ApiSnapshotPayload {
  ok?: boolean;
  error?: string;
  snapshot?: unknown;
  sale?: SaleRecord;
  medicine?: Medicine;
  updatedMedicine?: Medicine;
}

export type ApiActionOutcome<TExtra = Record<string, never>> =
  | ({ ok: true; snapshot: PosStoreSnapshot } & TExtra)
  | { ok: false; error: string; networkFailure?: boolean };

async function requestPosApi<TExtra = Record<string, never>>(
  url: string,
  options: RequestInit
): Promise<ApiActionOutcome<TExtra>> {
  try {
    const response = await fetch(url, {
      ...options,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    const payload = (await response.json().catch(() => null)) as
      | ApiSnapshotPayload
      | null;

    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error:
          payload?.error ||
          `Server returned status ${response.status}. Please retry.`,
      };
    }

    const sanitized = sanitizePosSnapshot(payload.snapshot);
    if (!sanitized) {
      return {
        ok: false,
        error: "Received malformed store snapshot from server.",
      };
    }

    return {
      ok: true,
      snapshot: sanitized,
      sale: payload.sale,
      medicine: payload.medicine,
      updatedMedicine: payload.updatedMedicine,
    } as ApiActionOutcome<TExtra>;
  } catch {
    return {
      ok: false,
      error: "Unable to reach MedPulse backend server. Check local connection.",
      networkFailure: true,
    };
  }
}

export async function fetchServerPosState(): Promise<ApiActionOutcome> {
  return requestPosApi("/api/pos/state", { method: "GET" });
}

export async function postServerPassBill(payload: {
  cart: readonly CartItem[];
  presetDiscountRate: number;
  paymentMethod: PaymentMethod;
  discountLabel: string;
}): Promise<ApiActionOutcome<{ sale: SaleRecord }>> {
  return requestPosApi<{ sale: SaleRecord }>("/api/pos/bills", {
    method: "POST",
    body: JSON.stringify({
      items: payload.cart.map((line) => ({
        medicineId: line.medicineId,
        unitType: line.unitType,
        packQuantity: line.packQuantity,
        discountPercent: line.discountPercent,
        manualDiscountOverride: line.manualDiscountOverride,
      })),
      presetDiscountRate: payload.presetDiscountRate,
      paymentMethod: payload.paymentMethod,
      discountLabel: payload.discountLabel,
    }),
  });
}

export async function saveServerMedicine(
  input: MedicineUpsertInput,
  existingId?: string
): Promise<ApiActionOutcome<{ medicine: Medicine }>> {
  const url = existingId
    ? `/api/pos/medicines/${encodeURIComponent(existingId)}`
    : "/api/pos/medicines";
  return requestPosApi<{ medicine: Medicine }>(url, {
    method: existingId ? "PUT" : "POST",
    body: JSON.stringify(input),
  });
}

export async function postServerRestock(
  medicineId: string,
  deltaBaseUnits: number
): Promise<ApiActionOutcome<{ updatedMedicine: Medicine }>> {
  return requestPosApi<{ updatedMedicine: Medicine }>(
    `/api/pos/medicines/${encodeURIComponent(medicineId)}/restock`,
    {
      method: "POST",
      body: JSON.stringify({ deltaBaseUnits }),
    }
  );
}

export async function deleteServerMedicine(
  medicineId: string
): Promise<ApiActionOutcome> {
  return requestPosApi(
    `/api/pos/medicines/${encodeURIComponent(medicineId)}`,
    { method: "DELETE" }
  );
}

export async function postServerReturnBill(
  saleId: string
): Promise<ApiActionOutcome<{ sale: SaleRecord }>> {
  return requestPosApi<{ sale: SaleRecord }>(
    `/api/pos/bills/${encodeURIComponent(saleId)}/return`,
    {
      method: "POST",
    }
  );
}

export async function postServerResetDemo(): Promise<ApiActionOutcome> {
  return requestPosApi("/api/pos/reset", { method: "POST" });
}
