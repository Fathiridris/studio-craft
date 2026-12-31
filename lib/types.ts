
export type SizeOption = {
  id: string;
  label: string;
  lengthMm: number | null;
  maxItems: number | null;
  priceAdjustment: number;
  stockLengthExtraCm: number;
};

export type ProductType = {
  id: string;
  code: string;
  name: string;
  layout: "circle" | "vertical_loop";
  basePrice: number;
  sizes: SizeOption[];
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

export type SizeComponentRule = {
  size_option_id: string;
  min_selected: number;
  max_selected: number;
  default_quantity: number;
  is_required: boolean;
};

export type ProductComponent = {
  id: string;
  product_type_id: string;
  component_key: string;
  name: string;
  selection_mode:
    | "customer_choice"
    | "automatic_selectable"
    | "automatic_fixed";
  requires_stock: boolean;
  is_required: boolean;
  min_selected: number;
  max_selected: number;
  default_quantity: number;
  sizeRules: SizeComponentRule[];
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
  productQuantity: number;
  paidAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  batchName: string;
  estimatedReadyAt: string | null;
  productName: string;
  sizeLabel: string;
  items: {
    position: number;
    name: string | null;
    materialName: string | null;
    variantName: string | null;
    colorHex: string | null;
    imageUrl: string | null;
    widthMm: number | null;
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
  productQuantity: number;
  createdAt: string;
  productName: string;
  sizeLabel: string;
  batchName: string;
  proofRejected: boolean;
  rejectReason: string | null;
};

export type FormState = { error: string } | null;
