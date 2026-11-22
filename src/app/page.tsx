"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CheckCircle2, X } from "lucide-react";
import { BillsHistoryWorkspace } from "@/components/bills/BillsHistoryWorkspace";
import { LiveStockWorkspace } from "@/components/inventory/LiveStockWorkspace";
import { AppHeader } from "@/components/layout/AppHeader";
import { PosTerminal } from "@/components/pos/PosTerminal";
import { ThermalReceiptDialog } from "@/components/pos/ThermalReceiptDialog";
import {
  applyRestockToMedicine,
  countLowAndOutStock,
  generateNextInvoiceNumber,
  isSameLocalDay,
  passBillAtomic,
  removeMedicineFromList,
  roundCurrency,
  upsertMedicineInList,
  type MedicineUpsertInput,
  type PassBillResult,
} from "@/lib/pos-engine";
import { posRepository } from "@/lib/store-repository";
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

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("pos");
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

  const [posResetKey, setPosResetKey] = useState(0);
  const [receiptSale, setReceiptSale] = useState<SaleRecord | null>(null);
  const [demoResetToast, setDemoResetToast] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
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

  const handlePassBill = (payload: {
    cart: CartItem[];
    paymentMethod: PaymentMethod;
    discountLabel: string;
  }): PassBillResult => {
    const latest = posRepository.load();
    const freshInvoiceNumber = generateNextInvoiceNumber(latest.sales);
    const result = passBillAtomic(
      latest.medicines,
      payload.cart,
      payload.paymentMethod,
      payload.discountLabel,
      freshInvoiceNumber
    );

    if (!result.ok) {
      return result;
    }

    const nextSales = [result.sale, ...latest.sales];
    posRepository.save(result.medicines, nextSales);
    setReceiptSale(result.sale);
    return result;
  };

  const handleRestock = (medicineId: string, deltaBaseUnits: number) => {
    const latest = posRepository.load();
    const result = applyRestockToMedicine(
      latest.medicines,
      medicineId,
      deltaBaseUnits
    );
    if (!result.ok) return;
    posRepository.save(result.medicines, latest.sales);
  };

  const handleSaveMedicine = (
    input: MedicineUpsertInput,
    existingId?: string
  ) => {
    const latest = posRepository.load();
    const nextMedicines = upsertMedicineInList(
      latest.medicines,
      input,
      existingId
    );
    posRepository.save(nextMedicines, latest.sales);
  };

  const handleRemoveMedicine = (medicineId: string) => {
    const latest = posRepository.load();
    const nextMedicines = removeMedicineFromList(latest.medicines, medicineId);
    posRepository.save(nextMedicines, latest.sales);
  };

  const handleResetDemo = () => {
    posRepository.resetToDemo();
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

  return (
    <>
      <div className="no-print flex min-h-screen flex-1 flex-col">
        <AppHeader
          activeTab={activeTab}
          onTabChange={setActiveTab}
          todaySalesRs={todaySalesRs}
          lowStockCount={lowStockCount}
          onResetDemo={handleResetDemo}
        />

        <main className="flex-1">
          <div hidden={activeTab !== "pos"} aria-hidden={activeTab !== "pos"}>
            <PosTerminal
              key={posResetKey}
              isActive={activeTab === "pos"}
              medicines={medicines}
              nextInvoiceNumber={nextInvoiceNumber}
              onPassBill={handlePassBill}
            />
          </div>

          {activeTab === "inventory" ? (
            <LiveStockWorkspace
              key={`inventory-${posResetKey}`}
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

        {demoResetToast ? (
          <div
            role="status"
            aria-live="polite"
            className="glass-panel fixed bottom-5 right-5 z-40 flex items-center gap-3 rounded-2xl border border-[var(--accent-emerald-border)] px-4 py-3 text-[14px] font-semibold text-[var(--text-primary)] shadow-lg"
          >
            <CheckCircle2
              className="h-5 w-5 shrink-0 text-[var(--accent-emerald)]"
              aria-hidden="true"
            />
            <span>Demo catalog &amp; today&apos;s bills restored.</span>
            <button
              type="button"
              onClick={() => setDemoResetToast(false)}
              aria-label="Dismiss reset confirmation"
              className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-slate-900/5 hover:text-[var(--text-primary)]"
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
