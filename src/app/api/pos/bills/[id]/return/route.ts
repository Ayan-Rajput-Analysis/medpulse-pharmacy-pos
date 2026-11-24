import { NextResponse } from "next/server";
import { executeServerReturnBill } from "@/lib/server/pos-db";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || !id.trim()) {
    return NextResponse.json(
      { ok: false, error: "Bill ID is required." },
      { status: 400 }
    );
  }

  const outcome = await executeServerReturnBill(id.trim());
  if (!outcome.ok) {
    return NextResponse.json(
      { ok: false, error: outcome.error },
      { status: outcome.status }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      snapshot: outcome.snapshot,
      sale: outcome.returnedSale,
      totalUnitsRestored: outcome.totalUnitsRestored,
    },
    { status: 200 }
  );
}
