"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ClipboardList,
  HeartPulse,
  Lock,
  Monitor,
  Package,
  Plus,
  RotateCcw,
  Smartphone,
  Sparkles,
  Wifi,
} from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import { LivePulseBadge } from "@/components/ui/react-bits";
import type { BackendSyncStatus } from "@/lib/pos-api-client";
import { formatRs } from "@/lib/pos-engine";
import type { ActiveTab } from "@/types/pos";

export type AdminDeviceMode = "web" | "mobile";

export interface AppHeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  adminDeviceMode?: AdminDeviceMode;
  onAdminDeviceModeChange?: (mode: AdminDeviceMode) => void;
  todaySalesRs: number;
  lowStockCount: number;
  syncStatus?: BackendSyncStatus;
  isResetting?: boolean;
  onLowStockClick?: () => void;
  onQuickAddMedicineClick?: () => void;
  onResetDemo?: () => void;
  onConnectPhoneClick?: () => void;
  onLockAdminClick?: () => void;
}

interface NavTabItem {
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: typeof Package;
}

const NAV_TABS: NavTabItem[] = [
  {
    id: "inventory",
    label: "Live Stock (Add / Minus)",
    shortLabel: "Stock",
    icon: Package,
  },
  {
    id: "bills",
    label: "Bills & Returns (Wapsi)",
    shortLabel: "Bills",
    icon: ClipboardList,
  },
];

function getSyncLabel(status: BackendSyncStatus): {
  text: string;
  dotClass: string;
} {
  if (status === "live") {
    return {
      text: "Live server sync",
      dotClass: "bg-[#E4F774]",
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
    dotClass: "bg-sky-400",
  };
}

/**
 * Image 1 Left Vertical Dark Obsidian Sidebar Dock (Responsive: top bar on mobile, vertical rail on lg+)
 */
export function ObsidianSidebarRail({
  activeTab,
  onTabChange,
  syncStatus = "connecting",
  isResetting = false,
  onResetDemo,
}: Pick<
  AppHeaderProps,
  "activeTab" | "onTabChange" | "syncStatus" | "isResetting" | "onResetDemo"
>) {
  const syncInfo = getSyncLabel(syncStatus);

  return (
    <MotionConfig reducedMotion="user">
      <aside
        aria-label="Workspace dock"
        className="no-print obsidian-rail flex w-full items-center justify-between gap-2 rounded-[22px] px-3 py-2.5 lg:sticky lg:top-5 lg:h-[calc(100vh-3.5rem)] lg:w-[78px] lg: shrink-0 lg:flex-col lg:px-2.5 lg:py-4"
      >
        {/* Top Brand Emblem (Circular ring like Image 1) */}
        <div className="flex items-center gap-2.5 lg:flex-col">
          <div
            title="MedPulse Pharmacy POS"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-white/85 bg-[#1D1F26] text-[#E4F774] shadow-sm"
          >
            <HeartPulse className="h-5 w-5" strokeWidth={2.1} aria-hidden="true" />
          </div>
          <div className="lg:hidden">
            <div className="text-[15px] font-bold leading-tight text-white">
              MedPulse
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/70">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${syncInfo.dotClass}`}
              />
              <span>{syncInfo.text}</span>
            </div>
          </div>
        </div>

        {/* Center Navigation Icons (Vertical Rail on Desktop, Horizontal on Mobile) */}
        <nav
          aria-label="Primary workspace navigation"
          className="flex items-center gap-1.5 lg:flex-col lg:gap-3"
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
                aria-label={tab.label}
                title={tab.label}
                className={`tactile-press group relative flex min-h-[46px] min-w-[46px] flex-col items-center justify-center rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors lg:h-[52px] lg:w-[52px] lg:px-0 ${
                  isActive
                    ? "text-white"
                    : "text-white/60 hover:bg-white/10 hover:text-white"
                }`}
              >
                {isActive ? (
                  <motion.span
                    layoutId="medpulse-obsidian-rail-pill"
                    transition={{
                      type: "spring",
                      duration: 0.35,
                      bounce: 0,
                    }}
                    className="absolute inset-0 rounded-full border border-white/15 bg-[#2B2E37] shadow-inner"
                  />
                ) : null}
                <Icon
                  aria-hidden="true"
                  strokeWidth={isActive ? 2.1 : 1.75}
                  className={`relative z-10 h-5 w-5 shrink-0 ${
                    isActive ? "text-[#E4F774]" : "text-current"
                  }`}
                />
                <span className="relative z-10 mt-0.5 text-[10px] leading-none lg:sr-only">
                  {tab.shortLabel}
                </span>
              </button>
            );
          })}

          {/* Phase 2 Desktop Counter App Quick Launch Icon */}
          <Link
            href="/desktop"
            aria-label="Open Desktop Counter App"
            title="Open Phase 2 Desktop Counter POS (/desktop)"
            className="tactile-press flex min-h-[46px] min-w-[46px] flex-col items-center justify-center rounded-full border border-[#E4F774]/35 bg-[#E4F774]/15 px-3 py-1.5 text-[11px] font-bold text-[#E4F774] transition-colors hover:bg-[#E4F774] hover:text-[#141519] lg:h-[52px] lg:w-[52px] lg:px-0"
          >
            <Monitor className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="mt-0.5 text-[10px] leading-none lg:sr-only">
              Desktop
            </span>
          </Link>
        </nav>

        {/* Bottom Status + Quick Reset + Pharmacist Avatar */}
        <div className="flex items-center gap-2 lg:flex-col lg:gap-3">
          <div
            title={syncInfo.text}
            className="hidden flex-col items-center gap-1 rounded-full bg-white/8 px-2.5 py-1.5 text-[10px] font-medium text-white/75 lg:flex"
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${syncInfo.dotClass}`}
            />
            <span className="sr-only">{syncInfo.text}</span>
          </div>

          <button
            type="button"
            onClick={onResetDemo}
            disabled={!onResetDemo || isResetting}
            aria-label="Reset Demo"
            title="Reset demo catalog and bills"
            className="tactile-press flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-white/8 text-white/80 hover:bg-white/15 hover:text-white disabled:opacity-45"
          >
            <RotateCcw
              strokeWidth={1.85}
              className={`h-4 w-4 ${isResetting ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </button>

          <div
            aria-hidden="true"
            title="Store Admin · MedPulse Counter"
            className="hidden h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#E4F774] text-[12px] font-bold text-[#141519] lg:flex"
          >
            MP
          </div>
        </div>
      </aside>
    </MotionConfig>
  );
}

/**
 * Image 1 Top Editorial Header inside the Alabaster App Board
 */
export function AppHeader({
  activeTab,
  onTabChange,
  adminDeviceMode = "web",
  onAdminDeviceModeChange,
  todaySalesRs,
  lowStockCount,
  syncStatus = "connecting",
  isResetting = false,
  onLowStockClick,
  onQuickAddMedicineClick,
  onResetDemo,
  onConnectPhoneClick,
  onLockAdminClick,
}: AppHeaderProps) {
  const hasLowStock = lowStockCount > 0;
  const syncInfo = getSyncLabel(syncStatus);

  return (
    <header className="no-print flex flex-col gap-4 border-b border-slate-900/7 pb-4">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        {/* Left Editorial Display Title with Inline Badges (Owner Admin Portal) */}
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[var(--text-secondary)]">
            <span className="font-bold text-[var(--text-primary)]">
              MedPulse Owner Admin Portal
            </span>
            <span aria-hidden="true">·</span>
            <LivePulseBadge
              status={syncStatus}
              label={`${syncInfo.text} (Connected to Counter Desktop POS)`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[24px] font-bold leading-[1.18] tracking-[-0.03em] text-[#141519] sm:text-[30px]">
            <span>Owner</span>
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-10 items-center justify-center rounded-full border border-slate-900/10 bg-[#F2F3F0] text-[#141519] shadow-2xs"
            >
              <HeartPulse className="h-4 w-4" strokeWidth={2} />
            </span>
            <span>Live Stock</span>
            <span>and</span>
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-11 items-center justify-center rounded-full bg-[#E4F774] text-[#141519] shadow-2xs"
            >
              <Sparkles className="h-4 w-4" strokeWidth={2} />
            </span>
            <span>Admin Control</span>
          </div>
        </div>

        {/* Right Controls: Web vs Mobile Admin App Toggle + Workspace Tabs + KPIs */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Phase 3 Web Portal vs Owner Mobile App Mode Switcher */}
          {onAdminDeviceModeChange ? (
            <div
              role="group"
              aria-label="Admin Portal View Mode"
              className="inline-flex items-center gap-1 rounded-full border border-slate-900/12 bg-[#141519] p-1"
            >
              <button
                type="button"
                onClick={() => onAdminDeviceModeChange("web")}
                aria-pressed={adminDeviceMode === "web"}
                className={`tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[12px] font-extrabold ${
                  adminDeviceMode === "web"
                    ? "bg-[#E4F774] text-[#141519]"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Admin Web View</span>
              </button>
              <button
                type="button"
                onClick={() => onAdminDeviceModeChange("mobile")}
                aria-pressed={adminDeviceMode === "mobile"}
                className={`tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[12px] font-extrabold ${
                  adminDeviceMode === "mobile"
                    ? "bg-[#E4F774] text-[#141519]"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Owner Mobile App</span>
              </button>
            </div>
          ) : null}

          {/* Accessible Workspace Tab Pills */}
          <nav
            aria-label="Workspace view switcher"
            className="flex items-center gap-1.5 rounded-full bg-[#F2F3F0] p-1"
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
                  className={`tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${
                    isActive
                      ? "bg-[#141519] text-white shadow-xs"
                      : "text-[#272932] hover:bg-white/80 hover:text-[#141519]"
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    strokeWidth={1.9}
                    className={`h-3.5 w-3.5 ${
                      isActive ? "text-[#E4F774]" : "text-[var(--text-secondary)]"
                    }`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Today's Sales KPI Pill */}
          <div className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-slate-900/10 bg-white px-3.5 shadow-2xs">
            <Banknote
              strokeWidth={1.85}
              className="h-4 w-4 shrink-0 text-[#141519]"
              aria-hidden="true"
            />
            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
              Today<span className="sr-only">&apos;s sales</span>
            </span>
            <span className="tabular-nums text-[14px] font-bold text-[#141519]">
              {formatRs(todaySalesRs)}
            </span>
          </div>

          {/* Actionable Low Stock Pill */}
          <button
            type="button"
            onClick={onLowStockClick}
            title="View low and out-of-stock medicines"
            className={`tactile-press inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold ${
              hasLowStock
                ? "border-[#141519]/15 bg-[#E4F774] text-[#141519] hover:brightness-97"
                : "border-slate-900/10 bg-[#F2F3F0] text-[#141519]"
            }`}
          >
            {hasLowStock ? (
              <AlertTriangle
                strokeWidth={2}
                className="h-4 w-4 shrink-0 text-[#141519]"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                strokeWidth={2}
                className="h-4 w-4 shrink-0 text-[#16A34A]"
                aria-hidden="true"
              />
            )}
            <span className="tabular-nums font-bold">{lowStockCount}</span>
            <span>
              Low Stock<span className="sr-only"> medicines</span>
            </span>
          </button>

          {/* Reset Demo Pill Button */}
          <button
            type="button"
            onClick={onResetDemo}
            disabled={!onResetDemo || isResetting}
            className="tactile-press inline-flex min-h-[44px] items-center gap-2 rounded-full border border-slate-900/10 bg-white px-3.5 text-[13px] font-semibold text-[#141519] shadow-2xs hover:bg-[#F2F3F0] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <RotateCcw
              strokeWidth={1.85}
              className={`h-4 w-4 shrink-0 ${isResetting ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{isResetting ? "Resetting…" : "Reset Demo"}</span>
          </button>

          {/* Phone Sync & Admin Lock Controls */}
          {onConnectPhoneClick ? (
            <button
              type="button"
              onClick={onConnectPhoneClick}
              className="tactile-press inline-flex min-h-[44px] items-center gap-2 rounded-full border border-slate-900/12 bg-white/95 px-3.5 text-[13px] font-bold text-[#141519] shadow-2xs hover:border-[#141519]/30 hover:bg-white"
            >
              <Wifi className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
              <span>Connect Phone (/mobile)</span>
            </button>
          ) : null}

          {onLockAdminClick ? (
            <button
              type="button"
              onClick={onLockAdminClick}
              aria-label="Lock Admin Portal"
              title="Lock Owner Admin Portal with 4-digit PIN"
              className="tactile-press inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-slate-900/12 bg-white/95 px-3.5 text-[13px] font-bold text-[#141519] shadow-2xs hover:border-rose-500/40 hover:bg-rose-50 hover:text-rose-800"
            >
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Lock Admin</span>
            </button>
          ) : null}

          {/* Phase 2 Desktop Counter POS Pill CTA */}
          <Link
            href="/desktop"
            className="tactile-press inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#141519] bg-[#E4F774] px-4 text-[13px] font-extrabold text-[#141519] shadow-2xs hover:brightness-97"
          >
            <Monitor className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Desktop Counter App</span>
          </Link>

          {/* Dark Obsidian Pill CTA (Mirrors "+ Create a New Scenario" in Image 1) */}
          {onQuickAddMedicineClick ? (
            <button
              type="button"
              onClick={onQuickAddMedicineClick}
              className="tactile-press hidden min-h-[44px] items-center gap-2 rounded-full bg-[#141519] px-4 text-[13px] font-semibold text-white shadow-sm hover:bg-[#23252D] sm:inline-flex"
            >
              <Plus
                strokeWidth={2.2}
                className="h-4 w-4 text-[#E4F774]"
                aria-hidden="true"
              />
              <span>Manage Stock</span>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
