"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { BillsHistoryWorkspace } from "@/components/bills/BillsHistoryWorkspace";
import {
  LiveStockWorkspace,
  type InventoryFilter,
} from "@/components/inventory/LiveStockWorkspace";
import { AppHeader, ObsidianSidebarRail } from "@/components/layout/AppHeader";
import { PosTerminal } from "@/components/pos/PosTerminal";
import { ThermalReceiptDialog } from "@/components/pos/ThermalReceiptDialog";
import {
  deleteServerMedicine,
  fetchServerPosState,
  postServerPassBill,
  postServerResetDemo,
  postServerRestock,
  saveServerMedicine,
  type BackendSyncStatus,
} from "@/lib/pos-api-client";
import {
  countLowAndOutStock,
  generateNextInvoiceNumber,
  isSameLocalDay,
  roundCurrency,
  type MedicineUpsertInput,
  type PassBillResult,
} from "@/lib/pos-engine";
import { posRepository, sanitizePosSnapshot } from "@/lib/store-repository";
import type {
  ActiveTab,
  CartItem,
  PaymentMethod,
  SaleRecord,
} from "@/types/pos";

const subscribePosStore = (onStoreChange: () => void) =>
  posRepository.subscribe(() => onStoreChange());
const getPosClientSnapshot = () => posRepository.load();
const getPosServerSnapshot = () => posRepository.getServerSnapshot();

const emptySubscribe = () => () => {};
const getIsClient = () => true;
const getIsServer = () => false;

export type InventoryMutationResult =
  | { ok: true }
  | { ok: false; error: string };

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("pos");
  const [inventoryFilterOverride, setInventoryFilterOverride] =
    useState<InventoryFilter>("all");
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
  const [posResetKey, setPosResetKey] = useState(0);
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
      if (isSameLocalDay(sale.createdAt)) {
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
  ): Promise<InventoryMutationResult> => {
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

  const handleSaveMedicine = async (
    input: MedicineUpsertInput,
    existingId?: string
  ): Promise<InventoryMutationResult> => {
    setGlobalErrorToast(null);
    const outcome = await saveServerMedicine(input, existingId);
    if (!outcome.ok) {
      if (outcome.networkFailure) setSyncStatus("offline");
      return { ok: false, error: outcome.error };
    }
    posRepository.applyExternalSnapshot(outcome.snapshot);
    setSyncStatus("live");
    return { ok: true };
  };

  const handleRemoveMedicine = async (
    medicineId: string
  ): Promise<InventoryMutationResult> => {
    setGlobalErrorToast(null);
    const outcome = await deleteServerMedicine(medicineId);
    if (!outcome.ok) {
      if (outcome.networkFailure) setSyncStatus("offline");
      return { ok: false, error: outcome.error };
    }
    posRepository.applyExternalSnapshot(outcome.snapshot);
    setSyncStatus("live");
    return { ok: true };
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
    setPosResetKey((prev) => prev + 1);
    setDemoResetToast(true);

    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setDemoResetToast(false);
    }, 4000);
  };

  const handleLowStockJump = () => {
    setInventoryFilterOverride(lowStockCount > 0 ? "low" : "all");
    setActiveTab("inventory");
  };

  return (
    <>
      {/* Outer Sage-Eucalyptus Frame + Rounded Alabaster Board Shell (Image 1 Reference) */}
      <div className="no-print mx-auto flex min-h-screen w-full max-w-[1520px] flex-1 flex-col p-2 sm:p-4 lg:p-5">
        <div className="medpulse-board-shell flex flex-1 flex-col gap-4 rounded-[26px] p-3 sm:rounded-[32px] sm:p-5 lg:flex-row lg:gap-6 lg:p-6">
          {/* Left Vertical Obsidian Sidebar Dock */}
          <ObsidianSidebarRail
            activeTab={activeTab}
            onTabChange={setActiveTab}
            syncStatus={syncStatus}
            isResetting={isResetting}
            onResetDemo={handleResetDemo}
          />

          {/* Main Workspace Canvas inside the Framed Board */}
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            <AppHeader
              activeTab={activeTab}
              onTabChange={setActiveTab}
              todaySalesRs={todaySalesRs}
              lowStockCount={lowStockCount}
              syncStatus={syncStatus}
              isResetting={isResetting}
              onLowStockClick={handleLowStockJump}
              onQuickAddMedicineClick={() => {
                setInventoryFilterOverride("all");
                setActiveTab("inventory");
              }}
              onResetDemo={handleResetDemo}
            />

            <main className="flex-1">
              <div
                hidden={activeTab !== "pos"}
                aria-hidden={activeTab !== "pos"}
              >
                <PosTerminal
                  key={posResetKey}
                  isActive={activeTab === "pos"}
                  medicines={medicines}
                  todaySalesRs={todaySalesRs}
                  lowStockCount={lowStockCount}
                  nextInvoiceNumber={nextInvoiceNumber}
                  onLowStockClick={handleLowStockJump}
                  onPassBill={handlePassBill}
                />
              </div>

              {activeTab === "inventory" ? (
                <LiveStockWorkspace
                  key={`inventory-${posResetKey}-${inventoryFilterOverride}`}
                  initialFilter={inventoryFilterOverride}
                  medicines={medicines}
                  onRestock={handleRestock}
                  onSaveMedicine={handleSaveMedicine}
                  onRemoveMedicine={handleRemoveMedicine}
                />
              ) : null}

              {activeTab === "bills" ? (
                <BillsHistoryWorkspace
                  key={`bills-${posResetKey}`}
                  sales={sales}
                  onPrintReceipt={(sale) => setReceiptSale(sale)}
                />
              ) : null}
            </main>
          </div>
        </div>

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
              className="tactile-press flex h-11 w-11 items-center justify-center rounded-[10px] hover:bg-black/5"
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
              className="tactile-press flex h-9 w-9 items-center justify-center rounded-full text-white/75 hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      <ThermalReceiptDialog
        sale={receiptSale}
        onClose={() => setReceiptSale(null)}
      />
    </>
  );
}
