"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { DesktopCounterWorkspace } from "@/components/desktop/DesktopCounterWorkspace";
import { ThermalReceiptDialog } from "@/components/pos/ThermalReceiptDialog";
import {
  fetchServerPosState,
  postServerPassBill,
  postServerResetDemo,
  postServerRestock,
  postServerReturnBill,
  type BackendSyncStatus,
} from "@/lib/pos-api-client";
import {
  countLowAndOutStock,
  generateNextInvoiceNumber,
  isSameLocalDay,
  roundCurrency,
  type PassBillResult,
} from "@/lib/pos-engine";
import { posRepository, sanitizePosSnapshot } from "@/lib/store-repository";
import type { CartItem, PaymentMethod, SaleRecord } from "@/types/pos";

const subscribePosStore = (onStoreChange: () => void) =>
  posRepository.subscribe(() => onStoreChange());
const getPosClientSnapshot = () => posRepository.load();
const getPosServerSnapshot = () => posRepository.getServerSnapshot();

const emptySubscribe = () => () => {};
const getIsClient = () => true;
const getIsServer = () => false;

export default function DesktopCounterPage() {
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
  const [isResetting, setIsResetting] = useState(false);
  const [demoResetToast, setDemoResetToast] = useState(false);
  const [globalErrorToast, setGlobalErrorToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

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
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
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

  const nextInvoiceNumber = useMemo(
    () =>
      hasMounted ? generateNextInvoiceNumber(sales) : "INV-2026-0003",
    [hasMounted, sales]
  );

  const handlePassBill = async (payload: {
    cart: CartItem[];
    presetDiscountRate: number;
    paymentMethod: PaymentMethod;
    discountLabel: string;
  }): Promise<PassBillResult> => {
    setGlobalErrorToast(null);
    const outcome = await postServerPassBill(payload);

    if (!outcome.ok) {
      if (outcome.networkFailure) {
        setSyncStatus("offline");
      }
      return { ok: false, error: outcome.error };
    }

    posRepository.applyExternalSnapshot(outcome.snapshot);
    setSyncStatus("live");
    setReceiptSale(outcome.sale);

    return {
      ok: true,
      medicines: outcome.snapshot.medicines,
      sale: outcome.sale,
    };
  };

  const handleRestock = async (
    medicineId: string,
    deltaBaseUnits: number
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    setGlobalErrorToast(null);
    const outcome = await postServerRestock(medicineId, deltaBaseUnits);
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
    setGlobalErrorToast(null);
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

  const handleResetDemo = async () => {
    if (isResetting) return;
    setIsResetting(true);
    setGlobalErrorToast(null);

    const outcome = await postServerResetDemo();
    setIsResetting(false);

    if (!outcome.ok) {
      setSyncStatus("offline");
      setGlobalErrorToast(outcome.error);
      return;
    }

    posRepository.applyExternalSnapshot(outcome.snapshot);
    setSyncStatus("live");
    setReceiptSale(null);
    setDemoResetToast(true);

    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setDemoResetToast(false);
    }, 4000);
  };

  return (
    <>
      <DesktopCounterWorkspace
        medicines={medicines}
        sales={sales}
        todaySalesRs={todaySalesRs}
        lowStockCount={lowStockCount}
        nextInvoiceNumber={nextInvoiceNumber}
        syncStatus={syncStatus}
        isResetting={isResetting}
        onResetDemo={handleResetDemo}
        onPassBill={handlePassBill}
        onRestock={handleRestock}
        onReturnBill={handleReturnBill}
        onPrintReceipt={(sale) => setReceiptSale(sale)}
      />

      {globalErrorToast ? (
        <div
          role="alert"
          className="glass-panel fixed bottom-5 right-5 z-40 flex items-center gap-3 rounded-[18px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-4 py-3 text-[14px] font-semibold text-[var(--status-rose-text)]"
        >
          <AlertTriangle
            strokeWidth={1.9}
            className="h-5 w-5 shrink-0 text-[var(--status-rose)]"
            aria-hidden="true"
          />
          <span>{globalErrorToast}</span>
          <button
            type="button"
            onClick={() => setGlobalErrorToast(null)}
            aria-label="Dismiss error notification"
            className="tactile-press flex h-9 w-9 items-center justify-center rounded-[10px] hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {demoResetToast ? (
        <div
          role="status"
          aria-live="polite"
          className="obsidian-bento-card fixed bottom-5 right-5 z-40 flex items-center gap-3 rounded-full px-5 py-3 text-[14px] font-semibold text-white shadow-xl"
        >
          <CheckCircle2
            strokeWidth={2}
            className="h-5 w-5 shrink-0 text-[#E4F774]"
            aria-hidden="true"
          />
          <span>Demo catalog &amp; today&apos;s bills restored.</span>
          <button
            type="button"
            onClick={() => setDemoResetToast(false)}
            aria-label="Dismiss reset confirmation"
            className="tactile-press flex h-8 w-8 items-center justify-center rounded-full text-white/75 hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <ThermalReceiptDialog
        sale={receiptSale}
        onClose={() => setReceiptSale(null)}
      />
    </>
  );
}
