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
  Download,
  ExternalLink,
  Loader2,
  Lock,
  Monitor,
  ShieldCheck,
  Smartphone,
  Unlock,
  Wifi,
  X,
} from "lucide-react";

const LOCK_STORAGE_KEY = "medpulse_admin_locked";
const MOBILE_UNLOCKED_KEY = "medpulse_mobile_unlocked";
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
    if (
      e.key === PIN_STORAGE_KEY ||
      e.key === LOCK_STORAGE_KEY ||
      e.key === MOBILE_UNLOCKED_KEY
    ) {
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
    if (stored && stored.trim().length >= 4) {
      return stored.trim();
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
    window.sessionStorage.removeItem(MOBILE_UNLOCKED_KEY);
  } catch {
    // Ignore storage write failure
  }
  notifyLockListeners();
}

export function unlockAdminSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(LOCK_STORAGE_KEY);
    window.sessionStorage.setItem(MOBILE_UNLOCKED_KEY, "1");
  } catch {
    // Ignore storage write failure
  }
  notifyLockListeners();
}

export function updateOwnerPin(nextPin: string): boolean {
  const clean = nextPin.trim();
  if (clean.length < 4 || clean.length > 32) return false;
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(PIN_STORAGE_KEY, clean);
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
  const [serverRequiresMobileLogin, setServerRequiresMobileLogin] =
    useState(false);
  const [enteredPassword, setEnteredPassword] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const isMobileSurface = surfaceLabel === "Owner Mobile App";

  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    if (!isMobileSurface) return;

    let active = true;
    const checkServerPasswordGate = async () => {
      try {
        const alreadyUnlocked =
          window.sessionStorage.getItem(MOBILE_UNLOCKED_KEY) === "1";
        if (alreadyUnlocked) return;

        const res = await fetch("/api/pos/owner-app-auth", {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok?: boolean;
          hasCustomPassword?: boolean;
        };
        if (active && data?.ok && data.hasCustomPassword) {
          setServerRequiresMobileLogin(true);
        }
      } catch {
        // Offline fallback uses local lock state
      }
    };
    void checkServerPasswordGate();
    return () => {
      active = false;
    };
  }, [isMobileSurface]);

  const effectiveLocked = isLocked || (isMobileSurface && serverRequiresMobileLogin);

  if (!effectiveLocked) {
    return <>{children}</>;
  }

  const verifyAndUnlock = async (candidate: string) => {
    const clean = candidate.trim();
    if (!clean) {
      setPinError("Please enter your Owner App password.");
      return;
    }

    setIsVerifying(true);
    setPinError(null);
    try {
      const res = await fetch("/api/pos/owner-app-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_password",
          password: clean,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        valid?: boolean;
        error?: string;
      };
      if (res.ok && data.valid) {
        updateOwnerPin(clean);
        setServerRequiresMobileLogin(false);
        setEnteredPassword("");
        setIsVerifying(false);
        unlockAdmin();
        return;
      }
    } catch {
      // Fallback to local password comparison when offline
    }

    setIsVerifying(false);
    if (clean === ownerPin) {
      setServerRequiresMobileLogin(false);
      setEnteredPassword("");
      unlockAdmin();
    } else {
      setPinError(
        "Incorrect Owner Password. Enter the password set when downloading the Owner App (default: 1234)."
      );
      setEnteredPassword("");
    }
  };

  const handleDigit = (digit: string) => {
    setPinError(null);
    const next = enteredPassword + digit;
    setEnteredPassword(next);
    if (next.length === 4 && /^\d{4}$/.test(ownerPin) && next === ownerPin) {
      window.setTimeout(() => {
        void verifyAndUnlock(next);
      }, 60);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center p-4">
      <div className="obsidian-bento-card flex w-full flex-col gap-4 rounded-[28px] border border-white/15 p-6 text-white shadow-2xl">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E4F774] text-[#141519] shadow-md">
            <Lock className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
          </div>
          <h1 className="text-[20px] font-extrabold tracking-tight text-white">
            {surfaceLabel} Locked
          </h1>
          <p className="text-[13px] font-medium text-white/75">
            Enter the Owner Password you set on the Admin Portal when
            downloading the Owner App.
          </p>
        </div>

        {/* Full Alphanumeric / PIN Password Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void verifyAndUnlock(enteredPassword);
          }}
          className="flex flex-col gap-2"
        >
          <input
            type="password"
            value={enteredPassword}
            onChange={(e) => {
              setEnteredPassword(e.target.value);
              setPinError(null);
            }}
            placeholder="Type Owner Password or 4-digit PIN…"
            aria-label="Owner App Password"
            className="min-h-[48px] w-full rounded-[14px] border border-white/20 bg-white/10 px-4 text-center font-mono text-[16px] font-extrabold tracking-wider text-[#E4F774] placeholder:font-sans placeholder:text-[13px] placeholder:font-medium placeholder:tracking-normal placeholder:text-white/50 focus:border-[#E4F774] focus:outline-none"
          />
        </form>

        {pinError ? (
          <div
            role="alert"
            className="rounded-[12px] border border-rose-400/35 bg-rose-500/20 px-3 py-2 text-center text-[12px] font-bold text-rose-200"
          >
            {pinError}
          </div>
        ) : null}

        {/* Numeric Keypad 0-9 for quick tap */}
        <div className="grid grid-cols-3 gap-2">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="tactile-press flex min-h-[46px] items-center justify-center rounded-[14px] border border-white/12 bg-white/10 font-mono text-[17px] font-extrabold text-white hover:bg-[#E4F774] hover:text-[#141519]"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setEnteredPassword("");
              setPinError(null);
            }}
            className="tactile-press flex min-h-[46px] items-center justify-center rounded-[14px] border border-white/12 bg-white/5 text-[12px] font-bold text-white/85 hover:bg-white/15"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => handleDigit("0")}
            className="tactile-press flex min-h-[46px] items-center justify-center rounded-[14px] border border-white/12 bg-white/10 font-mono text-[17px] font-extrabold text-white hover:bg-[#E4F774] hover:text-[#141519]"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => {
              setEnteredPassword((prev) => prev.slice(0, -1));
              setPinError(null);
            }}
            aria-label="Backspace password character"
            className="tactile-press flex min-h-[46px] items-center justify-center rounded-[14px] border border-white/12 bg-white/5 text-white/85 hover:bg-white/15"
          >
            <Delete className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            disabled={isVerifying}
            onClick={() => void verifyAndUnlock(enteredPassword)}
            className="tactile-press inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#E4F774] px-5 text-[14px] font-extrabold text-[#141519] hover:brightness-95 disabled:opacity-50"
          >
            {isVerifying ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Unlock className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Unlock Owner App</span>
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

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function MobileConnectDialog({
  open,
  onClose,
}: MobileConnectDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerStartedOnBackdropRef = useRef(false);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const titleId = useId();

  const [lanIps, setLanIps] = useState<string[]>([]);
  const [port, setPort] = useState<number>(3000);
  const [netFetched, setNetFetched] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const { ownerPin, setOwnerPin } = useAdminPinLock();
  const [downloadPassword, setDownloadPassword] = useState("");
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      deferredPromptRef.current = event as BeforeInstallPromptEvent;
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
    };
  }, []);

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
          // Fallback to current origin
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
  const mobileOrigin =
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1"
      ? window.location.origin
      : primaryLanIp
        ? `http://${primaryLanIp}:${port}`
        : `http://localhost:${port}`;
  const mobileUrl = `${mobileOrigin}/mobile`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(mobileUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSetPasswordAndDownloadApp = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    const cleanPassword = downloadPassword.trim();
    if (cleanPassword.length < 4 || cleanPassword.length > 32) {
      setDownloadError(
        "Please enter an Owner App password (at least 4 characters or digits)."
      );
      return;
    }

    setIsDownloading(true);
    setDownloadError(null);
    setDownloadSuccess(null);

    try {
      const res = await fetch("/api/pos/owner-app-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_password",
          password: cleanPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setIsDownloading(false);
        setDownloadError(data.error ?? "Failed to save Owner password.");
        return;
      }

      setOwnerPin(cleanPassword);
      // Clear mobile unlocked flag so opening the Owner Mobile App prompts for this password
      try {
        window.sessionStorage.removeItem(MOBILE_UNLOCKED_KEY);
      } catch {
        // Ignore
      }

      // 1. Trigger native PWA / WebAPK install prompt if browser captured beforeinstallprompt
      if (deferredPromptRef.current) {
        try {
          const promptEvt = deferredPromptRef.current;
          deferredPromptRef.current = null;
          await promptEvt.prompt();
        } catch {
          // Continue with direct file download below
        }
      }

      // 2. Download the standalone MedPulse-Owner-Mobile-App package file immediately
      const downloadUrl = `/api/pos/owner-app-download?origin=${encodeURIComponent(
        mobileOrigin
      )}`;
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = "MedPulse-Owner-Mobile-App.html";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setIsDownloading(false);
      setDownloadPassword("");
      setDownloadSuccess(
        `Owner Password "${cleanPassword}" saved & MedPulse-Owner-Mobile-App file downloaded! When you open the Owner Mobile App, enter "${cleanPassword}" to unlock your live sales & stock.`
      );
    } catch {
      setIsDownloading(false);
      setDownloadError("Network error while saving Owner App password.");
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    pointerStartedOnBackdropRef.current = e.target === dialogRef.current;
  };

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
      className="medpulse-dialog w-full max-w-[560px]"
    >
      {open ? (
        <div className="glass-panel flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-[var(--radius-xl)]">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-slate-900/8 bg-[#141519] px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E4F774] text-[#141519]">
                <Download className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  id={titleId}
                  className="text-[17px] font-extrabold text-white"
                >
                  Download Owner Mobile App (APK / WebApp)
                </h2>
                <p className="text-[12px] font-medium text-white/75">
                  Set your Owner Password first — the same password will unlock
                  your mobile app.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close download owner app dialog"
              className="tactile-press flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col gap-4 overflow-y-auto overscroll-contain p-5">
            {/* STEP 1: Password-Gated Owner App Download */}
            <form
              onSubmit={(e) => void handleSetPasswordAndDownloadApp(e)}
              className="porcelain-card flex flex-col gap-3 rounded-[18px] border-2 border-[#141519] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[14px] font-extrabold text-[#141519]">
                  <ShieldCheck
                    className="h-5 w-5 text-emerald-700"
                    aria-hidden="true"
                  />
                  <span>Step 1: Set Owner Password &amp; Download App</span>
                </div>
                <span className="rounded-full bg-[#E4F774] px-2.5 py-0.5 text-[11px] font-extrabold text-[#141519]">
                  Current: {ownerPin}
                </span>
              </div>

              <p className="text-[12px] font-medium text-[var(--text-secondary)]">
                Type the password you want for your Owner Mobile App. As soon as
                you confirm, the Owner App file downloads and locks with this
                password.
              </p>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  type="password"
                  value={downloadPassword}
                  onChange={(e) => {
                    setDownloadPassword(e.target.value);
                    setDownloadError(null);
                  }}
                  placeholder="Create Owner Password (e.g. admin786 or 1234)"
                  aria-label="Create Owner App Password for download"
                  className="min-h-[44px] flex-1 rounded-[12px] border border-slate-900/20 bg-white px-3.5 font-mono text-[14px] font-bold text-[#141519] placeholder:font-sans placeholder:font-normal focus:border-[#141519] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isDownloading}
                  className="tactile-press inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-[12px] bg-[#141519] px-4 text-[13px] font-extrabold text-[#E4F774] hover:bg-[#272932] disabled:opacity-50"
                >
                  {isDownloading ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Set Password &amp; Download App</span>
                </button>
              </div>

              {downloadError ? (
                <div
                  role="alert"
                  className="rounded-[10px] bg-rose-50 px-3 py-2 text-[12px] font-bold text-rose-800"
                >
                  {downloadError}
                </div>
              ) : null}

              {downloadSuccess ? (
                <div
                  role="status"
                  className="flex flex-col gap-2 rounded-[12px] border border-[#141519]/20 bg-[#E4F774] p-3 text-[12px] font-extrabold text-[#141519]"
                >
                  <div className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{downloadSuccess}</span>
                  </div>
                  <Link
                    href="/mobile"
                    onClick={onClose}
                    className="tactile-press inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-full bg-[#141519] px-4 text-[12px] font-extrabold text-[#E4F774]"
                  >
                    <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Open Owner Mobile App Now (Test Password Login) →
                    </span>
                  </Link>
                </div>
              ) : null}
            </form>

            {/* STEP 2: Direct Mobile Install Link (Shop Wi-Fi or Vercel HTTPS) */}
            <div className="obsidian-bento-card flex flex-col gap-2.5 rounded-[18px] p-4 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#E4F774]">
                  <Wifi className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {primaryLanIp
                      ? "Step 2: Direct Mobile Install Link (Wi-Fi / Vercel)"
                      : !netFetched
                        ? "Detecting network address…"
                        : "Direct Mobile App Link"}
                  </span>
                </span>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-white/80">
                  WebAPK Ready
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-white/15 bg-black/30 px-3.5 py-2.5">
                <code className="break-all font-mono text-[13px] font-extrabold text-[#E4F774]">
                  {mobileUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="tactile-press inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full bg-[#E4F774] px-3 text-[11px] font-extrabold text-[#141519]"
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
              <p className="text-[11px] text-white/75">
                Open this link on Android Chrome (or deploy to Vercel &amp; wrap
                via PWABuilder.com for a native <code>.apk</code>). On opening,
                it asks for the Owner Password you set above.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-900/8 px-5 py-3.5">
            <Link
              href="/mobile"
              onClick={onClose}
              className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#E4F774] px-4 text-[13px] font-extrabold text-[#141519] ring-1 ring-[#141519]/15"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open /mobile App</span>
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
