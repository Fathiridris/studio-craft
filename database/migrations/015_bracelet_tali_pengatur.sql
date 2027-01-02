-- "Simpul Pengatur" menjadi katalog "Tali Pengatur": warna sama dengan
-- Tali 1, Tali 2, dan Tali Kombinasi. Jalankan setelah 014. Aman diulang.
BEGIN;

UPDATE materials SET name = 'Tali Pengatur', updated_at = now()
 WHERE slug = 'simpul-pengatur';

UPDATE material_variants
   SET variant_name = 'Pengatur ' || lower(color_name)
 WHERE code ~ '^SP-(KECIL|BESAR)-';

INSERT INTO material_variants
  (material_id, code, variant_name, image_url, price, price_configured, stock_qty)
SELECT m.id, 'PK-' || lpad(n::text, 2, '0'), 'Pengatur kombinasi ' || n,
       '/images/materials/gelang/kombinasi-' || lpad(n::text, 2, '0') || '.png',
       0, false, 15
  FROM materials m, generate_series(1, 12) AS n
 WHERE m.slug = 'simpul-pengatur'
ON CONFLICT (code) DO UPDATE SET is_active = true;

INSERT INTO component_options (component_id, variant_id, sort_order)
SELECT pc.id, mv.id, 7 + substring(mv.code from 4)::integer
  FROM product_components pc
  JOIN product_types pt ON pt.id = pc.product_type_id AND pt.code = 'bracelet'
  JOIN material_variants mv ON mv.code ~ '^PK-[0-9]{2}$'
 WHERE pc.component_key = 'cord_stopper'
ON CONFLICT (component_id, variant_id) DO UPDATE SET is_active = true;

UPDATE product_components pc SET name = 'Tali Pengatur', is_active = true
  FROM product_types pt
 WHERE pt.id = pc.product_type_id AND pt.code = 'bracelet' AND pc.component_key = 'cord_stopper';

INSERT INTO material_categories (name, slug, sort_order)
VALUES ('Tali Pengatur', 'tali-pengatur', 4)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO material_category_map (material_id, category_id)
SELECT m.id, c.id FROM materials m, material_categories c
 WHERE m.slug = 'simpul-pengatur' AND c.slug = 'tali-pengatur'
ON CONFLICT DO NOTHING;

COMMIT;
