import {
  getFirstZodErrorMessage,
  MedicineUpsertRequestSchema,
} from "@/lib/pos-validation";
import { apiError, jsonNoStore, parseJsonBody } from "@/lib/server/http-helpers";
import {
  executeServerRemoveMedicine,
  executeServerUpsertMedicine,
} from "@/lib/server/pos-db";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !id.trim()) {
    return apiError("Medicine ID is required.", 400);
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = MedicineUpsertRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return apiError(getFirstZodErrorMessage(parsed.error), 400);
  }

  const outcome = await executeServerUpsertMedicine(parsed.data, id.trim());
  if (!outcome.ok) {
    return apiError(outcome.error, outcome.status);
  }

  return jsonNoStore({
    ok: true,
    snapshot: outcome.snapshot,
    medicine: outcome.medicine,
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !id.trim()) {
    return apiError("Medicine ID is required.", 400);
  }

  const outcome = await executeServerRemoveMedicine(id.trim());
  if (!outcome.ok) {
    return apiError(outcome.error, outcome.status);
  }

  return jsonNoStore({
    ok: true,
    snapshot: outcome.snapshot,
  });
}
