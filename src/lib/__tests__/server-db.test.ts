import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  BillCheckoutRequestSchema,
  MedicineUpsertRequestSchema,
  RestockRequestSchema,
} from "@/lib/pos-validation";
import {
  executeServerPassBill,
  executeServerRemoveMedicine,
  executeServerResetDemo,
  executeServerRestockMedicine,
  executeServerReturnBill,
  executeServerUpsertMedicine,
  getPosDbSnapshot,
} from "@/lib/server/pos-db";

async function withTempDb(run: () => Promise<void>) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "medpulse-db-"));
  const dbPath = path.join(tmpDir, "medpulse-test-db.json");
  const prev = process.env.MEDPULSE_DB_PATH;
  process.env.MEDPULSE_DB_PATH = dbPath;
  globalThis.__medpulseDbGlobal = undefined;

  try {
    await run();
  } finally {
    globalThis.__medpulseDbGlobal = undefined;
    if (prev === undefined) {
      delete process.env.MEDPULSE_DB_PATH;
    } else {
      process.env.MEDPULSE_DB_PATH = prev;
    }
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

test("Zod schemas validate API boundaries strictly", () => {
  assert.equal(BillCheckoutRequestSchema.safeParse({ items: [] }).success, false);
  assert.equal(
    BillCheckoutRequestSchema.safeParse({
      items: [
        {
          medicineId: "med-brufen-400",
          unitType: "LOOSE",
          packQuantity: 2,
          discountPercent: 10,
          manualDiscountOverride: false,
        },
      ],
      presetDiscountRate: 10,
      paymentMethod: "Cash",
      discountLabel: "10% Eligible",
    }).success,
    true
  );

  assert.equal(
    RestockRequestSchema.safeParse({ deltaBaseUnits: 0 }).success,
    false
  );
  assert.equal(
    RestockRequestSchema.safeParse({ deltaBaseUnits: 2.5 }).success,
    false
  );
  assert.equal(
    MedicineUpsertRequestSchema.safeParse({
      name: "",
      genericName: "Test",
      category: "Tablet",
      unitsPerStrip: 10,
      stripsPerBox: 10,
      unitPrice: 5,
      isDiscountEligible: true,
      stockQuantity: 20,
      minStockThreshold: 5,
    }).success,
    false
  );
});

test("Server DB seeds cleanly, enforces authoritative pricing/eligibility, and handles atomic stock deduction & conflicts", async () => {
  await withTempDb(async () => {
    const initial = await getPosDbSnapshot();
    const brufen = initial.medicines.find((m) => m.id === "med-brufen-400");
    assert.ok(brufen);
    assert.equal(brufen.stockQuantity, 10);

    // Client tries passing non-discountable syringe with 10% preset -> server must force 0% on Syringe while applying 10% on Brufen!
    const billRes = await executeServerPassBill({
      items: [
        {
          medicineId: "med-brufen-400",
          unitType: "LOOSE",
          packQuantity: 2,
          discountPercent: 99, // untrusted since manualDiscountOverride is false
          manualDiscountOverride: false,
        },
        {
          medicineId: "med-syringe-5cc",
          unitType: "LOOSE",
          packQuantity: 1,
          discountPercent: 50, // untrusted since manualDiscountOverride is false
          manualDiscountOverride: false,
        },
      ],
      presetDiscountRate: 10,
      paymentMethod: "Cash",
      discountLabel: "10% Eligible",
    });

    assert.equal(billRes.ok, true);
    if (!billRes.ok) return;

    assert.equal(billRes.sale.items[0]?.discountPercent, 10);
    assert.equal(billRes.sale.items[0]?.netTotal, 12.6);
    assert.equal(billRes.sale.items[1]?.discountPercent, 0);
    assert.equal(billRes.sale.items[1]?.netTotal, 25);
    assert.equal(billRes.sale.totalAmount, 37.6);

    const updatedBrufen = billRes.snapshot.medicines.find(
      (m) => m.id === "med-brufen-400"
    );
    assert.equal(updatedBrufen?.stockQuantity, 8);

    // Attempting to sell 9 more Brufen when 8 remain must reject with 409 conflict without mutating stock
    const conflict = await executeServerPassBill({
      items: [
        {
          medicineId: "med-brufen-400",
          unitType: "LOOSE",
          packQuantity: 9,
          discountPercent: 0,
          manualDiscountOverride: false,
        },
      ],
      presetDiscountRate: 0,
      paymentMethod: "Cash",
      discountLabel: "No Discount (0%)",
    });
    assert.equal(conflict.ok, false);
    if (!conflict.ok) {
      assert.equal(conflict.status, 409);
    }

    // Concurrent checkouts for 5 + 5 units (when 8 left) serialize cleanly: first succeeds (3 left), second rejects cleanly!
    const [r1, r2] = await Promise.all([
      executeServerPassBill({
        items: [
          {
            medicineId: "med-brufen-400",
            unitType: "LOOSE",
            packQuantity: 5,
            discountPercent: 0,
            manualDiscountOverride: false,
          },
        ],
        presetDiscountRate: 0,
        paymentMethod: "Debit Card",
        discountLabel: "No Discount (0%)",
      }),
      executeServerPassBill({
        items: [
          {
            medicineId: "med-brufen-400",
            unitType: "LOOSE",
            packQuantity: 5,
            discountPercent: 0,
            manualDiscountOverride: false,
          },
        ],
        presetDiscountRate: 0,
        paymentMethod: "JazzCash",
        discountLabel: "No Discount (0%)",
      }),
    ]);

    assert.equal([r1.ok, r2.ok].filter(Boolean).length, 1);

    // Restock (+) and Minus (-) + Bill Return (Wapsi) + CRUD + Reset roundtrip
    const restock = await executeServerRestockMedicine("med-brufen-400", 7);
    assert.equal(restock.ok, true);
    if (restock.ok) {
      assert.equal(restock.updatedMedicine.stockQuantity, 10);
    }

    const minusStock = await executeServerRestockMedicine("med-brufen-400", -2);
    assert.equal(minusStock.ok, true);
    if (minusStock.ok) {
      assert.equal(minusStock.updatedMedicine.stockQuantity, 8);
    }

    // Return the first bill (which sold 2 Brufen & 1 Syringe) -> Brufen stock must restore from 8 back to 10!
    const returnRes = await executeServerReturnBill(billRes.sale.id);
    assert.equal(returnRes.ok, true);
    if (returnRes.ok) {
      assert.equal(returnRes.returnedSale.status, "RETURNED");
      assert.equal(returnRes.totalUnitsRestored, 3);
      const restoredBrufen = returnRes.snapshot.medicines.find(
        (m) => m.id === "med-brufen-400"
      );
      assert.equal(restoredBrufen?.stockQuantity, 10);
    }

    const created = await executeServerUpsertMedicine({
      name: "Calpol 120ml",
      genericName: "Paracetamol",
      category: "Syrup",
      unitsPerStrip: 1,
      stripsPerBox: 12,
      unitPrice: 120,
      isDiscountEligible: true,
      stockQuantity: 15,
      minStockThreshold: 5,
    });
    assert.equal(created.ok, true);
    if (created.ok) {
      const removed = await executeServerRemoveMedicine(created.medicine.id);
      assert.equal(removed.ok, true);
    }

    const reset = await executeServerResetDemo();
    const brufenReset = reset.medicines.find((m) => m.id === "med-brufen-400");
    assert.equal(brufenReset?.stockQuantity, 10);
    assert.equal(reset.sales.length, 2);
  });
});
