export type SizeOption = {
  id: string;
  label: string;
  lengthMm: number | null;
  maxBeads: number | null;
  priceAdjustment: number;
};

export type ProductType = {
  id: string;
  code: string;
  name: string;
  layout: "circle" | "vertical_loop";
  basePrice: number;
  sizes: SizeOption[];
};

export type Category = { id: string; name: string; slug: string };

export type Bead = {
  id: string;
  categoryId: string;
  name: string;
  labelChar: string | null;
  colorHex: string | null;
  imageUrl: string | null;
  price: number;
  widthMm: number;
  stockQty: number;
};

export type Batch = {
  id: string;
  name: string;
  closeAt: string;
  estimatedReadyAt: string | null;
};

export type BuilderData = {
  products: ProductType[];
  categories: Category[];
  beads: Bead[];
  batch: Batch | null;
};

export type OrderDetail = {
  code: string;
  status: string;
  paymentMethod: "cash" | "qris";
  totalPrice: number;
  beadCount: number;
  expiresAt: string | null;
  createdAt: string;
  batchName: string;
  estimatedReadyAt: string | null;
  productName: string;
  sizeLabel: string;
  items: {
    position: number;
    name: string | null;
    labelChar: string | null;
    colorHex: string | null;
    unitPrice: number;
  }[];
  proofRejected: boolean;
  lastRejectReason: string | null;
};

export type PaymentSettings = {
  merchantName: string;
  qrisImageUrl: string;
  instructions: string | null;
};

export type OrderSummary = {
  code: string;
  status: string;
  paymentMethod: "cash" | "qris";
  totalPrice: number;
  beadCount: number;
  createdAt: string;
  productName: string;
  sizeLabel: string;
  batchName: string;
  proofRejected: boolean;
  rejectReason: string | null;
};

export type FormState = { error: string } | null;
