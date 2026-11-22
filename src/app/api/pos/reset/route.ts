import { executeServerResetDemo } from "@/lib/server/pos-db";
import { jsonNoStore } from "@/lib/server/http-helpers";

export async function POST() {
  const snapshot = await executeServerResetDemo();
  return jsonNoStore({
    ok: true,
    snapshot,
  });
}
