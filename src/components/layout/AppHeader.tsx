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
import type { BackendSyncStatus } from "@/lib/pos-api-client";
import { formatRs } from "@/lib/pos-engine";
import type { ActiveTab } from "@/types/pos";
import { GlassSurface } from "./GlassSurface";

export interface AppHeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  todaySalesRs: number;
  lowStockCount: number;
  syncStatus?: BackendSyncStatus;
  isResetting?: boolean;
  onLowStockClick?: () => void;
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

function getSyncLabel(status: BackendSyncStatus): {
  text: string;
  dotClass: string;
} {
  if (status === "live") {
    return {
      text: "Live server sync",
      dotClass: "bg-[var(--accent-emerald-bright)]",
    };
  }
  if (status === "offline") {
    return {
      text: "Offline cache",
      dotClass: "bg-[var(--status-amber)]",
    };
  }
  return {
    text: "Connecting…",
    dotClass: "bg-[var(--accent-sky)]",
  };
}

export function AppHeader({
  activeTab,
  onTabChange,
  todaySalesRs,
  lowStockCount,
  syncStatus = "connecting",
  isResetting = false,
  onLowStockClick,
  onResetDemo,
}: AppHeaderProps) {
  const hasLowStock = lowStockCount > 0;
  const syncInfo = getSyncLabel(syncStatus);

  return (
    <MotionConfig reducedMotion="user">
      <div className="no-print sticky top-3 z-30 mx-auto w-full max-w-[1440px] px-4 pt-3 sm:px-6">
        <GlassSurface
          variant="panel"
          as="header"
          className="px-4 py-3 sm:px-5 sm:py-3"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Row 1 Left: Store Brand + Live Server Status + Mobile Reset */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-emerald)] text-white shadow-[var(--shadow-beautiful-sm)]"
                >
                  <HeartPulse className="h-5 w-5" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <div className="text-[18px] font-bold leading-tight tracking-[-0.02em] text-[var(--text-primary)]">
                    MedPulse
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[12px] font-medium leading-tight text-[var(--text-secondary)]">
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${syncInfo.dotClass}`}
                    />
                    <span className="truncate">{syncInfo.text}</span>
                  </div>
                </div>
              </div>

              {/* Compact Reset Button on Small Screens */}
              <button
                type="button"
                onClick={onResetDemo}
                disabled={!onResetDemo || isResetting}
                aria-label="Reset demo data"
                className="glass-pill tactile-press inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-[12px] px-2.5 text-[13px] font-semibold text-[var(--text-strong-muted)] hover:bg-white hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-55 sm:px-3.5 lg:hidden"
              >
                <RotateCcw
                  strokeWidth={1.85}
                  className={`h-4 w-4 ${isResetting ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">
                  {isResetting ? "Resetting…" : "Reset Demo"}
                </span>
              </button>
            </div>

            {/* Center: Concentric 3-Tab Segmented Navigation Dock (12px inner + 6px pad = 18px outer) */}
            <nav
              aria-label="Primary workspace navigation"
              className="segmented-track flex w-full items-center gap-1 rounded-[18px] p-1.5 lg:w-auto"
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
                    className={`tactile-press relative flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[12px] px-2.5 py-2 text-[13px] font-semibold sm:gap-2 sm:px-4 sm:text-[14px] lg:flex-initial ${
                      isActive
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-strong-muted)] hover:bg-white/60 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="medpulse-header-tab-pill"
                        transition={{
                          type: "spring",
                          duration: 0.35,
                          bounce: 0,
                        }}
                        className="absolute inset-0 rounded-[12px] border border-transparent bg-white shadow-[var(--shadow-beautiful-sm)]"
                      />
                    ) : null}
                    <Icon
                      aria-hidden="true"
                      strokeWidth={isActive ? 2 : 1.75}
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

            {/* Right: Live KPI Status Pills + Reset Demo */}
            <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
              <div className="flex flex-wrap items-center gap-2">
                {/* Today's Sales KPI Pill */}
                <div className="glass-pill inline-flex min-h-[44px] items-center gap-2 rounded-[12px] px-3.5">
                  <Banknote
                    strokeWidth={1.85}
                    className="h-4 w-4 shrink-0 text-[var(--accent-emerald-bright)]"
                    aria-hidden="true"
                  />
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                    Today<span className="sr-only">&apos;s sales</span>
                  </span>
                  <span className="tabular-nums text-[14px] font-bold text-[var(--text-primary)]">
                    {formatRs(todaySalesRs)}
                  </span>
                </div>

                {/* Actionable Low Stock Pill (jumps straight to Live Stock filter) */}
                <button
                  type="button"
                  onClick={onLowStockClick}
                  title="View low and out-of-stock medicines"
                  className={`tactile-press inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border px-3.5 text-[13px] font-semibold ${
                    hasLowStock
                      ? "border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)] hover:brightness-97"
                      : "border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald-text)] hover:brightness-97"
                  }`}
                >
                  {hasLowStock ? (
                    <AlertTriangle
                      strokeWidth={1.9}
                      className="h-4 w-4 shrink-0 text-[var(--status-amber)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <CheckCircle2
                      strokeWidth={1.9}
                      className="h-4 w-4 shrink-0 text-[var(--accent-emerald-bright)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="tabular-nums font-bold">{lowStockCount}</span>
                  <span>
                    Low Stock<span className="sr-only"> medicines</span>
                  </span>
                </button>
              </div>

              {/* Desktop Reset Demo Button */}
              <button
                type="button"
                onClick={onResetDemo}
                disabled={!onResetDemo || isResetting}
                className="glass-pill tactile-press hidden min-h-[44px] items-center gap-2 rounded-[12px] px-3.5 text-[13px] font-semibold text-[var(--text-strong-muted)] hover:bg-white hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-55 lg:inline-flex"
              >
                <RotateCcw
                  strokeWidth={1.85}
                  className={`h-4 w-4 shrink-0 ${isResetting ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>{isResetting ? "Resetting…" : "Reset Demo"}</span>
              </button>
            </div>
          </div>
        </GlassSurface>
      </div>
    </MotionConfig>
  );
}
