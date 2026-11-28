"use client";

import { useMemo, useState } from "react";
import {
  BadgePercent,
  Banknote,
  Check,
  ClipboardList,
  Download,
  Loader2,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { GlassSurface } from "@/components/layout/GlassSurface";
import { PaymentMethodBadgeIcon } from "@/components/pos/MedicineAndPaymentVisuals";
import {
  CountUpCurrency,
  CountUpNumber,
  SpotlightCard,
} from "@/components/ui/react-bits";
import { downloadCsvFile, getTodayCsvDateStamp } from "@/lib/csv-export";
import { formatRs, isSameLocalDay, roundCurrency } from "@/lib/pos-engine";
import type { SaleRecord, SoldUnitType } from "@/types/pos";

export interface BillsHistoryWorkspaceProps {
  sales: SaleRecord[];
  onPrintReceipt: (sale: SaleRecord) => void;
  onReturnBill?: (
    saleId: string
  ) => Promise<{ ok: true; invoiceNumber: string } | { ok: false; error: string }>;
}

function formatSoldUnit(
  unitType: SoldUnitType,
  packQty: number,
  baseUnits: number
): string {
  if (unitType === "STRIP") return `${packQty} Tablet Pack (${baseUnits}u)`;
  if (unitType === "BOX") return `${packQty} Full Box (${baseUnits}u)`;
  return `${packQty} Loose`;
}

function formatBillDateTime(isoString: string): string {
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

export function BillsHistoryWorkspace({
  sales,
  onPrintReceipt,
  onReturnBill,
}: BillsHistoryWorkspaceProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [returningSaleId, setReturningSaleId] = useState<string | null>(null);
  const [returnBanner, setReturnBanner] = useState<string | null>(null);
  const [exportBanner, setExportBanner] = useState<string | null>(null);

  const kpis = useMemo(() => {
    let todaySales = 0;
    let todayDiscounts = 0;
    let todayBillsCount = 0;
    let returnedBillsCount = 0;
    let totalUnitsToday = 0;

    for (const sale of sales) {
      if (isSameLocalDay(sale.createdAt)) {
        if (sale.status === "RETURNED") {
          returnedBillsCount += 1;
          continue;
        }
        todaySales += sale.totalAmount;
        todayDiscounts += sale.discountAmount;
        todayBillsCount += 1;
        for (const item of sale.items) {
          totalUnitsToday += item.baseUnitsDeducted;
        }
      }
    }

    return {
      todaySales: roundCurrency(todaySales),
      todayDiscounts: roundCurrency(todayDiscounts),
      todayBillsCount,
      returnedBillsCount,
      totalUnitsToday,
    };
  }, [sales]);

  const sortedFilteredSales = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const sorted = [...sales].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    if (!query) return sorted;

    return sorted.filter(
      (sale) =>
        sale.invoiceNumber.toLowerCase().includes(query) ||
        sale.paymentMethod.toLowerCase().includes(query) ||
        sale.items.some((item) =>
          item.medicineName.toLowerCase().includes(query)
        )
    );
  }, [sales, searchQuery]);

  const handleDownloadBillsCsv = () => {
    const headers = [
      "Invoice #",
      "Date / Time",
      "Status",
      "Payment Method",
      "Discount",
      "Gross Subtotal (Rs)",
      "Discount Saved (Rs)",
      "Net Total (Rs)",
      "Total Units",
      "Items Summary",
      "Returned At",
    ] as const;

    const rows = sortedFilteredSales.map((sale) => {
      const totalUnits = sale.items.reduce(
        (acc, it) => acc + it.baseUnitsDeducted,
        0
      );
      const itemsSummary = sale.items
        .map(
          (it) =>
            `${it.medicineName} [${formatSoldUnit(
              it.soldUnitType,
              it.packQuantitySold,
              it.baseUnitsDeducted
            )}]`
        )
        .join("; ");

      return [
        sale.invoiceNumber,
        formatBillDateTime(sale.createdAt),
        sale.status === "RETURNED" ? "RETURNED" : "COMPLETED",
        sale.paymentMethod,
        sale.discountLabel,
        sale.subtotal,
        sale.discountAmount,
        sale.totalAmount,
        totalUnits,
        itemsSummary,
        sale.returnedAt ? formatBillDateTime(sale.returnedAt) : "",
      ];
    });

    downloadCsvFile(
      `medpulse-bills-ledger-${getTodayCsvDateStamp()}.csv`,
      headers,
      rows
    );
    setExportBanner(
      `Downloaded bills CSV ledger (${sortedFilteredSales.length} ${
        sortedFilteredSales.length === 1 ? "invoice" : "invoices"
      }).`
    );
  };

  return (
    <section
      aria-label="Bills history workspace"
      className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 pb-10 pt-5 sm:px-6"
    >
      {/* 3 React Bits Spotlight Porcelain KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SpotlightCard
          spotlightColor="rgba(22, 163, 74, 0.14)"
          className="porcelain-card rounded-[22px] p-5"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]">
              <Banknote
                strokeWidth={1.85}
                className="h-6 w-6"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[var(--text-secondary)]">
                Today&apos;s Sales
              </div>
              <div className="text-[24px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                <CountUpCurrency amount={kpis.todaySales} />
              </div>
            </div>
          </div>
        </SpotlightCard>

        <SpotlightCard
          spotlightColor="rgba(228, 247, 116, 0.28)"
          className="porcelain-card rounded-[22px] p-5"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[var(--accent-sky-soft)] text-[var(--accent-sky-text)]">
              <ReceiptText
                strokeWidth={1.85}
                className="h-6 w-6"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[var(--text-secondary)]">
                Bills Passed
              </div>
              <div className="tabular-nums text-[24px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                <CountUpNumber value={kpis.todayBillsCount} />{" "}
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                  today ({kpis.totalUnitsToday} units)
                </span>
              </div>
            </div>
          </div>
        </SpotlightCard>

        <SpotlightCard
          spotlightColor="rgba(22, 163, 74, 0.14)"
          className="porcelain-card rounded-[22px] p-5"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald-text)]">
              <BadgePercent
                strokeWidth={1.85}
                className="h-6 w-6"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[var(--text-secondary)]">
                Discounts Saved
              </div>
              <div className="text-[24px] font-bold tracking-[-0.02em] text-[var(--accent-emerald-text)]">
                <CountUpCurrency amount={kpis.todayDiscounts} />
              </div>
            </div>
          </div>
        </SpotlightCard>
      </div>

      {/* Header + Invoice Search Architectural Glass Panel */}
      <GlassSurface
        variant="panel"
        padding="md"
        className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-sky-soft)] text-[var(--accent-sky-text)]">
            <ClipboardList
              strokeWidth={1.85}
              className="h-5 w-5"
              aria-hidden="true"
            />
          </div>
          <div>
            <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              Bills &amp; Thermal Receipts
            </h1>
            <p className="tabular-nums text-[13px] font-medium text-[var(--text-secondary)]">
              {sortedFilteredSales.length}{" "}
              {sortedFilteredSales.length === 1 ? "invoice" : "invoices"} in
              ledger
            </p>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
          <search className="relative flex flex-1 items-center sm:max-w-sm">
            <Search
              aria-hidden="true"
              strokeWidth={1.85}
              className="pointer-events-none absolute left-4 h-5 w-5 text-[var(--text-secondary)]"
            />
            <input
              type="search"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search bills by invoice number, medicine, or payment method"
              placeholder="Search invoice # or medicine…"
              className="min-h-[48px] w-full rounded-[12px] border border-slate-900/12 bg-white/95 pl-12 pr-12 text-base font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] shadow-[var(--shadow-beautiful-sm)] transition-colors focus:border-[var(--accent-sky)] focus:bg-white focus:outline-none sm:text-[15px]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear bill search"
                className="tactile-press absolute right-1.5 flex h-11 w-11 items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:bg-slate-900/5 hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </search>

          <button
            type="button"
            onClick={handleDownloadBillsCsv}
            disabled={sortedFilteredSales.length === 0}
            className="tactile-press inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full border border-slate-900/12 bg-white/95 px-4 text-[13px] font-bold text-[#141519] shadow-2xs transition-colors hover:border-[#141519]/30 hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Download Bills CSV</span>
          </button>
        </div>
      </GlassSurface>

      {exportBanner ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-[18px] border border-emerald-700/20 bg-emerald-50 px-4 py-3 text-[13px] font-bold text-emerald-950"
        >
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <span>{exportBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportBanner(null)}
            aria-label="Dismiss CSV download confirmation"
            className="tactile-press flex h-8 w-8 items-center justify-center rounded-full hover:bg-emerald-900/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {returnBanner ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-[18px] border border-[#141519]/20 bg-[#E4F774] px-4 py-3 text-[14px] font-extrabold text-[#141519]"
        >
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{returnBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setReturnBanner(null)}
            aria-label="Dismiss return confirmation"
            className="tactile-press flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Chronological Invoice Cards (Porcelain Elevation) */}
      {sortedFilteredSales.length === 0 ? (
        <GlassSurface
          variant="porcelain"
          padding="lg"
          className="flex flex-col items-center justify-center gap-3 py-14 text-center"
        >
          <ReceiptText
            strokeWidth={1.75}
            className="h-8 w-8 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <p className="text-[16px] font-semibold text-[var(--text-primary)]">
            {searchQuery
              ? `No invoices match "${searchQuery}"`
              : "No bills recorded yet"}
          </p>
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="glass-pill tactile-press min-h-[44px] rounded-[12px] px-4 text-[14px] font-semibold text-[var(--accent-sky-text)] hover:bg-white"
            >
              Show all invoices
            </button>
          ) : null}
        </GlassSurface>
      ) : (
        <div className="flex flex-col gap-4">
          {sortedFilteredSales.map((sale) => (
            <GlassSurface
              key={sale.id}
              variant="porcelain"
              padding="md"
              as="article"
              className="flex flex-col gap-4"
            >
              {/* Top Row: Invoice # + Timestamp + Payment + Print CTA */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/6 pb-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-[10px] border border-slate-900/10 bg-slate-50 px-3 py-1 font-mono text-[14px] font-bold text-[var(--text-primary)]">
                    {sale.invoiceNumber}
                  </span>
                  <span className="tabular-nums text-[13px] font-medium text-[var(--text-secondary)]">
                    {formatBillDateTime(sale.createdAt)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-sky-border)] bg-[var(--accent-sky-soft)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--accent-sky-text)]">
                    <PaymentMethodBadgeIcon
                      method={sale.paymentMethod}
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span>{sale.paymentMethod}</span>
                  </span>
                  <span className="rounded-full border border-slate-900/10 bg-slate-100/80 px-2.5 py-0.5 text-[12px] font-semibold text-[var(--text-strong-muted)]">
                    {sale.discountLabel}
                  </span>
                  {sale.status === "RETURNED" ? (
                    <span className="rounded-full bg-amber-200 px-3 py-0.5 text-[12px] font-extrabold text-amber-950">
                      RETURNED (Wapsi · Stock Restored)
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {sale.status !== "RETURNED" && onReturnBill ? (
                    <button
                      type="button"
                      disabled={returningSaleId === sale.id}
                      onClick={async () => {
                        setReturningSaleId(sale.id);
                        const totalUnits = sale.items.reduce(
                          (acc, it) => acc + it.baseUnitsDeducted,
                          0
                        );
                        const res = await onReturnBill(sale.id);
                        setReturningSaleId(null);
                        if (res.ok) {
                          setReturnBanner(
                            `${sale.invoiceNumber} Returned (Wapsi) — +${totalUnits} units added back to Live Stock!`
                          );
                        }
                      }}
                      className="tactile-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-rose-600 px-4 text-[13px] font-bold text-white shadow-xs hover:bg-rose-700 disabled:opacity-50"
                    >
                      {returningSaleId === sale.id ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        Return Bill (+
                        {sale.items.reduce(
                          (acc, it) => acc + it.baseUnitsDeducted,
                          0
                        )}
                        u to Stock)
                      </span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => onPrintReceipt(sale)}
                    className="tactile-press inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[#141519] px-4 text-[14px] font-semibold text-white shadow-[var(--shadow-beautiful-sm)] hover:bg-[#272932]"
                  >
                    <Printer
                      strokeWidth={1.85}
                      className="h-4 w-4 shrink-0 text-[#E4F774]"
                      aria-hidden="true"
                    />
                    <span>Print Slip</span>
                  </button>
                </div>
              </div>

              {/* Itemized Summary Grid */}
              <ul
                aria-label={`Items in ${sale.invoiceNumber}`}
                className="grid grid-cols-1 gap-2.5 md:grid-cols-2"
              >
                {sale.items.map((item, idx) => (
                  <li
                    key={`${sale.id}-${item.medicineId}-${item.soldUnitType}-${idx}`}
                    className="segmented-track flex items-center justify-between gap-3 rounded-[12px] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                        {item.medicineName}
                      </div>
                      <div className="tabular-nums text-[12px] font-medium text-[var(--text-secondary)]">
                        {formatSoldUnit(
                          item.soldUnitType,
                          item.packQuantitySold,
                          item.baseUnitsDeducted
                        )}{" "}
                        · {formatRs(item.unitPrice)}
                        {item.discountPercent > 0
                          ? ` · -${item.discountPercent}%`
                          : " · Net"}
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <div className="text-[14px] font-bold text-[var(--text-primary)]">
                        {formatRs(item.netTotal)}
                      </div>
                      {item.discountAmount > 0 ? (
                        <div className="text-[11px] text-[var(--text-muted)] line-through">
                          {formatRs(item.grossTotal)}
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>

              {/* Bottom Financial Summary */}
              <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-2 border-t border-slate-900/6 pt-3 text-[14px]">
                <div className="flex items-center gap-2">
                  <span className="text-[var(--text-secondary)]">Subtotal:</span>
                  <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                    {formatRs(sale.subtotal)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[var(--text-secondary)]">
                    Discount Saved:
                  </span>
                  <span className="tabular-nums font-semibold text-[var(--accent-emerald-text)]">
                    -{formatRs(sale.discountAmount)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Total Paid:
                  </span>
                  <span className="tabular-nums text-[18px] font-bold text-[var(--text-primary)]">
                    {formatRs(sale.totalAmount)}
                  </span>
                </div>
              </div>
            </GlassSurface>
          ))}
        </div>
      )}
    </section>
  );
}
