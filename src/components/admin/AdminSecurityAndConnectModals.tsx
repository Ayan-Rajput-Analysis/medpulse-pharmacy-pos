"use client";

import type { ReactNode } from "react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Delete,
  ExternalLink,
  KeyRound,
  Lock,
  Monitor,
  ShieldCheck,
  Smartphone,
  Unlock,
  Wifi,
  X,
} from "lucide-react";

const LOCK_STORAGE_KEY = "medpulse_admin_locked";
const PIN_STORAGE_KEY = "medpulse_owner_pin";
const DEFAULT_OWNER_PIN = "1234";

const lockListeners = new Set<() => void>();

function notifyLockListeners() {
  for (const listener of lockListeners) {
    listener();
  }
}

function subscribeAdminLock(listener: () => void): () => void {
  lockListeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === PIN_STORAGE_KEY || e.key === LOCK_STORAGE_KEY) {
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    lockListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getLockedSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(LOCK_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getLockedServerSnapshot(): boolean {
  return false;
}

function getOwnerPinSnapshot(): string {
  if (typeof window === "undefined") return DEFAULT_OWNER_PIN;
  try {
    const stored = window.localStorage.getItem(PIN_STORAGE_KEY);
    if (stored && /^\d{4}$/.test(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage read failure
  }
  return DEFAULT_OWNER_PIN;
}

function getOwnerPinServerSnapshot(): string {
  return DEFAULT_OWNER_PIN;
}

export function lockAdminSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(LOCK_STORAGE_KEY, "1");
  } catch {
    // Ignore storage write failure
  }
  notifyLockListeners();
}

export function unlockAdminSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(LOCK_STORAGE_KEY);
  } catch {
    // Ignore storage write failure
  }
  notifyLockListeners();
}

export function updateOwnerPin(nextPin: string): boolean {
  if (!/^\d{4}$/.test(nextPin)) return false;
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(PIN_STORAGE_KEY, nextPin);
    notifyLockListeners();
    return true;
  } catch {
    return false;
  }
}

export function useAdminPinLock() {
  const isLocked = useSyncExternalStore(
    subscribeAdminLock,
    getLockedSnapshot,
    getLockedServerSnapshot
  );
  const ownerPin = useSyncExternalStore(
    subscribeAdminLock,
    getOwnerPinSnapshot,
    getOwnerPinServerSnapshot
  );

  return {
    isLocked,
    ownerPin,
    lockAdmin: lockAdminSession,
    unlockAdmin: unlockAdminSession,
    setOwnerPin: updateOwnerPin,
  };
}

export interface AdminPinLockGateProps {
  children: ReactNode;
  surfaceLabel?: string;
}

export function AdminPinLockGate({
  children,
  surfaceLabel = "Owner Admin Portal",
}: AdminPinLockGateProps) {
  const { isLocked, ownerPin, unlockAdmin } = useAdminPinLock();
  const [enteredPin, setEnteredPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);

  if (!isLocked) {
    return <>{children}</>;
  }

  const handleDigit = (digit: string) => {
    setPinError(null);
    setEnteredPin((prev) => {
      if (prev.length >= 4) return prev;
      const next = prev + digit;
      if (next.length === 4) {
        if (next === ownerPin) {
          window.setTimeout(() => {
            unlockAdmin();
            setEnteredPin("");
          }, 80);
        } else {
          window.setTimeout(() => {
            setPinError("Incorrect 4-digit PIN. Default PIN is 1234.");
            setEnteredPin("");
          }, 80);
        }
      }
      return next;
    });
  };

  const handleUnlockSubmit = () => {
    if (enteredPin === ownerPin) {
      setPinError(null);
      setEnteredPin("");
      unlockAdmin();
    } else {
      setPinError("Enter your 4-digit Owner PIN (default: 1234).");
      setEnteredPin("");
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center p-4">
      <div className="obsidian-bento-card flex w-full flex-col gap-5 rounded-[28px] border border-white/15 p-6 text-white shadow-2xl">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E4F774] text-[#141519] shadow-md">
            <Lock className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
          </div>
          <h1 className="text-[20px] font-extrabold tracking-tight text-white">
            {surfaceLabel} Locked
          </h1>
          <p className="text-[13px] font-medium text-white/75">
            Enter 4-digit Owner PIN to view or adjust store inventory.
          </p>
        </div>

        {/* 4 PIN Indicators */}
        <div
          aria-label={`Entered ${enteredPin.length} of 4 PIN digits`}
          className="flex items-center justify-center gap-3 py-1"
        >
          {[0, 1, 2, 3].map((slot) => {
            const filled = slot < enteredPin.length;
            return (
              <span
                key={slot}
                className={`flex h-12 w-12 items-center justify-center rounded-[14px] border text-[20px] font-extrabold transition-colors ${
                  filled
                    ? "border-[#E4F774] bg-[#E4F774] text-[#141519]"
                    : "border-white/20 bg-white/8 text-white/40"
                }`}
              >
                {filled ? "●" : ""}
              </span>
            );
          })}
        </div>

        {pinError ? (
          <div
            role="alert"
            className="rounded-[12px] border border-rose-400/35 bg-rose-500/20 px-3 py-2 text-center text-[12px] font-bold text-rose-200"
          >
            {pinError}
          </div>
        ) : null}

        {/* Numeric Keypad 0-9 */}
        <div className="grid grid-cols-3 gap-2.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="tactile-press flex min-h-[50px] items-center justify-center rounded-[14px] border border-white/12 bg-white/10 font-mono text-[18px] font-extrabold text-white hover:bg-[#E4F774] hover:text-[#141519]"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setEnteredPin("");
              setPinError(null);
            }}
            className="tactile-press flex min-h-[50px] items-center justify-center rounded-[14px] border border-white/12 bg-white/5 text-[12px] font-bold text-white/85 hover:bg-white/15"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => handleDigit("0")}
            className="tactile-press flex min-h-[50px] items-center justify-center rounded-[14px] border border-white/12 bg-white/10 font-mono text-[18px] font-extrabold text-white hover:bg-[#E4F774] hover:text-[#141519]"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => {
              setEnteredPin((prev) => prev.slice(0, -1));
              setPinError(null);
            }}
            aria-label="Backspace PIN digit"
            className="tactile-press flex min-h-[50px] items-center justify-center rounded-[14px] border border-white/12 bg-white/5 text-white/85 hover:bg-white/15"
          >
            <Delete className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            onClick={handleUnlockSubmit}
            className="tactile-press inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#E4F774] px-5 text-[14px] font-extrabold text-[#141519] hover:brightness-95"
          >
            <Unlock className="h-4 w-4" aria-hidden="true" />
            <span>Unlock Admin</span>
          </button>

          <Link
            href="/desktop"
            className="tactile-press inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-4 text-[12px] font-bold text-white/90 hover:bg-white/15"
          >
            <Monitor className="h-3.5 w-3.5 text-[#E4F774]" aria-hidden="true" />
            <span>Counter Staff? Go to Counter POS (/desktop)</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export interface MobileConnectDialogProps {
  open: boolean;
  onClose: () => void;
}

interface NetworkInfoPayload {
  ok?: boolean;
  lanIps?: string[];
  port?: number;
}

export function MobileConnectDialog({
  open,
  onClose,
}: MobileConnectDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerStartedOnBackdropRef = useRef(false);
  const titleId = useId();
  const [lanIps, setLanIps] = useState<string[]>([]);
  const [port, setPort] = useState<number>(3000);
  const [netFetched, setNetFetched] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const { ownerPin, setOwnerPin } = useAdminPinLock();
  const [newPinDraft, setNewPinDraft] = useState("");
  const [pinSavedNotice, setPinSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute("closedby", "any");

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      let active = true;
      const loadNetworkInfo = async () => {
        try {
          const res = await fetch("/api/pos/network-info", {
            cache: "no-store",
          });
          const data = (await res.json()) as NetworkInfoPayload;
          if (!active) return;
          if (data?.ok && Array.isArray(data.lanIps)) {
            setLanIps(data.lanIps);
          }
          if (typeof data?.port === "number") {
            setPort(data.port);
          }
        } catch {
          // Fallback to localhost when offline
        } finally {
          if (active) setNetFetched(true);
        }
      };
      void loadNetworkInfo();

      return () => {
        active = false;
      };
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const primaryLanIp = lanIps[0] ?? null;
  const mobileUrl = primaryLanIp
    ? `http://${primaryLanIp}:${port}/mobile`
    : `http://localhost:${port}/mobile`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(mobileUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Clipboard blocked in some contexts
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    pointerStartedOnBackdropRef.current = e.target === dialogRef.current;
  };

  // Fallback for browsers that do not natively support dialog closedby="any"
  const handleClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog || !dialog.open) return;

    const supportsClosedBy = "closedBy" in HTMLDialogElement.prototype;
    if (!supportsClosedBy && e.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      const clickedOutsideBox =
        e.clientY < rect.top ||
        e.clientY > rect.bottom ||
        e.clientX < rect.left ||
        e.clientX > rect.right;
      if (clickedOutsideBox || pointerStartedOnBackdropRef.current) {
        onClose();
      }
    } else if (pointerStartedOnBackdropRef.current && e.target === dialog) {
      onClose();
    }
    pointerStartedOnBackdropRef.current = false;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onClose={() => {
        if (open) onClose();
      }}
      className="medpulse-dialog w-full max-w-[520px]"
    >
      {open ? (
        <div className="glass-panel flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-[var(--radius-xl)]">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-900/8 px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#141519] text-[#E4F774]">
                <Wifi className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id={titleId}
                  className="text-[17px] font-extrabold text-[#141519]"
                >
                  Connect Store Owner Phone (/mobile PWA)
                </h2>
                <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                  Real-time Wi-Fi link synced directly with Counter Desktop PC
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close phone connection dialog"
              className="tactile-press flex h-10 w-10 items-center justify-center rounded-full border border-slate-900/10 bg-white text-[#141519] hover:bg-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col gap-4 overflow-y-auto overscroll-contain p-5">
            {/* Detected Shop Wi-Fi LAN URL Box */}
            <div className="obsidian-bento-card flex flex-col gap-3 rounded-[18px] p-4 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#E4F774]">
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {primaryLanIp
                      ? "Shop Wi-Fi Mobile App Address"
                      : !netFetched
                        ? "Detecting local Wi-Fi IP…"
                        : "Local Mobile App URL"}
                  </span>
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-white/80">
                  Port {port}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-white/15 bg-black/30 px-3.5 py-2.5">
                <code className="break-all font-mono text-[14px] font-extrabold text-[#E4F774]">
                  {mobileUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="tactile-press inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-[#E4F774] px-3 text-[12px] font-extrabold text-[#141519]"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>

              {lanIps.length > 1 ? (
                <div className="text-[11px] text-white/70">
                  Other detected adapters:{" "}
                  {lanIps.slice(1).map((ip) => `http://${ip}:${port}/mobile`).join(", ")}
                </div>
              ) : null}
            </div>

            {/* Step-by-step Instructions */}
            <div className="porcelain-card flex flex-col gap-2 rounded-[16px] p-4 text-[13px]">
              <div className="font-extrabold text-[#141519]">
                Apne Mobile Par Real App Ki Tarah Install Karne Ka Tariqa:
              </div>
              <ol className="list-inside list-decimal space-y-1.5 text-[12px] font-medium text-[var(--text-strong-muted)]">
                <li>
                  Ensure PC and Owner&apos;s Android/iPhone are connected to the{" "}
                  <strong className="text-[#141519]">same shop Wi-Fi</strong>.
                </li>
                <li>
                  Open Chrome (Android) or Safari (iPhone) and type{" "}
                  <code className="rounded bg-slate-200 px-1.5 py-0.5 font-mono font-bold text-[#141519]">
                    {mobileUrl}
                  </code>
                  .
                </li>
                <li>
                  Tap browser menu{" "}
                  <strong className="text-[#141519]">
                    &ldquo;Add to Home Screen / Install App&rdquo;
                  </strong>{" "}
                  to install <strong className="text-[#141519]">MedPulse Owner Admin</strong> icon directly on your phone.
                </li>
              </ol>
            </div>

            {/* Owner PIN Configuration */}
            <div className="porcelain-card flex flex-col gap-2.5 rounded-[16px] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#141519]">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <span>Owner Admin PIN Lock (Current: {ownerPin})</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={newPinDraft}
                  onChange={(e) => {
                    setNewPinDraft(e.target.value.replace(/\D/g, "").slice(0, 4));
                    setPinSavedNotice(null);
                  }}
                  placeholder="New 4-digit PIN"
                  aria-label="Set new 4-digit Owner Admin PIN"
                  className="min-h-[40px] w-40 rounded-[10px] border border-slate-900/15 bg-white px-3 font-mono text-[14px] font-bold tracking-widest text-[#141519] focus:border-[#141519] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!/^\d{4}$/.test(newPinDraft)}
                  onClick={() => {
                    if (setOwnerPin(newPinDraft)) {
                      setPinSavedNotice(`Owner PIN updated to ${newPinDraft}.`);
                      setNewPinDraft("");
                    }
                  }}
                  className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-[#141519] px-3.5 text-[12px] font-extrabold text-[#E4F774] disabled:opacity-45"
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save PIN</span>
                </button>
              </div>
              {pinSavedNotice ? (
                <div className="text-[12px] font-bold text-emerald-800">
                  {pinSavedNotice}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-900/8 px-5 py-3.5">
            <Link
              href="/mobile"
              onClick={onClose}
              className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#E4F774] px-4 text-[13px] font-extrabold text-[#141519] ring-1 ring-[#141519]/15"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Preview /mobile Now</span>
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="tactile-press min-h-[40px] rounded-full bg-[#141519] px-4 text-[13px] font-bold text-white"
            >
              Done
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
