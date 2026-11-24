import { z } from "zod";
import type { MedicineCategory, PaymentMethod, SoldUnitType } from "@/types/pos";

export const MEDICINE_CATEGORY_VALUES = [
  "Tablet",
  "Syrup",
  "Injection",
  "Drops",
  "Cream",
  "Surgical",
] as const satisfies readonly MedicineCategory[];

export const SOLD_UNIT_VALUES = [
  "LOOSE",
  "STRIP",
  "BOX",
] as const satisfies readonly SoldUnitType[];

export const PAYMENT_METHOD_VALUES = [
  "Cash",
  "Debit Card",
  "JazzCash",
] as const satisfies readonly PaymentMethod[];

const PaymentMethodInputSchema = z
  .enum(["Cash", "Debit Card", "JazzCash", "Card", "JazzCash / EasyPaisa"])
  .transform((val): PaymentMethod => {
    if (val === "Card") return "Debit Card";
    if (val === "JazzCash / EasyPaisa") return "JazzCash";
    return val;
  });

export const BillLineInputSchema = z.object({
  medicineId: z.string().trim().min(1, "Medicine ID is required.").max(100),
  unitType: z.enum(SOLD_UNIT_VALUES),
  packQuantity: z.number().int().min(1, "Quantity must be at least 1.").max(100_000),
  discountPercent: z.number().finite().min(0).max(100).default(0),
  manualDiscountOverride: z.boolean().default(false),
});

export const BillCheckoutRequestSchema = z.object({
  items: z
    .array(BillLineInputSchema)
    .min(1, "Add at least one medicine before passing a bill.")
    .max(200, "Bill line limit exceeded."),
  presetDiscountRate: z.number().finite().min(0).max(100).default(0),
  paymentMethod: PaymentMethodInputSchema,
  discountLabel: z.string().trim().min(1).max(80).default("Standard"),
});

export const MedicineUpsertRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Medicine name is required.")
    .max(80, "Medicine name must be 80 characters or fewer."),
  genericName: z
    .string()
    .trim()
    .min(1, "Generic / salt name is required.")
    .max(120, "Generic name must be 120 characters or fewer."),
  category: z.enum(MEDICINE_CATEGORY_VALUES),
  unitsPerStrip: z
    .number()
    .int("Units per Tablet Pack must be a whole number.")
    .min(1, "Units per Tablet Pack must be at least 1.")
    .max(1000, "Units per Tablet Pack cannot exceed 1,000."),
  stripsPerBox: z
    .number()
    .int("Packs per Full Box must be a whole number.")
    .min(1, "Packs per Full Box must be at least 1.")
    .max(1000, "Packs per Full Box cannot exceed 1,000."),
  unitPrice: z
    .number()
    .finite("Base unit price must be valid.")
    .min(0.01, "Base unit price must be greater than Rs. 0.")
    .max(1_000_000, "Base unit price exceeds allowed maximum."),
  isDiscountEligible: z.boolean(),
  stockQuantity: z
    .number()
    .int("Stock quantity must be a whole number of base units.")
    .min(0, "Stock quantity cannot be negative.")
    .max(1_000_000, "Stock quantity exceeds allowed maximum."),
  minStockThreshold: z
    .number()
    .int("Low-stock alert threshold must be a whole number.")
    .min(0, "Low-stock alert threshold cannot be negative.")
    .max(100_000, "Threshold cannot exceed 100,000."),
});

export const RestockRequestSchema = z.object({
  deltaBaseUnits: z
    .number()
    .int("Stock adjustment quantity must be a whole number.")
    .min(-1_000_000, "Stock deduction cannot exceed 1,000,000 units.")
    .max(1_000_000, "Stock addition cannot exceed 1,000,000 units.")
    .refine(
      (val) => val !== 0,
      "Stock adjustment quantity must be non-zero (+ to add, - to minus)."
    ),
});

export type BillLineInput = z.infer<typeof BillLineInputSchema>;
export type BillCheckoutRequest = z.infer<typeof BillCheckoutRequestSchema>;
export type MedicineUpsertRequest = z.infer<typeof MedicineUpsertRequestSchema>;
export type RestockRequest = z.infer<typeof RestockRequestSchema>;

export function getFirstZodErrorMessage(error: z.ZodError): string {
  const first = error.issues[0];
  return first?.message || "Invalid request payload.";
}
