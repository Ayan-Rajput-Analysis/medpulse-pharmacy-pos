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
 * Compact, high-craft category icon badge matching the user's 3 reference images:
 * - Tablet: Glossy 3D two-tone Sky-Blue Capsule + White Oval Tablets (Ref Image 2)
 * - Syrup: Realistic Amber-Brown Glass Syrup Bottle with White Cap & Clinical Label (Ref Image 3)
 * - Injection: Diagonal Medical Syringe with Mint-Green Hub, Black Rubber Stopper & Needle (Ref Image 4)
 * - Drops: Compact Ophthalmic/Ear Dropper Bottle with Falling Aqua Droplet
 * - Cream: Compact Dermatological Ointment Squeeze Tube
 * - Surgical: Compact Sterile Surgical Cross & First-Aid Pack
 *
 * Kept intentionally compact (48x48px badge) so it NEVER overlaps or hides stock numbers.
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
      className={`med-studio-stage relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border transition-transform duration-300 ${
        isInCart
          ? "border-[#141519]/25 bg-[#E4F774]/60 shadow-2xs"
          : isHighlighted
            ? "border-[#141519]/20 bg-[#ECEEE9]"
            : "border-slate-900/10 bg-[#F3F5F1]"
      }`}
    >
      {/* Subtle studio radial highlight */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0) 75%)",
        }}
      />

      {category === "Tablet" ? (
        /* Reference Image 2: Glossy 3D Blue Capsule + White Oval Tablets & Micro-Spheres */
        <svg
          viewBox="0 0 48 48"
          className="med-studio-object relative z-10 h-9 w-9 drop-shadow-[0_3px_5px_rgba(37,99,235,0.22)] transition-transform duration-300"
          fill="none"
        >
          <defs>
            <linearGradient id="tabBlueCap" x1="10" y1="36" x2="36" y2="10" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1D4ED8" />
              <stop offset="52%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#60A5FA" />
            </linearGradient>
          </defs>
          {/* Background White Oval Tablet 1 (Top-Left) */}
          <g transform="rotate(-24 14 14)">
            <rect
              x="7.5"
              y="10"
              width="13"
              height="8"
              rx="4"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="1.1"
            />
            <line x1="14" y1="10.8" x2="14" y2="17.2" stroke="#E2E8F0" strokeWidth="1" />
          </g>
          {/* Background White Oval Tablet 2 (Bottom-Right) */}
          <g transform="rotate(18 35 34)">
            <rect
              x="28.5"
              y="30"
              width="13"
              height="8"
              rx="4"
              fill="#FFFFFF"
              stroke="#CBD5E1"
              strokeWidth="1.1"
            />
            <line x1="35" y1="30.8" x2="35" y2="37.2" stroke="#E2E8F0" strokeWidth="1" />
          </g>
          {/* Micro blue granule spheres */}
          <circle cx="34" cy="12" r="1.7" fill="#3B82F6" />
          <circle cx="38.5" cy="16" r="1.3" fill="#60A5FA" />
          <circle cx="11" cy="33" r="1.6" fill="#3B82F6" />
          <circle cx="15.5" cy="38" r="1.2" fill="#60A5FA" />
          {/* Main Glossy 3D Sky-Blue Capsule (Center Diagonal) */}
          <g transform="rotate(-40 24 24)">
            <rect
              x="9"
              y="17"
              width="30"
              height="14"
              rx="7"
              fill="url(#tabBlueCap)"
              stroke="#1E3A8A"
              strokeWidth="1.2"
            />
            {/* Capsule center seam */}
            <line
              x1="24"
              y1="17.5"
              x2="24"
              y2="30.5"
              stroke="#1E40AF"
              strokeWidth="1.2"
            />
            {/* Glossy 3D specular highlight streak */}
            <rect
              x="12.5"
              y="19.5"
              width="22"
              height="3.2"
              rx="1.6"
              fill="#FFFFFF"
              fillOpacity="0.65"
            />
          </g>
        </svg>
      ) : category === "Syrup" ? (
        /* Reference Image 3: Amber-Brown Glass Syrup Bottle with Ribbed White Cap & Clinical Label */
        <svg
          viewBox="0 0 48 48"
          className="med-studio-object relative z-10 h-9 w-9 drop-shadow-[0_3px_5px_rgba(120,53,15,0.22)] transition-transform duration-300"
          fill="none"
        >
          <defs>
            <linearGradient id="amberBottle" x1="14" y1="16" x2="34" y2="42" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#B45309" />
              <stop offset="50%" stopColor="#78350F" />
              <stop offset="100%" stopColor="#451A03" />
            </linearGradient>
          </defs>
          {/* Ribbed White Screw Cap */}
          <rect
            x="18.5"
            y="5.5"
            width="11"
            height="6.5"
            rx="1.8"
            fill="#FFFFFF"
            stroke="#475569"
            strokeWidth="1.2"
          />
          <path
            d="M21 6.5V11M24 6.5V11M27 6.5V11"
            stroke="#CBD5E1"
            strokeWidth="0.9"
          />
          {/* Amber Glass Neck & Shoulders */}
          <path
            d="M19.5 12H28.5L33 18.5V39C33 41.2 31.2 43 29 43H19C16.8 43 15 41.2 15 39V18.5L19.5 12Z"
            fill="url(#amberBottle)"
            stroke="#451A03"
            strokeWidth="1.2"
          />
          {/* Left Glass Highlight Reflection */}
          <path
            d="M17.2 19.5V38.5"
            stroke="#F59E0B"
            strokeOpacity="0.55"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* White Clinical Paper Label (Acefyl Reference Style) */}
          <rect
            x="16.5"
            y="21.5"
            width="15"
            height="16.5"
            rx="1.8"
            fill="#FFFBEB"
            stroke="#D97706"
            strokeWidth="0.8"
          />
          {/* Vertical Crimson Brand Accent Bar on Left of Label */}
          <rect x="17.8" y="23" width="2" height="13.5" rx="0.8" fill="#991B1B" />
          {/* Label Typography Lines */}
          <path
            d="M21.2 25.2H29.5"
            stroke="#991B1B"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M21.2 28.5H28.5M21.2 31.5H27.2M21.2 34.2H25.5"
            stroke="#1E293B"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </svg>
      ) : category === "Injection" ? (
        /* Reference Image 4: Diagonal Clinical Syringe with Mint-Green Hub & Black Stopper */
        <svg
          viewBox="0 0 48 48"
          className="med-studio-object relative z-10 h-9 w-9 drop-shadow-[0_3px_5px_rgba(16,185,129,0.2)] transition-transform duration-300"
          fill="none"
        >
          {/* Fine Stainless Needle Tip (Top-Left) */}
          <line
            x1="7.5"
            y1="7.5"
            x2="15"
            y2="15"
            stroke="#64748B"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
          {/* Rotated Syringe Assembly (-45 deg around center) */}
          <g transform="rotate(-45 24 24)">
            {/* Mint-Green Needle Hub Cone */}
            <path
              d="M21.5 9.5H26.5L27.5 15.5H20.5L21.5 9.5Z"
              fill="#34D399"
              stroke="#059669"
              strokeWidth="1.1"
            />
            {/* Black Rubber Stopper / Collar Ring */}
            <rect
              x="18.5"
              y="15.5"
              width="11"
              height="3.8"
              rx="1.2"
              fill="#141519"
            />
            {/* Clear / Aqua-Tinted Graduated Syringe Barrel */}
            <rect
              x="19"
              y="19.3"
              width="10"
              height="18.5"
              rx="1.5"
              fill="#FFFFFF"
              stroke="#0284C7"
              strokeWidth="1.25"
            />
            {/* Inner Mint-Aqua Liquid Column */}
            <rect
              x="20.2"
              y="20.5"
              width="7.6"
              height="10.5"
              fill="#A7F3D0"
              fillOpacity="0.65"
            />
            {/* Barrel Graduation Marks */}
            <path
              d="M25.5 22.5H28.5M25.5 26H28.5M25.5 29.5H28.5M25.5 33H28.5"
              stroke="#0369A1"
              strokeWidth="1"
              strokeLinecap="round"
            />
            {/* Barrel Finger Flange Wings */}
            <rect
              x="16"
              y="37.2"
              width="16"
              height="2.2"
              rx="1"
              fill="#CBD5E1"
              stroke="#475569"
              strokeWidth="0.9"
            />
            {/* Plunger Rod & Thumb Press */}
            <rect x="22.7" y="39.4" width="2.6" height="4.5" fill="#94A3B8" />
            <rect
              x="19.5"
              y="43.5"
              width="9"
              height="2"
              rx="1"
              fill="#64748B"
            />
          </g>
        </svg>
      ) : category === "Drops" ? (
        /* Sterile Ophthalmic / Ear Dropper Bottle + Aqua Droplet */
        <svg
          viewBox="0 0 48 48"
          className="med-studio-object relative z-10 h-9 w-9 drop-shadow-[0_3px_5px_rgba(2,132,199,0.2)] transition-transform duration-300"
          fill="none"
        >
          {/* Tapered Dropper Nozzle */}
          <path
            d="M19.5 7.5H24.5L26 15.5H18L19.5 7.5Z"
            fill="#38BDF8"
            stroke="#0369A1"
            strokeWidth="1.2"
          />
          <rect
            x="16.5"
            y="15.5"
            width="11"
            height="3.2"
            rx="1"
            fill="#0284C7"
          />
          {/* White Dropper Bottle Body */}
          <rect
            x="14"
            y="18.7"
            width="16"
            height="22.5"
            rx="4.5"
            fill="#FFFFFF"
            stroke="#0F172A"
            strokeWidth="1.3"
          />
          {/* Aqua Medical Band Label */}
          <rect
            x="16.2"
            y="24.5"
            width="11.6"
            height="10.5"
            rx="2"
            fill="#E0F2FE"
            stroke="#0284C7"
            strokeWidth="1"
          />
          <circle cx="22" cy="29.7" r="2.4" fill="#0284C7" />
          {/* Glossy Falling Liquid Droplet on Right */}
          <path
            d="M36.5 14C36.5 14 41 19.5 41 22.5C41 25 39 27 36.5 27C34 27 32 25 32 22.5C32 19.5 36.5 14 36.5 14Z"
            fill="#0284C7"
            stroke="#0369A1"
            strokeWidth="1.1"
          />
          <circle cx="35.2" cy="22.2" r="1.1" fill="#FFFFFF" fillOpacity="0.8" />
        </svg>
      ) : category === "Cream" ? (
        /* Dermatological Ointment / Cream Squeeze Tube */
        <svg
          viewBox="0 0 48 48"
          className="med-studio-object relative z-10 h-9 w-9 drop-shadow-[0_3px_5px_rgba(20,21,25,0.16)] transition-transform duration-300"
          fill="none"
        >
          <g transform="rotate(-28 24 24)">
            {/* Crimped Tube Seal Base */}
            <rect
              x="6"
              y="17"
              width="3.2"
              height="14"
              rx="1"
              fill="#64748B"
            />
            {/* Ointment Tube Body */}
            <path
              d="M9.2 17.5L32.5 19.5V28.5L9.2 30.5V17.5Z"
              fill="#FFFFFF"
              stroke="#141519"
              strokeWidth="1.3"
            />
            {/* Emerald/Volt Clinical Stripe on Tube */}
            <rect
              x="14"
              y="20.5"
              width="13.5"
              height="7"
              rx="1.8"
              fill="#10B981"
            />
            <path
              d="M17.5 24H24"
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            {/* Nozzle Neck & Cap */}
            <rect
              x="32.5"
              y="21.2"
              width="3"
              height="5.6"
              fill="#CBD5E1"
              stroke="#141519"
              strokeWidth="1.1"
            />
            <rect
              x="35.5"
              y="20.2"
              width="6"
              height="7.6"
              rx="1.6"
              fill="#141519"
            />
          </g>
        </svg>
      ) : (
        /* Surgical / First-Aid / Sterile Supplies Icon */
        <svg
          viewBox="0 0 48 48"
          className="med-studio-object relative z-10 h-9 w-9 drop-shadow-[0_3px_5px_rgba(220,38,38,0.18)] transition-transform duration-300"
          fill="none"
        >
          {/* Sterile Medical Kit / Pack Rounded Square */}
          <rect
            x="9"
            y="11"
            width="30"
            height="26"
            rx="6"
            fill="#FFFFFF"
            stroke="#141519"
            strokeWidth="1.4"
          />
          {/* Top Handle */}
          <path
            d="M19 11V8.5C19 7.4 19.9 6.5 21 6.5H27C28.1 6.5 29 7.4 29 8.5V11"
            stroke="#141519"
            strokeWidth="1.4"
          />
          {/* Crisp Red Medical Cross */}
          <path
            d="M22 17.5H26V22H30.5V26H26V30.5H22V26H17.5V22H22V17.5Z"
            fill="#EF4444"
            stroke="#B91C1C"
            strokeWidth="0.8"
          />
        </svg>
      )}
    </div>
  );
}
