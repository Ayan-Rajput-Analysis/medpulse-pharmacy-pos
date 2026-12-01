import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

export interface OwnerAuthState {
  password: string;
  hasCustomPassword: boolean;
  updatedAt: string;
}

const DEFAULT_OWNER_PASSWORD = "1234";

declare global {
  var __medpulseOwnerAuthGlobal: OwnerAuthState | undefined;
}

function getAuthFilePath(): string {
  const override = process.env.MEDPULSE_OWNER_AUTH_PATH?.trim();
  if (override) return path.resolve(override);
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "medpulse-data", "medpulse-owner-auth.json");
  }
  return path.join(process.cwd(), "data", "medpulse-owner-auth.json");
}

export async function getOwnerAuthState(): Promise<OwnerAuthState> {
  if (globalThis.__medpulseOwnerAuthGlobal) {
    return globalThis.__medpulseOwnerAuthGlobal;
  }

  const filePath = getAuthFilePath();
  try {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<OwnerAuthState>;
    if (
      typeof parsed.password === "string" &&
      parsed.password.trim().length >= 4
    ) {
      const state: OwnerAuthState = {
        password: parsed.password.trim(),
        hasCustomPassword: Boolean(parsed.hasCustomPassword),
        updatedAt:
          typeof parsed.updatedAt === "string"
            ? parsed.updatedAt
            : new Date().toISOString(),
      };
      globalThis.__medpulseOwnerAuthGlobal = state;
      return state;
    }
  } catch {
    // Fallback to default state below
  }

  const fallback: OwnerAuthState = {
    password: DEFAULT_OWNER_PASSWORD,
    hasCustomPassword: false,
    updatedAt: new Date().toISOString(),
  };
  globalThis.__medpulseOwnerAuthGlobal = fallback;
  return fallback;
}

export async function setOwnerAuthPassword(
  nextPassword: string
): Promise<OwnerAuthState> {
  const clean = nextPassword.trim();
  const state: OwnerAuthState = {
    password: clean,
    hasCustomPassword: true,
    updatedAt: new Date().toISOString(),
  };
  globalThis.__medpulseOwnerAuthGlobal = state;

  const filePath = getAuthFilePath();
  try {
    await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(filePath), {
      recursive: true,
    });
    await fs.writeFile(
      /*turbopackIgnore: true*/ filePath,
      JSON.stringify(state, null, 2),
      "utf8"
    );
  } catch {
    // On read-only serverless filesystems (e.g. Vercel), keep authoritative in-memory state
  }

  return state;
}

export async function verifyOwnerAuthPassword(
  candidate: string
): Promise<boolean> {
  const state = await getOwnerAuthState();
  return candidate.trim() === state.password;
}
