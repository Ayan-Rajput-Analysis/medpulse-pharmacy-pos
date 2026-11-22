import { connection } from "next/server";
import { getPosDbSnapshot } from "@/lib/server/pos-db";
import { jsonNoStore } from "@/lib/server/http-helpers";

export async function GET() {
  await connection();
  const snapshot = await getPosDbSnapshot();
  return jsonNoStore({ ok: true, snapshot });
}
