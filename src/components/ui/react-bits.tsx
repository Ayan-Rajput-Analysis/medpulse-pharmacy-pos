"use client";

import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";
import { formatRs } from "@/lib/pos-engine";

export interface CountUpNumberProps {
  value: number;
  className?: string;
}

/**
 * React Bits inspired CountUp primitive (GPU-friendly rAF spring/easing animation
 * that updates the text node directly to avoid per-frame React re-renders and
 * honors prefers-reduced-motion).
 */
export function CountUpNumber({ value, className = "" }: CountUpNumberProps) {
  const prefersReducedMotion = useReducedMotion();
  const nodeRef = useRef<HTMLSpanElement>(null);
  const prevValueRef = useRef<number>(value);

  useEffect(() => {
    const node = nodeRef.current;
    if (!node) return;

    const from = prevValueRef.current;
    prevValueRef.current = value;

    if (prefersReducedMotion || from === value) {
      node.textContent = Math.round(value).toLocaleString("en-PK");
      return;
    }

    const controls = animate(from, value, {
      duration: 0.45,
      ease: [0.23, 1, 0.32, 1],
      onUpdate(latest) {
        node.textContent = Math.round(latest).toLocaleString("en-PK");
      },
      onComplete() {
        node.textContent = Math.round(value).toLocaleString("en-PK");
      },
    });

    return () => controls.stop();
  }, [value, prefersReducedMotion]);

  return (
    <span ref={nodeRef} className={`tabular-nums ${className}`}>
      {Math.round(value).toLocaleString("en-PK")}
    </span>
  );
}

export interface CountUpCurrencyProps {
  amount: number;
  className?: string;
}

/**
 * React Bits CountUp tuned for Pakistani Rupee (Rs.) currency KPIs.
 */
export function CountUpCurrency({
  amount,
  className = "",
}: CountUpCurrencyProps) {
  const prefersReducedMotion = useReducedMotion();
  const nodeRef = useRef<HTMLSpanElement>(null);
  const prevAmountRef = useRef<number>(amount);

  useEffect(() => {
    const node = nodeRef.current;
    if (!node) return;

    const from = prevAmountRef.current;
    prevAmountRef.current = amount;

    if (prefersReducedMotion || from === amount) {
      node.textContent = formatRs(amount);
      return;
    }

    const controls = animate(from, amount, {
      duration: 0.5,
      ease: [0.23, 1, 0.32, 1],
      onUpdate(latest) {
        node.textContent = formatRs(latest);
      },
      onComplete() {
        node.textContent = formatRs(amount);
      },
    });

    return () => controls.stop();
  }, [amount, prefersReducedMotion]);

  return (
    <span ref={nodeRef} className={`tabular-nums ${className}`}>
      {formatRs(amount)}
    </span>
  );
}

export interface SpotlightCardProps extends ComponentPropsWithoutRef<"div"> {
  children: ReactNode;
  spotlightColor?: string;
}

/**
 * React Bits SpotlightCard — updates CSS custom properties on pointermove
 * for zero-re-render radial surface illumination without breaking card depth.
 */
export function SpotlightCard({
  children,
  className = "",
  spotlightColor = "rgba(228, 247, 116, 0.24)",
  onPointerMove,
  ...rest
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(event);
    if (prefersReducedMotion) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      className={`group relative overflow-hidden ${className}`}
      {...rest}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 motion-reduce:hidden"
        style={{
          background: `radial-gradient(360px circle at var(--spot-x, 50%) var(--spot-y, 50%), ${spotlightColor}, transparent 68%)`,
        }}
      />
      <div className="relative z-10 flex h-full w-full flex-col justify-between gap-[inherit]">
        {children}
      </div>
    </div>
  );
}

export interface LivePulseBadgeProps {
  status: "live" | "connecting" | "offline";
  label: string;
  className?: string;
}

/**
 * React Bits style animated status badge with composable ping ring + accessible label.
 */
export function LivePulseBadge({
  status,
  label,
  className = "",
}: LivePulseBadgeProps) {
  const isLive = status === "live";
  const isConnecting = status === "connecting";

  const dotBg = isLive
    ? "bg-[#16A34A]"
    : isConnecting
      ? "bg-sky-500"
      : "bg-[var(--status-amber)]";

  const ringBg = isLive
    ? "bg-[#16A34A]/60"
    : isConnecting
      ? "bg-sky-400/60"
      : "bg-amber-400/50";

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border border-slate-900/10 bg-white/90 px-2.5 py-0.5 text-[12px] font-semibold text-[#141519] shadow-2xs ${className}`}
    >
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
        {isLive || isConnecting ? (
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full motion-reduce:hidden ${ringBg}`}
          />
        ) : null}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full ${dotBg}`}
        />
      </span>
      <span>{label}</span>
    </span>
  );
}
