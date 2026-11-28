"use client";

import { useEffect, useId, useRef } from "react";
import { CheckCircle2, Printer, X } from "lucide-react";
import { formatRs } from "@/lib/pos-engine";
import type { SaleRecord, SoldUnitType } from "@/types/pos";

export interface ThermalReceiptDialogProps {
  sale: SaleRecord | null;
  onClose: () => void;
}

function formatUnitSummary(
  unitType: SoldUnitType,
  packQty: number,
  baseUnits: number
): string {
  if (unitType === "STRIP") return `${packQty} Tablet Pack (${baseUnits}u)`;
  if (unitType === "BOX") return `${packQty} Full Box (${baseUnits}u)`;
  return `${packQty} Loose`;
}

function formatReceiptDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function ThermalReceiptDialog({
  sale,
  onClose,
}: ThermalReceiptDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerStartedOnBackdropRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute("closedby", "any");

    if (sale) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [sale]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    pointerStartedOnBackdropRef.current = e.target === dialogRef.current;
  };

  const handleClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (
      pointerStartedOnBackdropRef.current &&
      e.target === dialogRef.current &&
      dialogRef.current?.open
    ) {
      onClose();
    }
    pointerStartedOnBackdropRef.current = false;
  };

  const handleNativeClose = () => {
    if (sale) {
      onClose();
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onClose={handleNativeClose}
      className="medpulse-dialog w-full max-w-[440px]"
    >
      <div className="thermal-dialog-frame glass-panel flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-[var(--radius-xl)]">
        {/* Modal Header (Hidden on 80mm thermal print) */}
        <div className="no-print flex items-center justify-between gap-3 border-b border-slate-900/8 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]">
              <CheckCircle2 strokeWidth={1.9} className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="truncate text-[16px] font-bold text-[var(--text-primary)]"
              >
                80mm Thermal Receipt
              </h2>
              {sale ? (
                <p className="font-mono text-[12px] font-medium text-[var(--text-secondary)]">
                  {sale.invoiceNumber}
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt dialog"
            className="tactile-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-slate-900/10 bg-white/85 text-[var(--text-strong-muted)] hover:bg-white hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable 80mm Receipt Slip Surface (with Scroll Containment) */}
        {sale ? (
          <div className="thermal-dialog-scroll overflow-y-auto overscroll-contain bg-slate-100/55 p-4 sm:p-5">
            <div
              id="thermal-receipt-print"
              className="mx-auto w-full max-w-[310px] rounded-[14px] border border-slate-900/10 bg-white p-4 text-slate-950 shadow-[var(--shadow-beautiful-sm)]"
            >
              {/* Store Header */}
              <div className="border-b border-dashed border-slate-400 pb-2.5 text-center">
                <div className="text-[15px] font-bold tracking-tight text-black">
                  MEDPULSE PHARMACY
                </div>
                <div className="text-[11px] font-medium text-slate-700">
                  Medical Store &amp; Clinical Counter
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-600">
                  Reg # MP-2026-084 · Ph: 0300-5550192
                </div>
              </div>

              {sale.status === "RETURNED" ? (
                <div className="my-2 rounded-[8px] border-2 border-dashed border-black bg-slate-100 px-2.5 py-2 text-center">
                  <div className="text-[12px] font-extrabold tracking-wide text-black">
                    RETURNED / WAPSI SLIP
                  </div>
                  <div className="text-[10px] font-bold text-slate-800">
                    ALL ITEMS RESTORED TO STOCK
                  </div>
                  {sale.returnedAt ? (
                    <div className="mt-0.5 tabular-nums font-mono text-[9px] font-semibold text-slate-700">
                      Returned: {formatReceiptDateTime(sale.returnedAt)}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Invoice Metadata */}
              <div className="space-y-1 border-b border-dashed border-slate-400 py-2.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Invoice:</span>
                  <span className="font-mono font-bold text-black">
                    {sale.invoiceNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Date:</span>
                  <span className="tabular-nums font-medium text-black">
                    {formatReceiptDateTime(sale.createdAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Payment:</span>
                  <span className="font-semibold text-black">
                    {sale.paymentMethod}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Discount:</span>
                  <span className="font-medium text-black">
                    {sale.discountLabel}
                  </span>
                </div>
              </div>

              {/* Itemized Semantic Table */}
              <div className="border-b border-dashed border-slate-400 py-2.5">
                <table className="w-full border-collapse text-left text-[11px]">
                  <caption className="sr-only">
                    Purchased items for {sale.invoiceNumber}
                  </caption>
                  <thead>
                    <tr className="border-b border-slate-300 text-[10px] font-bold uppercase tracking-wide text-slate-700">
                      <th scope="col" className="pb-1.5 pr-1">
                        Item
                      </th>
                      <th scope="col" className="pb-1.5 pr-1 text-right">
                        Rate
                      </th>
                      <th scope="col" className="pb-1.5 text-right">
                        Net
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {sale.items.map((item, idx) => (
                      <tr key={`${item.medicineId}-${item.soldUnitType}-${idx}`}>
                        <td className="py-1.5 pr-2 align-top">
                          <div className="font-semibold leading-tight text-black">
                            {item.medicineName}
                          </div>
                          <div className="tabular-nums text-[10px] text-slate-700">
                            {formatUnitSummary(
                              item.soldUnitType,
                              item.packQuantitySold,
                              item.baseUnitsDeducted
                            )}
                            {item.discountPercent > 0
                              ? ` · -${item.discountPercent}%`
                              : " · Net"}
                          </div>
                        </td>
                        <td className="py-1.5 pr-2 text-right align-top tabular-nums text-[10px] text-slate-800">
                          {formatRs(item.unitPrice)}
                        </td>
                        <td className="py-1.5 text-right align-top tabular-nums font-semibold text-black">
                          <div>{formatRs(item.netTotal)}</div>
                          {item.discountAmount > 0 ? (
                            <div className="text-[9px] font-normal text-slate-600 line-through">
                              {formatRs(item.grossTotal)}
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals Summary */}
              <div className="space-y-1 border-b border-dashed border-slate-400 py-2.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-700">Subtotal</span>
                  <span className="tabular-nums font-medium text-black">
                    {formatRs(sale.subtotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-700">Discount Saved</span>
                  <span className="tabular-nums font-medium text-black">
                    -{formatRs(sale.discountAmount)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline justify-between border-t border-slate-300 pt-1.5 text-[14px] font-bold text-black">
                  <span>TOTAL</span>
                  <span className="tabular-nums">{formatRs(sale.totalAmount)}</span>
                </div>
              </div>

              {/* Footer */}
              <div className="pt-2.5 text-center text-[10px] leading-relaxed text-slate-700">
                <div className="font-semibold text-black">
                  Thank you for visiting MedPulse Pharmacy
                </div>
                <div>
                  Exchange within 7 days with original receipt (excl. cold-chain
                  &amp; open strips).
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* Modal Footer Actions */}
        <div className="no-print flex items-center justify-end gap-2.5 border-t border-slate-900/8 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="glass-pill tactile-press min-h-[44px] rounded-[12px] px-4 text-[14px] font-semibold text-[var(--text-strong-muted)] hover:bg-white hover:text-[var(--text-primary)]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={!sale}
            className="tactile-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[var(--accent-emerald)] px-5 text-[14px] font-semibold text-white shadow-[var(--shadow-beautiful-sm)] hover:bg-[var(--accent-emerald-hover)] disabled:opacity-50"
          >
            <Printer strokeWidth={1.9} className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Print 80mm Slip</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
