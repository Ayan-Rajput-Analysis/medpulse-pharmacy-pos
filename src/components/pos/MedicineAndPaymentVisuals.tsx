"use client";

import type { MedicineCategory, PaymentMethod } from "@/types/pos";
import type { StockStatus } from "@/lib/pos-engine";

export function CashPaymentIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 20"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="1"
        y="2"
        width="26"
        height="16"
        rx="4"
        fill="#141519"
        stroke="#141519"
        strokeWidth="1.2"
      />
      <rect
        x="3.2"
        y="4.2"
        width="21.6"
        height="11.6"
        rx="2.5"
        stroke="#E4F774"
        strokeOpacity="0.55"
        strokeWidth="1"
      />
      <circle cx="14" cy="10" r="3.4" fill="#E4F774" />
      <path
        d="M12.9 8.6H15.1M12.9 10H14.8M12.9 8.6V11.5L15.1 11.5"
        stroke="#141519"
        strokeWidth="1.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="6.2" cy="10" r="1" fill="#E4F774" fillOpacity="0.7" />
      <circle cx="21.8" cy="10" r="1" fill="#E4F774" fillOpacity="0.7" />
    </svg>
  );
}

export function DebitCardPaymentIcon({
  className = "h-5 w-5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 28 20"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="1"
        y="2"
        width="26"
        height="16"
        rx="4"
        fill="#141519"
        stroke="#141519"
        strokeWidth="1.2"
      />
      {/* Top magnetic / accent bar */}
      <path d="M1.6 6.2H26.4" stroke="#2D3039" strokeWidth="2.2" />
      {/* Realistic Gold/Volt EMV Chip */}
      <rect
        x="4.2"
        y="8.6"
        width="5.6"
        height="4.4"
        rx="1.2"
        fill="#E4F774"
      />
      <path
        d="M6.1 8.6V13M7.9 8.6V13M4.2 10.8H9.8"
        stroke="#141519"
        strokeWidth="0.7"
      />
      {/* Contactless NFC Waves */}
      <path
        d="M21.4 8.9C22.1 9.5 22.1 10.7 21.4 11.3M22.9 7.9C24.1 9.1 24.1 11.1 22.9 12.3"
        stroke="#E4F774"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      {/* Dual interlocking debit circles + embossed digits */}
      <circle cx="19.8" cy="14.7" r="1.7" fill="#EF4444" />
      <circle cx="21.9" cy="14.7" r="1.7" fill="#F59E0B" fillOpacity="0.92" />
      <path
        d="M4.4 15.1H13.5"
        stroke="#94A3B8"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeDasharray="1.6 2"
      />
    </svg>
  );
}

export function JazzCashPaymentIcon({
  className = "h-5 w-5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 28 20"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Signature JazzCash Crimson & Warm Gold Badge */}
      <rect
        x="1"
        y="2"
        width="26"
        height="16"
        rx="4"
        fill="#B91C1C"
        stroke="#991B1B"
        strokeWidth="1.1"
      />
      <path
        d="M17 2H23C25.2091 2 27 3.79086 27 6V14C27 16.2091 25.2091 18 23 18H13L17 2Z"
        fill="#D97706"
        fillOpacity="0.38"
      />
      {/* Crisp JC Monogram */}
      <path
        d="M8.8 6.4V11.4C8.8 12.7 7.9 13.5 6.7 13.5C5.7 13.5 5 12.9 4.8 12"
        stroke="#FFFFFF"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16.6 7.5C15.9 6.7 14.9 6.4 13.9 6.4C12.1 6.4 10.9 7.8 10.9 9.9C10.9 12 12.1 13.5 13.9 13.5C15 13.5 15.9 13.1 16.6 12.3"
        stroke="#FDE047"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
      {/* Wireless mobile wallet pulse */}
      <circle cx="21.8" cy="10" r="2.6" fill="#FDE047" />
      <path
        d="M21.1 10L21.7 10.7L22.9 9.3"
        stroke="#7F1D1D"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PaymentMethodBadgeIcon({
  method,
  className = "h-5 w-5",
}: {
  method: PaymentMethod;
  className?: string;
}) {
  if (method === "Debit Card") {
    return <DebitCardPaymentIcon className={className} />;
  }
  if (method === "JazzCash") {
    return <JazzCashPaymentIcon className={className} />;
  }
  return <CashPaymentIcon className={className} />;
}

/**
 * Image 1 signature vertical capsule bar meter (OOOOOO..)
 */
export function CapsuleStockMeter({
  current,
  max,
  segments = 8,
  status = "healthy",
  size = "sm",
}: {
  current: number;
  max: number;
  segments?: number;
  status?: StockStatus;
  size?: "sm" | "lg";
}) {
  const safeMax = Math.max(1, max);
  const ratio = Math.min(1, Math.max(0, current / safeMax));
  const filledCount =
    current <= 0 ? 0 : Math.max(1, Math.round(ratio * segments));

  const barDimensions =
    size === "lg"
      ? "h-8 w-3.5 rounded-full"
      : "h-4 w-2 rounded-full";

  return (
    <div
      aria-hidden="true"
      className="inline-flex items-center gap-1"
    >
      {Array.from({ length: segments }).map((_, index) => {
        const isFilled = index < filledCount;
        let fillClass = "border border-slate-900/15 bg-transparent";
        if (isFilled) {
          if (status === "out") {
            fillClass = "bg-[var(--status-rose)]";
          } else if (status === "low") {
            fillClass = "bg-[#141519]";
          } else {
            fillClass = "bg-[#141519]";
          }
        }
        return (
          <span
            key={index}
            className={`${barDimensions} transition-all duration-200 ${fillClass}`}
          />
        );
      })}
    </div>
  );
}

/**
 * Image 2 (animmasterlib.dev/grids) inspired studio-lit pharmaceutical pack stage
 */
export function MedicineStudioVisual({
  category,
  isHighlighted = false,
  isInCart = false,
}: {
  category: MedicineCategory;
  isHighlighted?: boolean;
  isInCart?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={`med-studio-stage relative flex h-24 w-full items-center justify-center overflow-hidden rounded-[14px] border transition-transform duration-300 ${
        isInCart
          ? "border-[#141519]/20 bg-[#E4F774]/45"
          : isHighlighted
            ? "border-[#141519]/15 bg-[#ECEEE9]"
            : "border-slate-900/6 bg-[#E9ECE6]/75"
      }`}
    >
      {/* Studio radial soft spotlight */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0) 72%)",
        }}
      />

      {/* Category-specific 3D-styled Pharmaceutical Render */}
      {category === "Tablet" ? (
        <svg
          viewBox="0 0 140 72"
          className="med-studio-object relative z-10 h-16 w-32 drop-shadow-[0_8px_12px_rgba(20,21,25,0.12)] transition-transform duration-300"
          fill="none"
        >
          {/* Perspective blister pack plate */}
          <rect
            x="16"
            y="10"
            width="108"
            height="52"
            rx="11"
            fill="#FFFFFF"
            stroke="#141519"
            strokeWidth="1.5"
          />
          <rect
            x="21"
            y="15"
            width="98"
            height="42"
            rx="8"
            fill="#F4F5F2"
            stroke="#CBD5E1"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          {/* 2x4 Blister Capsules with Volt & Obsidian accents */}
          {[34, 58, 82, 106].map((cx, i) => (
            <g key={cx}>
              <rect
                x={cx - 8}
                y="21"
                width="16"
                height="11"
                rx="5.5"
                fill={i % 2 === 0 ? "#141519" : "#E4F774"}
                stroke="#141519"
                strokeWidth="1.2"
              />
              <rect
                x={cx - 8}
                y="40"
                width="16"
                height="11"
                rx="5.5"
                fill={i % 2 === 0 ? "#E4F774" : "#141519"}
                stroke="#141519"
                strokeWidth="1.2"
              />
            </g>
          ))}
        </svg>
      ) : category === "Syrup" ? (
        <svg
          viewBox="0 0 140 72"
          className="med-studio-object relative z-10 h-16 w-32 drop-shadow-[0_8px_12px_rgba(20,21,25,0.12)] transition-transform duration-300"
          fill="none"
        >
          {/* Outer Box + Amber Suspension Bottle */}
          <rect
            x="34"
            y="12"
            width="34"
            height="48"
            rx="6"
            fill="#FFFFFF"
            stroke="#141519"
            strokeWidth="1.5"
          />
          <rect x="39" y="22" width="24" height="14" rx="3" fill="#E4F774" />
          <path d="M42 44H59" stroke="#141519" strokeWidth="1.5" strokeLinecap="round" />
          {/* Bottle */}
          <rect
            x="79"
            y="10"
            width="16"
            height="8"
            rx="2.5"
            fill="#E4F774"
            stroke="#141519"
            strokeWidth="1.4"
          />
          <rect
            x="73"
            y="18"
            width="28"
            height="42"
            rx="7"
            fill="#141519"
            stroke="#141519"
            strokeWidth="1.5"
          />
          <rect
            x="77"
            y="28"
            width="20"
            height="18"
            rx="3"
            fill="#FFFFFF"
          />
          <circle cx="87" cy="37" r="4" fill="#E4F774" />
        </svg>
      ) : category === "Injection" ? (
        <svg
          viewBox="0 0 140 72"
          className="med-studio-object relative z-10 h-16 w-32 drop-shadow-[0_8px_12px_rgba(20,21,25,0.12)] transition-transform duration-300"
          fill="none"
        >
          {/* Clinical Vial + Ampoule */}
          <rect
            x="44"
            y="10"
            width="20"
            height="6"
            rx="2"
            fill="#E4F774"
            stroke="#141519"
            strokeWidth="1.4"
          />
          <rect
            x="40"
            y="16"
            width="28"
            height="44"
            rx="6"
            fill="#FFFFFF"
            stroke="#141519"
            strokeWidth="1.5"
          />
          <rect x="44" y="28" width="20" height="18" rx="3" fill="#141519" />
          <path d="M50 37H58M54 33V41" stroke="#E4F774" strokeWidth="1.6" strokeLinecap="round" />
          {/* Syringe barrel beside vial */}
          <rect
            x="82"
            y="22"
            width="14"
            height="34"
            rx="3"
            fill="#F4F5F2"
            stroke="#141519"
            strokeWidth="1.4"
          />
          <path d="M89 12V22M84 12H94" stroke="#141519" strokeWidth="1.5" strokeLinecap="round" />
          <rect x="84" y="34" width="10" height="14" rx="1.5" fill="#E4F774" />
        </svg>
      ) : category === "Drops" ? (
        <svg
          viewBox="0 0 140 72"
          className="med-studio-object relative z-10 h-16 w-32 drop-shadow-[0_8px_12px_rgba(20,21,25,0.12)] transition-transform duration-300"
          fill="none"
        >
          {/* Ophthalmic Dropper Bottle */}
          <path
            d="M66 11L74 11L77 23H63L66 11Z"
            fill="#E4F774"
            stroke="#141519"
            strokeWidth="1.4"
          />
          <rect
            x="56"
            y="23"
            width="28"
            height="37"
            rx="8"
            fill="#FFFFFF"
            stroke="#141519"
            strokeWidth="1.5"
          />
          <rect x="61" y="32" width="18" height="16" rx="4" fill="#141519" />
          <circle cx="70" cy="40" r="3.5" fill="#E4F774" />
        </svg>
      ) : category === "Cream" ? (
        <svg
          viewBox="0 0 140 72"
          className="med-studio-object relative z-10 h-16 w-32 drop-shadow-[0_8px_12px_rgba(20,21,25,0.12)] transition-transform duration-300"
          fill="none"
        >
          {/* Ointment Tube */}
          <path
            d="M28 24L96 20V52L28 48V24Z"
            fill="#FFFFFF"
            stroke="#141519"
            strokeWidth="1.5"
          />
          <rect
            x="96"
            y="29"
            width="14"
            height="14"
            rx="3"
            fill="#141519"
          />
          <rect x="44" y="27" width="36" height="18" rx="4" fill="#E4F774" />
          <path d="M24 22V50" stroke="#141519" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 140 72"
          className="med-studio-object relative z-10 h-16 w-32 drop-shadow-[0_8px_12px_rgba(20,21,25,0.12)] transition-transform duration-300"
          fill="none"
        >
          {/* Precision Luer-Lock Syringe */}
          <rect
            x="32"
            y="27"
            width="64"
            height="18"
            rx="4"
            fill="#FFFFFF"
            stroke="#141519"
            strokeWidth="1.5"
          />
          <rect
            x="48"
            y="29.5"
            width="28"
            height="13"
            rx="2.5"
            fill="#E4F774"
          />
          <path
            d="M18 36H32M18 29V43M96 36H118"
            stroke="#141519"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M44 27V32M54 27V32M64 27V32M74 27V32M84 27V32"
            stroke="#141519"
            strokeWidth="1.2"
          />
        </svg>
      )}
    </div>
  );
}
