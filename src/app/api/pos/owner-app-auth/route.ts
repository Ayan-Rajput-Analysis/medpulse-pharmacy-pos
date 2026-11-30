import { connection } from "next/server";
import { apiError, jsonNoStore } from "@/lib/server/http-helpers";
import {
  getOwnerAuthState,
  setOwnerAuthPassword,
  verifyOwnerAuthPassword,
} from "@/lib/server/owner-auth-db";

export async function GET() {
  await connection();
  const state = await getOwnerAuthState();
  return jsonNoStore({
    ok: true,
    hasCustomPassword: state.hasCustomPassword,
    passwordLength: state.password.length,
    updatedAt: state.updatedAt,
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON request body.", 400);
  }

  if (typeof body !== "object" || body === null) {
    return apiError("Request payload must be a JSON object.", 400);
  }

  const record = body as Record<string, unknown>;
  const action = typeof record.action === "string" ? record.action : "";
  const rawPassword =
    typeof record.password === "string" ? record.password.trim() : "";

  if (action === "set_password") {
    if (rawPassword.length < 4 || rawPassword.length > 32) {
      return apiError(
        "Owner password must be between 4 and 32 characters.",
        400
      );
    }
    const updated = await setOwnerAuthPassword(rawPassword);
    return jsonNoStore({
      ok: true,
      hasCustomPassword: updated.hasCustomPassword,
      updatedAt: updated.updatedAt,
    });
  }

  if (action === "verify_password") {
    if (!rawPassword) {
      return apiError("Please enter your Owner App password.", 400);
    }
    const valid = await verifyOwnerAuthPassword(rawPassword);
    if (!valid) {
      return jsonNoStore(
        {
          ok: false,
          valid: false,
          error:
            "Incorrect Owner Password. Enter the password you set when downloading the Owner App.",
        },
        { status: 401 }
      );
    }
    return jsonNoStore({
      ok: true,
      valid: true,
    });
  }

  return apiError("Unsupported action. Use set_password or verify_password.", 400);
}
