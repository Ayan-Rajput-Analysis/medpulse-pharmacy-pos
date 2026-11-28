import { apiError, jsonNoStore } from "@/lib/server/http-helpers";
import { executeServerReturnBill } from "@/lib/server/pos-db";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !id.trim()) {
    return apiError("Bill ID is required.", 400);
  }

  const outcome = await executeServerReturnBill(id.trim());
  if (!outcome.ok) {
    return apiError(outcome.error, outcome.status);
  }

  return jsonNoStore(
    {
      ok: true,
      snapshot: outcome.snapshot,
      sale: outcome.returnedSale,
      totalUnitsRestored: outcome.totalUnitsRestored,
    },
    200
  );
}
