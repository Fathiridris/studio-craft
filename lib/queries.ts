import { pool } from "@/lib/db";
import type { BuilderData } from "@/lib/types";

export async function getBuilderData(): Promise<BuilderData> {
  const [pt, so, bc, be] = await Promise.all([
    pool.query(
      `SELECT id, code, name, layout, base_price FROM product_types
       WHERE is_active
       ORDER BY CASE code WHEN 'bracelet' THEN 1 WHEN 'phone_strap' THEN 2 ELSE 3 END`
    ),
    pool.query(
      `SELECT id, product_type_id, label, length_mm, max_beads, price_adjustment
       FROM size_options WHERE is_active ORDER BY sort_order`
    ),
    pool.query(`SELECT id, name, slug FROM bead_categories ORDER BY sort_order`),
    pool.query(
      `SELECT id, category_id, name, label_char, color_hex, image_url, price, width_mm, stock_qty
       FROM beads WHERE is_active ORDER BY name`
    ),
  ]);

  return {
    products: pt.rows.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      layout: p.layout,
      basePrice: p.base_price,
      sizes: so.rows
        .filter((s) => s.product_type_id === p.id)
        .map((s) => ({
          id: s.id,
          label: s.label,
          lengthMm: s.length_mm,
          maxBeads: s.max_beads,
          priceAdjustment: s.price_adjustment,
        })),
    })),
    categories: bc.rows.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    beads: be.rows.map((b) => ({
      id: b.id,
      categoryId: b.category_id,
      name: b.name,
      labelChar: b.label_char,
      colorHex: b.color_hex,
      imageUrl: b.image_url,
      price: b.price,
      widthMm: Number(b.width_mm),
      stockQty: b.stock_qty,
    })),
  };
}