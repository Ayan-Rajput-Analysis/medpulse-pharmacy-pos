export type MedicineCategory =
  | 'Tablet'
  | 'Syrup'
  | 'Injection'
  | 'Drops'
  | 'Cream'
  | 'Surgical';

export type SoldUnitType = 'LOOSE' | 'STRIP' | 'BOX';

export type PaymentMethod = 'Cash' | 'Debit Card' | 'JazzCash';

export interface Medicine {
  id: string;
  name: string;
  genericName: string;
  category: MedicineCategory;
  unitsPerStrip: number;
  stripsPerBox: number;
  unitPrice: number; // Price per 1 base unit (1 tablet / 1 bottle / 1 vial)
  isDiscountEligible: boolean;
  stockQuantity: number; // Integer base units (tablets / bottles / vials)
  minStockThreshold: number;
  isActive: boolean;
  updatedAt: string;
}

export interface CartItem {
  lineId: string;
  medicineId: string;
  medicineName: string;
  genericName: string;
  category: MedicineCategory;
  unitType: SoldUnitType;
  packQuantity: number;
  unitsMultiplier: number;
  baseUnitsCount: number;
  unitPrice: number; // Base unit price
  lineUnitPrice: number; // Price per chosen unit (unitPrice * unitsMultiplier)
  unitsPerStrip?: number; // Base units per Patta/Strip for accurate Loose label display
  isDiscountEligible: boolean;
  discountPercent: number;
  manualDiscountOverride: boolean;
}

export interface SaleItemRecord {
  medicineId: string;
  medicineName: string;
  soldUnitType: SoldUnitType;
  packQuantitySold: number;
  baseUnitsDeducted: number;
  unitPrice: number;
  discountPercent: number;
  grossTotal: number;
  discountAmount: number;
  netTotal: number;
}

export type SaleStatus = 'COMPLETED' | 'RETURNED';

export interface SaleRecord {
  id: string;
  invoiceNumber: string;
  items: SaleItemRecord[];
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  discountLabel: string;
  createdAt: string;
  status?: SaleStatus;
  returnedAt?: string;
}

export type ActiveTab = 'pos' | 'inventory' | 'bills';
export type DiscountPreset = '0' | '10' | '12' | 'custom';
