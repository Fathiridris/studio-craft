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

export type BuilderData = {
  products: ProductType[];
  categories: Category[];
  beads: Bead[];
};