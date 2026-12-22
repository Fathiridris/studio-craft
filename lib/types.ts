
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

export type Category = {
  id: string;
  name: string;
  slug: string;
};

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

export type Material = {
  id: string;
  name: string;
  inventory_mode: "piece" | "unit_length";
  pricing_mode: "per_piece" | "per_cm";
  category_ids: string[];
};

export type MaterialCategory = {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
};

export type MaterialVariant = {
  id: string;
  material_id: string;
  material_name: string;
  variant_name: string;
  color_name: string | null;
  color_hex: string | null;
  width_mm: number | null;
  price: number;
  stock_qty: number;
  image_url: string | null;
};

export type ProductComponent = {
  id: string;
  product_type_id: string;
  component_key: string;
  name: string;
  selection_mode: "customer_choice" | "automatic_selectable" | "automatic_fixed";
  is_required: boolean;
  min_selected: number;
  max_selected: number;
  default_quantity: number;
  options: {
    id: string;
    component_id: string;
    variant_id: string;
    is_default: boolean;
  }[];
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
  materialCategories: MaterialCategory[];
  materials: Material[];
  materialVariants: MaterialVariant[];
  components: ProductComponent[];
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
    quantity: number;
    lengthCm: number | null;
    isAutomatic: boolean;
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
