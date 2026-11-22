import {
  getFirstZodErrorMessage,
  RestockRequestSchema,
} from "@/lib/pos-validation";
import { apiError, jsonNoStore, parseJsonBody } from "@/lib/server/http-helpers";
import { executeServerRestockMedicine } from "@/lib/server/pos-db";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !id.trim()) {
    return apiError("Medicine ID is required.", 400);
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = RestockRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return apiError(getFirstZodErrorMessage(parsed.error), 400);
  }

  const outcome = await executeServerRestockMedicine(
    id.trim(),
    parsed.data.deltaBaseUnits
  );
  if (!outcome.ok) {
    return apiError(outcome.error, outcome.status);
  }

  return jsonNoStore({
    ok: true,
    snapshot: outcome.snapshot,
    updatedMedicine: outcome.updatedMedicine,
  });
}
