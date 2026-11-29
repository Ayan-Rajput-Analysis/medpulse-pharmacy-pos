"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import {
  AdminPinLockGate,
  MobileConnectDialog,
  useAdminPinLock,
} from "@/components/admin/AdminSecurityAndConnectModals";
import { OwnerMobileAdminApp } from "@/components/admin/OwnerMobileAdminApp";
import { BillsHistoryWorkspace } from "@/components/bills/BillsHistoryWorkspace";
import {
  LiveStockWorkspace,
  type InventoryFilter,
} from "@/components/inventory/LiveStockWorkspace";
import {
  AppHeader,
  ObsidianSidebarRail,
  type AdminDeviceMode,
} from "@/components/layout/AppHeader";
import { ThermalReceiptDialog } from "@/components/pos/ThermalReceiptDialog";
import {
  deleteServerMedicine,
  fetchServerPosState,
  postServerResetDemo,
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
import type { ActiveTab, SaleRecord } from "@/types/pos";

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
  // Store Owner Admin Portal defaults directly to Live Stock (no customer checkout on Web)
  const [activeTab, setActiveTab] = useState<ActiveTab>("inventory");
  const [adminDeviceMode, setAdminDeviceMode] =
    useState<AdminDeviceMode>("web");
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
  const [connectPhoneOpen, setConnectPhoneOpen] = useState(false);
  const { lockAdmin } = useAdminPinLock();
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
    <AdminPinLockGate surfaceLabel="Owner Admin Portal">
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

          {/* Main Owner Admin Workspace Canvas inside the Framed Board */}
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            <AppHeader
              activeTab={activeTab}
              onTabChange={setActiveTab}
              adminDeviceMode={adminDeviceMode}
              onAdminDeviceModeChange={setAdminDeviceMode}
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
              onConnectPhoneClick={() => setConnectPhoneOpen(true)}
              onLockAdminClick={lockAdmin}
            />

            <main className="flex-1">
              {adminDeviceMode === "mobile" ? (
                <OwnerMobileAdminApp
                  medicines={medicines}
                  sales={sales}
                  todaySalesRs={todaySalesRs}
                  lowStockCount={lowStockCount}
                  syncStatus={syncStatus}
                  onRestock={handleRestock}
                  onSaveMedicine={handleSaveMedicine}
                  onReturnBill={handleReturnBill}
                  onPrintReceipt={(sale) => setReceiptSale(sale)}
                  onSwitchToWebView={() => setAdminDeviceMode("web")}
                  onLockAdmin={lockAdmin}
                />
              ) : activeTab === "bills" ? (
                <BillsHistoryWorkspace
                  key={`bills-${posResetKey}`}
                  sales={sales}
                  onPrintReceipt={(sale) => setReceiptSale(sale)}
                  onReturnBill={handleReturnBill}
                />
              ) : (
                <LiveStockWorkspace
                  key={`inventory-${posResetKey}-${inventoryFilterOverride}`}
                  initialFilter={inventoryFilterOverride}
                  medicines={medicines}
                  todaySalesRs={todaySalesRs}
                  onRestock={handleRestock}
                  onSaveMedicine={handleSaveMedicine}
                  onRemoveMedicine={handleRemoveMedicine}
                  onOpenBillsTab={() => setActiveTab("bills")}
                />
              )}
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

      <MobileConnectDialog
        open={connectPhoneOpen}
        onClose={() => setConnectPhoneOpen(false)}
      />
    </AdminPinLockGate>
  );
}
