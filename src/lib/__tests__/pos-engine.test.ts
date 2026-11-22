import assert from "node:assert/strict";
import test from "node:test";
import { createSeedMedicines, createSeedSales } from "@/data/seed-medicines";
import {
  addMedicineToCart,
  applyDiscountPresetToCart,
  applyRestockToMedicine,
  calculateCartTotals,
  formatPackBreakdown,
  formatRs,
  generateNextInvoiceNumber,
  getAvailableUnits,
  getRemainingAvailableUnits,
  getReservedBaseUnits,
  getUnitMultiplier,
  getUnitLabel,
  passBillAtomic,
  removeMedicineFromList,
  roundCurrency,
  setCartLineDiscount,
  syncCartWithMedicines,
  updateCartLineQuantity,
  upsertMedicineInList,
} from "@/lib/pos-engine";
import {
  LocalPosRepository,
  POS_SCHEMA_VERSION,
  POS_STORAGE_KEY,
  POS_SYNC_CHANNEL,
  sanitizePosSnapshot,
  type PosStoreSnapshot,
} from "@/lib/store-repository";
import type { CartItem, Medicine } from "@/types/pos";

function findMedicine(medicines: readonly Medicine[], id: string): Medicine {
  const found = medicines.find((m) => m.id === id);
  assert.ok(found, `Expected medicine ${id} to exist`);
  return found;
}

test("seed catalog contains Brufen 400mg demo state, non-discountables, low stock, out of stock, and 2 today bills", () => {
  const medicines = createSeedMedicines();
  const brufen = findMedicine(medicines, "med-brufen-400");
  assert.equal(brufen.name, "Brufen 400mg");
  assert.equal(brufen.category, "Tablet");
  assert.equal(brufen.unitsPerStrip, 10);
  assert.equal(brufen.stripsPerBox, 25);
  assert.equal(brufen.unitPrice, 7);
  assert.equal(brufen.stockQuantity, 10);
  assert.equal(brufen.minStockThreshold, 15);
  assert.equal(brufen.isDiscountEligible, true);

  const amoxil = findMedicine(medicines, "med-amoxil-250-syrup");
  assert.equal(amoxil.stockQuantity, 8);
  assert.equal(amoxil.isDiscountEligible, true);

  const clexane = findMedicine(medicines, "med-clexane-40");
  assert.equal(clexane.stockQuantity, 0);
  assert.equal(clexane.isDiscountEligible, false);

  for (const nonDiscId of [
    "med-ceftriaxone-1g",
    "med-humulin-7030",
    "med-tobradex-drops",
    "med-syringe-5cc",
  ]) {
    assert.equal(findMedicine(medicines, nonDiscId).isDiscountEligible, false);
  }

  const refDate = new Date(2026, 10, 22, 14, 0, 0);
  const seedSales = createSeedSales(refDate);
  assert.equal(seedSales.length, 2);
  assert.equal(generateNextInvoiceNumber(seedSales, refDate), "INV-2026-0003");
});

test("unit multipliers, available units, currency formatting, and pack breakdowns", () => {
  const medicines = createSeedMedicines();
  const brufen = findMedicine(medicines, "med-brufen-400");
  const risek = findMedicine(medicines, "med-risek-40");
  const amoxil = findMedicine(medicines, "med-amoxil-250-syrup");
  const tobradex = findMedicine(medicines, "med-tobradex-drops");

  assert.deepEqual(getAvailableUnits(brufen), ["LOOSE", "STRIP", "BOX"]);
  assert.equal(getUnitMultiplier(brufen, "LOOSE"), 1);
  assert.equal(getUnitMultiplier(brufen, "STRIP"), 10);
  assert.equal(getUnitMultiplier(brufen, "BOX"), 250);

  assert.deepEqual(getAvailableUnits(risek), ["LOOSE", "STRIP"]);
  assert.deepEqual(getAvailableUnits(amoxil), ["LOOSE", "BOX"]);
  assert.deepEqual(getAvailableUnits(tobradex), ["LOOSE"]);

  assert.equal(
    formatPackBreakdown(545, brufen),
    "2 Full Box · 4 Tablet Pack · 5 Loose"
  );
  assert.equal(formatPackBreakdown(10, brufen), "1 Tablet Pack");
  assert.equal(formatPackBreakdown(8, brufen), "8 Loose");
  assert.equal(formatPackBreakdown(14, amoxil), "1 Full Box · 2 units");
  assert.equal(formatPackBreakdown(8, amoxil), "8 units");
  assert.equal(formatPackBreakdown(0, brufen), "0 units");
  assert.equal(getUnitLabel(brufen, "STRIP"), "Tablet Pack");
  assert.equal(getUnitLabel(brufen, "BOX"), "Full Box");

  assert.equal(formatRs(14), "Rs. 14");
  assert.equal(formatRs(12.6), "Rs. 12.60");
  assert.equal(formatRs(3.5), "Rs. 3.50");
  assert.equal(formatRs(1999.8), "Rs. 1,999.80");
});

test("Brufen 10 -> sell 2 Loose -> 8 remaining and split-unit cart stock guard", () => {
  const medicines = createSeedMedicines();
  const brufen = findMedicine(medicines, "med-brufen-400");
  const clexane = findMedicine(medicines, "med-clexane-40");

  // Out of stock cannot be added
  const outRes = addMedicineToCart([], clexane, "LOOSE", 10);
  assert.equal(outRes.ok, false);

  // Add 2 Loose of Brufen (10 -> 8 available)
  let cart: CartItem[] = [];
  const add1 = addMedicineToCart(cart, brufen, "LOOSE", 10);
  assert.equal(add1.ok, true);
  cart = add1.cart;

  const add2 = addMedicineToCart(cart, brufen, "LOOSE", 10);
  assert.equal(add2.ok, true);
  cart = add2.cart;

  assert.equal(getReservedBaseUnits(cart, brufen.id), 2);
  assert.equal(getRemainingAvailableUnits(brufen, cart), 8);

  // Split-unit overflow guard: 2 Loose already in cart, adding 1 Patta (10 units) must fail!
  const stripOverflow = addMedicineToCart(cart, brufen, "STRIP", 10);
  assert.equal(stripOverflow.ok, false);

  // Stepper increment above 10 total must fail while decrement to 0 removes line
  const looseLine = cart[0];
  assert.ok(looseLine);
  const incToTen = updateCartLineQuantity(cart, brufen, looseLine.lineId, 8);
  assert.equal(incToTen.ok, true);
  const incOverTen = updateCartLineQuantity(
    incToTen.cart,
    brufen,
    looseLine.lineId,
    1
  );
  assert.equal(incOverTen.ok, false);

  const removedLine = updateCartLineQuantity(cart, brufen, looseLine.lineId, -2);
  assert.equal(removedLine.ok, true);
  assert.equal(removedLine.cart.length, 0);

  // Pass bill atomically: 2 * 7 = 14 subtotal, 10% discount = 1.4, total = 12.6
  const billRes = passBillAtomic(
    medicines,
    cart,
    "Cash",
    "10% Eligible",
    "INV-2026-0003",
    new Date("2026-11-22T10:00:00.000Z")
  );
  assert.equal(billRes.ok, true);
  if (!billRes.ok) return;

  assert.equal(billRes.sale.subtotal, 14);
  assert.equal(billRes.sale.discountAmount, 1.4);
  assert.equal(billRes.sale.totalAmount, 12.6);

  const updatedBrufen = findMedicine(billRes.medicines, "med-brufen-400");
  assert.equal(updatedBrufen.stockQuantity, 8);
});

test("selective discount preset + per-row manual override + reset + atomic rollback", () => {
  const medicines = createSeedMedicines();
  const panadol = findMedicine(medicines, "med-panadol-500");
  const ceftriaxone = findMedicine(medicines, "med-ceftriaxone-1g");
  const disprin = findMedicine(medicines, "med-disprin-300");

  let cart: CartItem[] = [];
  let res = addMedicineToCart(cart, panadol, "STRIP", 10);
  assert.equal(res.ok, true);
  cart = res.cart;

  res = addMedicineToCart(cart, ceftriaxone, "LOOSE", 10);
  assert.equal(res.ok, true);
  cart = res.cart;

  res = addMedicineToCart(cart, disprin, "LOOSE", 10);
  assert.equal(res.ok, true);
  cart = res.cart;

  const disprinLine = cart.find((c) => c.medicineId === disprin.id);
  assert.ok(disprinLine);
  const incDisprin = updateCartLineQuantity(cart, disprin, disprinLine.lineId, 2);
  assert.equal(incDisprin.ok, true);
  cart = incDisprin.cart;

  // Switch preset to 12%
  cart = applyDiscountPresetToCart(cart, 12);
  const panadolLine = cart.find((c) => c.medicineId === panadol.id);
  const ceftLine = cart.find((c) => c.medicineId === ceftriaxone.id);
  assert.equal(panadolLine?.discountPercent, 12);
  assert.equal(ceftLine?.discountPercent, 0);

  // Manual row override on Panadol to 5%
  assert.ok(panadolLine);
  cart = setCartLineDiscount(cart, panadolLine.lineId, 5, true, 12);
  // Global preset change to 10% must NOT overwrite manual row override
  cart = applyDiscountPresetToCart(cart, 10);
  assert.equal(
    cart.find((c) => c.medicineId === panadol.id)?.discountPercent,
    5
  );
  assert.equal(
    cart.find((c) => c.medicineId === disprin.id)?.discountPercent,
    10
  );

  // Reset Panadol override back to global 10%
  cart = setCartLineDiscount(cart, panadolLine.lineId, 0, false, 10);
  assert.equal(
    cart.find((c) => c.medicineId === panadol.id)?.discountPercent,
    10
  );

  const totals = calculateCartTotals(cart);
  assert.equal(totals.subtotal, 410.5);
  assert.equal(totals.discountAmount, 5.05);
  assert.equal(totals.totalAmount, 405.45);

  // Atomic rollback check if a cart violates stock
  const invalidCart: CartItem[] = [
    ...cart,
    {
      ...panadolLine,
      lineId: "forced-invalid",
      medicineId: "med-brufen-400",
      medicineName: "Brufen 400mg",
      packQuantity: 11,
      unitsMultiplier: 1,
      baseUnitsCount: 11,
    },
  ];
  const failedBill = passBillAtomic(
    medicines,
    invalidCart,
    "Debit Card",
    "10% Eligible",
    "INV-2026-0003"
  );
  assert.equal(failedBill.ok, false);
});

test("inventory restock, upsert, remove, and repository sanitization", () => {
  const initial = createSeedMedicines();
  const restocked = applyRestockToMedicine(initial, "med-brufen-400", 10);
  assert.equal(restocked.ok, true);
  if (!restocked.ok) return;
  assert.equal(restocked.updatedMedicine.stockQuantity, 20);

  const addedList = upsertMedicineInList(restocked.medicines, {
    name: "Zyrtec 10mg",
    genericName: "Cetirizine",
    category: "Tablet",
    unitsPerStrip: 10,
    stripsPerBox: 3,
    unitPrice: 12,
    isDiscountEligible: true,
    stockQuantity: 30,
    minStockThreshold: 10,
  });
  assert.equal(addedList.length, initial.length + 1);
  assert.equal(addedList[0]?.name, "Zyrtec 10mg");

  const removedList = removeMedicineFromList(addedList, addedList[0].id);
  assert.equal(removedList.length, initial.length);

  assert.equal(sanitizePosSnapshot(null), null);
  assert.equal(
    sanitizePosSnapshot({ version: 999, medicines: [], sales: [] }),
    null
  );

  const valid = sanitizePosSnapshot({
    version: POS_SCHEMA_VERSION,
    medicines: initial,
    sales: createSeedSales(),
    updatedAt: "2026-11-22T12:00:00.000Z",
  });
  assert.ok(valid);
  assert.equal(valid.medicines.length, initial.length);
  assert.equal(valid.sales.length, 2);
});

test("LocalPosRepository handles corrupt localStorage recovery and BroadcastChannel cross-tab sync", () => {
  const storageMap = new Map<string, string>();
  const eventListeners = new Map<string, Set<(event: StorageEvent) => void>>();
  const channelsByName = new Map<string, Set<MockBroadcastChannel>>();

  class MockBroadcastChannel {
    readonly name: string;
    onmessage: ((event: MessageEvent<unknown>) => void) | null = null;

    constructor(name: string) {
      this.name = name;
      let set = channelsByName.get(name);
      if (!set) {
        set = new Set();
        channelsByName.set(name, set);
      }
      set.add(this);
    }

    postMessage(data: unknown): void {
      const peers = channelsByName.get(this.name);
      if (!peers) return;
      for (const peer of peers) {
        if (peer !== this && peer.onmessage) {
          peer.onmessage({ data } as MessageEvent<unknown>);
        }
      }
    }

    close(): void {
      channelsByName.get(this.name)?.delete(this);
    }
  }

  const mockWindow = {
    localStorage: {
      getItem: (key: string) => storageMap.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storageMap.set(key, value);
      },
    },
    addEventListener: (type: string, cb: (event: StorageEvent) => void) => {
      let set = eventListeners.get(type);
      if (!set) {
        set = new Set();
        eventListeners.set(type, set);
      }
      set.add(cb);
    },
    removeEventListener: (type: string, cb: (event: StorageEvent) => void) => {
      eventListeners.get(type)?.delete(cb);
    },
  };

  const originalWindow = globalThis.window;
  const originalBroadcastChannel = globalThis.BroadcastChannel;

  Object.defineProperty(globalThis, "window", {
    value: mockWindow,
    configurable: true,
  });
  Object.defineProperty(globalThis, "BroadcastChannel", {
    value: MockBroadcastChannel,
    configurable: true,
  });

  try {
    // Seed corrupt JSON and ensure load() repairs cleanly
    storageMap.set(POS_STORAGE_KEY, "{broken-json");
    const tabA = new LocalPosRepository();
    const tabB = new LocalPosRepository();

    const loadedA = tabA.load();
    assert.equal(loadedA.medicines.length, 14);
    assert.equal(loadedA.sales.length, 2);

    const receivedInTabB: PosStoreSnapshot[] = [];
    const unsubscribeB = tabB.subscribe((snapshot) => {
      receivedInTabB.push(snapshot);
    });

    const brufenUpdated = applyRestockToMedicine(
      loadedA.medicines,
      "med-brufen-400",
      10
    );
    assert.equal(brufenUpdated.ok, true);
    if (!brufenUpdated.ok) return;

    tabA.save(brufenUpdated.medicines, loadedA.sales);
    assert.equal(receivedInTabB.length, 1);
    assert.equal(
      findMedicine(receivedInTabB[0].medicines, "med-brufen-400").stockQuantity,
      20
    );
    assert.ok(channelsByName.get(POS_SYNC_CHANNEL));

    unsubscribeB();
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      Object.defineProperty(globalThis, "window", {
        value: originalWindow,
        configurable: true,
      });
    }
    if (originalBroadcastChannel === undefined) {
      delete (globalThis as Record<string, unknown>).BroadcastChannel;
    } else {
      Object.defineProperty(globalThis, "BroadcastChannel", {
        value: originalBroadcastChannel,
        configurable: true,
      });
    }
  }
});

test("regression: currency -0/rounding, Loose tablet cart label, syncCartWithMedicines, unique IDs, and snapshot dedup", () => {
  // 1. Floating-point rounding and zero normalization
  assert.equal(roundCurrency(1.005), 1.01);
  assert.equal(roundCurrency(1000.005), 1000.01);
  assert.equal(Object.is(roundCurrency(-0.001), -0), false);
  assert.equal(formatRs(-0.001), "Rs. 0");

  // 2. Loose tablet preserves unitsPerStrip so cart label displays "Loose" not "Unit"
  const medicines = createSeedMedicines();
  const brufen = findMedicine(medicines, "med-brufen-400");
  const addLoose = addMedicineToCart([], brufen, "LOOSE", 10);
  assert.equal(addLoose.ok, true);
  const looseItem = addLoose.cart[0];
  assert.ok(looseItem);
  assert.equal(looseItem.unitsPerStrip, 10);
  assert.equal(
    getUnitLabel(
      {
        unitsPerStrip: looseItem.unitsPerStrip ?? looseItem.unitsMultiplier,
        category: looseItem.category,
      },
      looseItem.unitType
    ),
    "Loose"
  );

  // 3. syncCartWithMedicines syncs price, discount eligibility, pack multiplier, and STRIP->LOOSE merge
  const panadol = findMedicine(medicines, "med-panadol-500");
  let cart: CartItem[] = addLoose.cart;
  const panadolLoose = addMedicineToCart(cart, panadol, "LOOSE", 12);
  assert.equal(panadolLoose.ok, true);
  const panadolStrip = addMedicineToCart(panadolLoose.cart, panadol, "STRIP", 12);
  assert.equal(panadolStrip.ok, true);
  cart = panadolStrip.cart;

  const editedMeds = medicines.map((m) => {
    if (m.id === brufen.id) {
      return { ...m, unitPrice: 9.5, isDiscountEligible: false };
    }
    if (m.id === panadol.id) {
      return { ...m, unitPrice: 5, unitsPerStrip: 1 };
    }
    return m;
  });

  const synced = syncCartWithMedicines(cart, editedMeds, 12);
  assert.equal(synced.length, 2);
  const syncedBrufen = synced.find((c) => c.medicineId === brufen.id);
  assert.equal(syncedBrufen?.unitPrice, 9.5);
  assert.equal(syncedBrufen?.lineUnitPrice, 9.5);
  assert.equal(syncedBrufen?.isDiscountEligible, false);
  assert.equal(syncedBrufen?.discountPercent, 0);

  const syncedPanadol = synced.find((c) => c.medicineId === panadol.id);
  assert.equal(syncedPanadol?.unitType, "LOOSE");
  assert.equal(syncedPanadol?.packQuantity, 11);
  assert.equal(syncedPanadol?.baseUnitsCount, 11);
  assert.equal(syncedPanadol?.lineUnitPrice, 5);

  // 4. Same-millisecond upsertMedicineInList generates unique IDs
  const fixedDate = new Date("2026-11-22T12:00:00.000Z");
  const once = upsertMedicineInList(
    medicines,
    {
      name: "Same Item",
      genericName: "Generic",
      category: "Tablet",
      unitsPerStrip: 10,
      stripsPerBox: 10,
      unitPrice: 10,
      isDiscountEligible: true,
      stockQuantity: 10,
      minStockThreshold: 5,
    },
    undefined,
    fixedDate
  );
  const twice = upsertMedicineInList(
    once,
    {
      name: "Same Item",
      genericName: "Generic",
      category: "Tablet",
      unitsPerStrip: 10,
      stripsPerBox: 10,
      unitPrice: 10,
      isDiscountEligible: true,
      stockQuantity: 10,
      minStockThreshold: 5,
    },
    undefined,
    fixedDate
  );
  assert.notEqual(twice[0]?.id, twice[1]?.id);

  // 5. sanitizePosSnapshot deduplicates medicines and rejects empty-items sales
  const dupSnap = sanitizePosSnapshot({
    version: POS_SCHEMA_VERSION,
    medicines: [brufen, { ...brufen, name: "Duplicate" }],
    sales: [
      {
        id: "empty-sale",
        invoiceNumber: "INV-2026-9999",
        items: [],
        subtotal: 0,
        discountAmount: 0,
        totalAmount: 0,
        paymentMethod: "Cash",
        discountLabel: "Standard",
        createdAt: "2026-11-22T12:00:00.000Z",
      },
    ],
    updatedAt: "2026-11-22T12:00:00.000Z",
  });
  assert.ok(dupSnap);
  assert.equal(dupSnap.medicines.length, 1);
  assert.equal(dupSnap.sales.length, 0);
});
