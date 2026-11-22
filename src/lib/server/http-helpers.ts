import { NextResponse } from "next/server";

export function jsonNoStore<T>(data: T, status: number = 200): NextResponse<T> {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}

export function apiError(message: string, status: number = 400): NextResponse {
  return jsonNoStore({ ok: false, error: message }, status);
}

export async function parseJsonBody(
  request: Request
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  try {
    const data: unknown = await request.json();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: apiError("Malformed JSON request body.", 400),
    };
  }
}
