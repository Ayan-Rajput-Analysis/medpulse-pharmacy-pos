"use client";

import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ClipboardList,
  HeartPulse,
  Package,
  ReceiptText,
  RotateCcw,
} from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import type { ActiveTab } from "@/types/pos";
import { GlassSurface } from "./GlassSurface";

export interface AppHeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  todaySalesRs: number;
  lowStockCount: number;
  onResetDemo?: () => void;
}

interface NavTabItem {
  id: ActiveTab;
  label: string;
  icon: typeof ReceiptText;
}

const NAV_TABS: NavTabItem[] = [
  { id: "pos", label: "Counter POS", icon: ReceiptText },
  { id: "inventory", label: "Live Stock", icon: Package },
  { id: "bills", label: "Bills", icon: ClipboardList },
];

function formatCurrencyRs(amount: number): string {
  return `Rs. ${new Intl.NumberFormat("en-PK", {
    maximumFractionDigits: 0,
  }).format(Math.round(amount))}`;
}

export function AppHeader({
  activeTab,
  onTabChange,
  todaySalesRs,
  lowStockCount,
  onResetDemo,
}: AppHeaderProps) {
  const hasLowStock = lowStockCount > 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="no-print sticky top-3 z-30 mx-auto w-full max-w-[1440px] px-4 pt-3 sm:px-6">
        <GlassSurface
          variant="panel"
          as="header"
          className="px-4 py-3 sm:px-5 sm:py-3"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Row 1 Left: Store Brand + Mobile Action Controls */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-emerald)] text-white shadow-sm"
                >
                  <HeartPulse className="h-5 w-5" strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <div className="text-[18px] font-bold leading-tight tracking-[-0.02em] text-[var(--text-primary)]">
                    MedPulse
                  </div>
                  <div className="text-[13px] font-medium leading-tight text-[var(--text-secondary)]">
                    Medical Store POS
                  </div>
                </div>
              </div>

              {/* Compact Reset Button on Small Screens */}
              <button
                type="button"
                onClick={onResetDemo}
                disabled={!onResetDemo}
                aria-label="Reset Demo"
                className="glass-pill inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-[13px] font-semibold text-[var(--text-strong-muted)] transition-colors hover:bg-white/90 hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-55 lg:hidden"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Reset Demo</span>
              </button>
            </div>

            {/* Center: 3-Tab Segmented Navigation */}
            <nav
              aria-label="Primary workspace navigation"
              className="glass-pill flex w-full items-center gap-1.5 rounded-2xl p-1.5 lg:w-auto"
            >
              {NAV_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onTabChange(tab.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-[14px] font-semibold transition-colors sm:text-[15px] lg:flex-initial ${
                      isActive
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-strong-muted)] hover:bg-white/55 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="medpulse-header-tab-pill"
                        transition={{
                          type: "spring",
                          stiffness: 430,
                          damping: 35,
                        }}
                        className="absolute inset-0 rounded-xl bg-white shadow-sm ring-1 ring-slate-900/6"
                      />
                    ) : null}
                    <Icon
                      aria-hidden="true"
                      className={`relative z-10 h-4 w-4 shrink-0 ${
                        isActive
                          ? "text-[var(--accent-emerald)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                    />
                    <span className="relative z-10 whitespace-nowrap">
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Right: Compact Live KPI Status Pills + Reset Demo */}
            <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
              <div className="flex flex-wrap items-center gap-2">
                {/* Today's Sales KPI Pill */}
                <div
                  className="glass-pill inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5"
                  aria-label={`Today's sales ${formatCurrencyRs(todaySalesRs)}`}
                >
                  <Banknote
                    className="h-4 w-4 shrink-0 text-[var(--accent-emerald-bright)]"
                    aria-hidden="true"
                  />
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                    Today
                  </span>
                  <span className="tabular-nums text-[14px] font-bold text-[var(--text-primary)]">
                    {formatCurrencyRs(todaySalesRs)}
                  </span>
                </div>

                {/* Low Stock Status Badge Pill */}
                <div
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold ${
                    hasLowStock
                      ? "border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]"
                      : "border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald-text)]"
                  }`}
                  aria-label={
                    hasLowStock
                      ? `${lowStockCount} low stock medicines`
                      : "All stock levels healthy"
                  }
                >
                  {hasLowStock ? (
                    <AlertTriangle
                      className="h-4 w-4 shrink-0 text-[var(--status-amber)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-[var(--accent-emerald-bright)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="tabular-nums font-bold">{lowStockCount}</span>
                  <span>Low Stock</span>
                </div>
              </div>

              {/* Desktop Reset Demo Button */}
              <button
                type="button"
                onClick={onResetDemo}
                disabled={!onResetDemo}
                className="glass-pill hidden min-h-[44px] items-center gap-2 rounded-xl px-3.5 text-[13px] font-semibold text-[var(--text-strong-muted)] transition-colors hover:bg-white/95 hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-55 lg:inline-flex"
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Reset Demo</span>
              </button>
            </div>
          </div>
        </GlassSurface>
      </div>
    </MotionConfig>
  );
}
