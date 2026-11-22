import {
  getFirstZodErrorMessage,
  MedicineUpsertRequestSchema,
} from "@/lib/pos-validation";
import { apiError, jsonNoStore, parseJsonBody } from "@/lib/server/http-helpers";
import { executeServerUpsertMedicine } from "@/lib/server/pos-db";

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = MedicineUpsertRequestSchema.safeParse(body.data);
  if (!parsed.success) {
    return apiError(getFirstZodErrorMessage(parsed.error), 400);
  }

  const outcome = await executeServerUpsertMedicine(parsed.data);
  if (!outcome.ok) {
    return apiError(outcome.error, outcome.status);
  }

  return jsonNoStore(
    {
      ok: true,
      snapshot: outcome.snapshot,
      medicine: outcome.medicine,
    },
    201
  );
}
