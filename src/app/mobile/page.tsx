"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AdminPinLockGate, useAdminPinLock } from "@/components/admin/AdminSecurityAndConnectModals";
import { OwnerMobileAdminApp } from "@/components/admin/OwnerMobileAdminApp";
import { ThermalReceiptDialog } from "@/components/pos/ThermalReceiptDialog";
import {
  fetchServerPosState,
  postServerRestock,
  postServerReturnBill,
  saveServerMedicine,
  type BackendSyncStatus,
} from "@/lib/pos-api-client";
import {
  countLowAndOutStock,
  isSameLocalDay,
  roundCurrency,
  type MedicineUpsertInput,
} from "@/lib/pos-engine";
import { posRepository, sanitizePosSnapshot } from "@/lib/store-repository";
import type { SaleRecord } from "@/types/pos";

const subscribePosStore = (onStoreChange: () => void) =>
  posRepository.subscribe(() => onStoreChange());
const getPosClientSnapshot = () => posRepository.load();
const getPosServerSnapshot = () => posRepository.getServerSnapshot();

const emptySubscribe = () => () => {};
const getIsClient = () => true;
const getIsServer = () => false;

export default function MobileAdminPage() {
  const snapshot = useSyncExternalStore(
    subscribePosStore,
    getPosClientSnapshot,
    getPosServerSnapshot
  );
  const hasMounted = useSyncExternalStore(
    emptySubscribe,
    getIsClient,
    getIsServer
  );

  const [syncStatus, setSyncStatus] = useState<BackendSyncStatus>("connecting");
  const [receiptSale, setReceiptSale] = useState<SaleRecord | null>(null);
  const { lockAdmin } = useAdminPinLock();

  useEffect(() => {
    let active = true;
    let eventSource: EventSource | null = null;
    let reconnectTimer: number | null = null;

    const hydrateInitialState = async () => {
      const outcome = await fetchServerPosState();
      if (!active) return;
      if (outcome.ok) {
        posRepository.applyExternalSnapshot(outcome.snapshot);
        setSyncStatus("live");
      } else {
        setSyncStatus("offline");
      }
    };

    const connectEventStream = () => {
      if (!active || typeof EventSource === "undefined") return;
      eventSource?.close();
      const source = new EventSource("/api/pos/events");
      eventSource = source;

      source.addEventListener("open", () => {
        if (active) setSyncStatus("live");
      });

      source.addEventListener("snapshot", (event) => {
        if (!active || !(event instanceof MessageEvent)) return;
        try {
          const parsed: unknown = JSON.parse(String(event.data));
          const clean = sanitizePosSnapshot(parsed);
          if (clean) {
            posRepository.applyExternalSnapshot(clean);
            setSyncStatus("live");
          }
        } catch {
          // Ignore malformed SSE frame
        }
      });

      source.onerror = () => {
        if (!active) return;
        setSyncStatus("offline");
        source.close();
        if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
        reconnectTimer = window.setTimeout(connectEventStream, 4000);
      };
    };

    void hydrateInitialState();
    connectEventStream();

    return () => {
      active = false;
      eventSource?.close();
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
    };
  }, []);

  const { medicines, sales } = snapshot;

  const todaySalesRs = useMemo(() => {
    if (!hasMounted) return 0;
    let sum = 0;
    for (const sale of sales) {
      if (sale.status !== "RETURNED" && isSameLocalDay(sale.createdAt)) {
        sum += sale.totalAmount;
      }
    }
    return roundCurrency(sum);
  }, [hasMounted, sales]);

  const lowStockCount = useMemo(
    () => countLowAndOutStock(medicines),
    [medicines]
  );

  const handleRestock = async (
    medicineId: string,
    deltaBaseUnits: number
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    const outcome = await postServerRestock(medicineId, deltaBaseUnits);
    if (!outcome.ok) {
      if (outcome.networkFailure) setSyncStatus("offline");
      return { ok: false, error: outcome.error };
    }
    posRepository.applyExternalSnapshot(outcome.snapshot);
    setSyncStatus("live");
    return { ok: true };
  };

  const handleSaveMedicine = async (
    input: MedicineUpsertInput,
    existingId?: string
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    const outcome = await saveServerMedicine(input, existingId);
    if (!outcome.ok) {
      if (outcome.networkFailure) setSyncStatus("offline");
      return { ok: false, error: outcome.error };
    }
    posRepository.applyExternalSnapshot(outcome.snapshot);
    setSyncStatus("live");
    return { ok: true };
  };

  const handleReturnBill = async (
    saleId: string
  ): Promise<{ ok: true; invoiceNumber: string } | { ok: false; error: string }> => {
    const outcome = await postServerReturnBill(saleId);
    if (!outcome.ok) {
      if (outcome.networkFailure) setSyncStatus("offline");
      return { ok: false, error: outcome.error };
    }
    posRepository.applyExternalSnapshot(outcome.snapshot);
    setSyncStatus("live");
    return {
      ok: true,
      invoiceNumber: outcome.sale?.invoiceNumber ?? saleId,
    };
  };

  return (
    <AdminPinLockGate surfaceLabel="Owner Mobile App">
      <OwnerMobileAdminApp
        fullScreen
        medicines={medicines}
        sales={sales}
        todaySalesRs={todaySalesRs}
        lowStockCount={lowStockCount}
        syncStatus={syncStatus}
        onLockAdmin={lockAdmin}
        onRestock={handleRestock}
        onSaveMedicine={handleSaveMedicine}
        onReturnBill={handleReturnBill}
        onPrintReceipt={(sale) => setReceiptSale(sale)}
      />

      <ThermalReceiptDialog
        sale={receiptSale}
        onClose={() => setReceiptSale(null)}
      />
    </AdminPinLockGate>
  );
}
