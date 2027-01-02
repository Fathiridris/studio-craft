-- Keychain mengikuti desain: 1 tali, 1 anyaman, 1 charm, ring otomatis.
-- Sekaligus harga keychain 18.000 dan strap phone 16.000. Aman diulang.
BEGIN;

UPDATE product_types SET base_price = 18000 WHERE code = 'keychain';
UPDATE product_types SET base_price = 16000 WHERE code = 'phone_strap';

INSERT INTO materials (name, slug, inventory_mode, pricing_mode)
VALUES ('Tali Keychain', 'keychain-tali', 'piece', 'per_piece'),
       ('Anyaman Keychain', 'keychain-anyaman', 'piece', 'per_piece'),
       ('Charm Keychain', 'keychain-charm', 'piece', 'per_piece')
ON CONFLICT (slug) DO NOTHING;

CREATE TEMP TABLE design_variants (
  component text, code text, name text, file text, pos integer
) ON COMMIT DROP;

INSERT INTO design_variants VALUES
  ('cord', 'KT-COKELAT', 'Tali cokelat', 'tali-cokelat', 1),
  ('cord', 'KT-HIJAU', 'Tali hijau', 'tali-hijau', 2),
  ('cord', 'KT-PINK', 'Tali pink', 'tali-pink', 3),
  ('braid', 'KA-HIJAU', 'Anyaman hijau', 'anyaman-hijau', 1),
  ('braid', 'KA-COKELAT', 'Anyaman cokelat', 'anyaman-cokelat', 2),
  ('braid', 'KA-PINK', 'Anyaman pink', 'anyaman-pink', 3),
  ('braid', 'KA-HIJAU-COKELAT', 'Anyaman hijau cokelat', 'anyaman-hijau-cokelat', 4),
  ('braid', 'KA-PINK-HIJAU', 'Anyaman pink hijau', 'anyaman-pink-hijau', 5),
  ('braid', 'KA-COKELAT-PINK', 'Anyaman cokelat pink', 'anyaman-cokelat-pink', 6),
  ('charm', 'KC-BINTANG', 'Bintang perak', 'charm-bintang', 1),
  ('charm', 'KC-ANJING-KREM', 'Anjing balon krem', 'charm-anjing-krem', 2),
  ('charm', 'KC-ANJING-HITAM', 'Anjing balon hitam', 'charm-anjing-hitam', 3);

INSERT INTO material_variants
  (material_id, code, variant_name, image_url, price, price_configured, stock_qty)
SELECT m.id, d.code, d.name, '/images/materials/keychain/' || d.file || '.png',
       0, false, 15
  FROM design_variants d
  JOIN materials m ON m.slug = CASE d.component
       WHEN 'cord' THEN 'keychain-tali'
       WHEN 'braid' THEN 'keychain-anyaman'
       ELSE 'keychain-charm' END
ON CONFLICT (code) DO UPDATE SET image_url = EXCLUDED.image_url, is_active = true;

INSERT INTO material_categories (name, slug, sort_order)
VALUES ('Tali', 'keychain-tali', 20), ('Anyaman', 'keychain-anyaman', 21),
       ('Charm Keychain', 'keychain-charm', 22)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO material_category_map (material_id, category_id)
SELECT m.id, c.id FROM materials m JOIN material_categories c ON c.slug = m.slug
 WHERE m.slug IN ('keychain-tali', 'keychain-anyaman', 'keychain-charm')
ON CONFLICT DO NOTHING;

INSERT INTO product_components
  (product_type_id, component_key, name, selection_mode, requires_stock,
   is_required, min_selected, max_selected, default_quantity, sort_order)
SELECT pt.id, x.key, x.name, 'automatic_selectable', true, true, 1, 1, 1, x.sort
  FROM product_types pt,
       (VALUES ('cord', 'Tali', 1), ('braid', 'Anyaman', 2), ('charm', 'Charm', 3))
       AS x(key, name, sort)
 WHERE pt.code = 'keychain'
ON CONFLICT (product_type_id, component_key) DO UPDATE SET
  name = EXCLUDED.name, selection_mode = EXCLUDED.selection_mode,
  requires_stock = true, is_required = true, min_selected = 1,
  max_selected = 1, default_quantity = 1, sort_order = EXCLUDED.sort_order,
  is_active = true;

-- Manik, simpul tetap, dan aksesori lama tidak ada di desain.
UPDATE product_components pc SET is_active = false
  FROM product_types pt
 WHERE pt.id = pc.product_type_id AND pt.code = 'keychain'
   AND pc.component_key NOT IN ('cord', 'braid', 'charm');

UPDATE size_component_rules scr
   SET is_required = true, min_selected = 1, max_selected = 1, default_quantity = 1
  FROM product_components pc JOIN product_types pt ON pt.id = pc.product_type_id
 WHERE scr.component_id = pc.id AND pt.code = 'keychain'
   AND pc.component_key IN ('cord', 'braid', 'charm');

UPDATE component_options co SET is_active = false
  FROM product_components pc JOIN product_types pt ON pt.id = pc.product_type_id
 WHERE co.component_id = pc.id AND pt.code = 'keychain'
   AND co.variant_id NOT IN (
     SELECT mv.id FROM material_variants mv JOIN design_variants d ON d.code = mv.code);

INSERT INTO component_options (component_id, variant_id, sort_order)
SELECT pc.id, mv.id, d.pos
  FROM design_variants d
  JOIN material_variants mv ON mv.code = d.code
  JOIN product_components pc ON pc.component_key = d.component
  JOIN product_types pt ON pt.id = pc.product_type_id AND pt.code = 'keychain'
ON CONFLICT (component_id, variant_id) DO UPDATE SET is_active = true;

-- Keychain hanya punya satu ukuran.
INSERT INTO size_options (product_type_id, label, price_adjustment, sort_order, is_active)
SELECT id, 'Standar', 0, 1, true FROM product_types WHERE code = 'keychain'
ON CONFLICT (product_type_id, label) DO UPDATE SET
  is_active = true, price_adjustment = 0, length_mm = NULL, max_items = NULL;

UPDATE size_options so SET is_active = false
  FROM product_types pt
 WHERE pt.id = so.product_type_id AND pt.code = 'keychain' AND so.label <> 'Standar';

COMMIT;
