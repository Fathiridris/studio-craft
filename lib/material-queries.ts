
import { pool } from "./db";

export async function getMaterialBuilderData() {
  const [categories, materials, variants, components, options] =
    await Promise.all([
      pool.query(`
        SELECT id, name, slug, sort_order
        FROM material_categories
        WHERE is_active = true
        ORDER BY sort_order, name
      `),
      pool.query(`
        SELECT m.id, m.name, m.inventory_mode, m.pricing_mode,
               COALESCE(
                 array_agg(mc.category_id)
                 FILTER (WHERE mc.category_id IS NOT NULL),
                 '{}'
               ) AS category_ids
        FROM materials m
        LEFT JOIN material_category_map mc ON mc.material_id = m.id
        WHERE m.is_active = true
        GROUP BY m.id
        ORDER BY m.name
      `),
      pool.query(`
        SELECT v.id, v.material_id, m.name AS material_name,
               v.variant_name, v.color_name, v.color_hex,
               v.width_mm, v.price, v.stock_qty, v.image_url
        FROM material_variants v
        JOIN materials m ON m.id = v.material_id
        WHERE v.is_active = true AND m.is_active = true
          AND v.price_configured = true AND v.stock_qty > 0
        ORDER BY m.name, v.variant_name
      `),
      pool.query(`
        SELECT id, product_type_id, component_key, name,
               selection_mode, is_required, min_selected,
               max_selected, default_quantity
        FROM product_components
        WHERE is_active = true
        ORDER BY sort_order, name
      `),
      pool.query(`
        SELECT o.id, o.component_id, o.variant_id, o.is_default
        FROM component_options o
        JOIN material_variants v ON v.id = o.variant_id
        WHERE o.is_active = true AND v.is_active = true
          AND v.price_configured = true AND v.stock_qty > 0
      `),
    ]);

  return {
    materialCategories: categories.rows,
    materials: materials.rows,
    materialVariants: variants.rows,
    components: components.rows.map((c) => ({
      ...c,
      options: options.rows.filter((o) => o.component_id === c.id),
    })),
  };
}
