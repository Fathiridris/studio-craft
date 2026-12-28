BEGIN;

INSERT INTO material_categories (name, slug, sort_order)
VALUES
  ('Earthtone', 'earthtone', 1),
  ('Pastel', 'pastel', 2),
  ('Tali Giok', 'tali-giok', 3),
  ('Manik Centre', 'manik-centre', 4),
  ('Manik NPC', 'manik-npc', 5),
  ('Manik NPC 2', 'manik-npc-2', 6),
  ('Charm', 'charm', 7),
  ('Cat Eye Charm', 'cat-eye-charm', 8),
  ('Mixed Beads', 'mixed-beads', 9),
  ('Aksesori', 'aksesori', 10)
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order;

INSERT INTO materials (name, slug, inventory_mode, pricing_mode)
VALUES
  ('Earthtone Cord', 'earthtone-cord', 'piece', 'per_piece'),
  ('Pastel Cord', 'pastel-cord', 'piece', 'per_piece'),
  ('Tali Giok 1mm', 'tali-giok-1mm', 'unit_length', 'per_cm'),
  ('Tali Giok 2mm', 'tali-giok-2mm', 'unit_length', 'per_cm'),
  ('Manik Centre', 'manik-centre', 'piece', 'per_piece'),
  ('Manik NPC', 'manik-npc', 'piece', 'per_piece'),
  ('Manik NPC 2', 'manik-npc-2', 'piece', 'per_piece'),
  ('Charm', 'charm', 'piece', 'per_piece'),
  ('Cat Eye Charm', 'cat-eye-charm', 'piece', 'per_piece'),
  ('Mixed Beads', 'mixed-beads', 'piece', 'per_piece'),
  ('Cord Stopper', 'cord-stopper', 'piece', 'per_piece'),
  ('Lobster Clasp', 'lobster-clasp', 'piece', 'per_piece'),
  ('O-ring', 'o-ring', 'piece', 'per_piece')
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name,
    inventory_mode = EXCLUDED.inventory_mode,
    pricing_mode = EXCLUDED.pricing_mode;

INSERT INTO material_category_map (material_id, category_id, sort_order)
SELECT m.id, c.id, x.sort_order
FROM (VALUES
  ('earthtone-cord', 'earthtone', 1),
  ('pastel-cord', 'pastel', 1),
  ('tali-giok-1mm', 'tali-giok', 1),
  ('tali-giok-2mm', 'tali-giok', 2),
  ('manik-centre', 'manik-centre', 1),
  ('manik-npc', 'manik-npc', 1),
  ('manik-npc-2', 'manik-npc-2', 1),
  ('charm', 'charm', 1),
  ('cat-eye-charm', 'cat-eye-charm', 1),
  ('mixed-beads', 'mixed-beads', 1),
  ('cord-stopper', 'aksesori', 1),
  ('lobster-clasp', 'aksesori', 2),
  ('o-ring', 'aksesori', 3)
) AS x(material_slug, category_slug, sort_order)
JOIN materials m ON m.slug = x.material_slug
JOIN material_categories c ON c.slug = x.category_slug
ON CONFLICT (material_id, category_id) DO NOTHING;

WITH variant_seed(material_slug, code, variant_name, color_name, width_mm) AS (
  VALUES
    ('earthtone-cord', 'EARTH-CREAM', 'Cream', 'Cream', NULL::numeric),
    ('earthtone-cord', 'EARTH-NAVY', 'Biru tua', 'Biru tua', NULL),
    ('pastel-cord', 'PASTEL-BLUE', 'Biru Baby', 'Biru Baby', NULL),
    ('pastel-cord', 'PASTEL-PINK', 'Baby Pink', 'Baby Pink', NULL),
    ('pastel-cord', 'PASTEL-YELLOW-PINK', 'Kuning strip pink', 'Kuning strip pink', NULL),
    ('tali-giok-1mm', 'GIOK1-BLUE', 'B blue', 'B blue', 1.00),
    ('tali-giok-1mm', 'GIOK1-CREAM', 'Light Cream', 'Light Cream', 1.00),
    ('tali-giok-1mm', 'GIOK1-LAVENDER', 'Lavender', 'Lavender', 1.00),
    ('tali-giok-1mm', 'GIOK1-PINK', 'B pink', 'B pink', 1.00),
    ('tali-giok-1mm', 'GIOK1-YELLOW', 'Yellow', 'Yellow', 1.00),
    ('tali-giok-2mm', 'GIOK2-DUSTY', 'Dusty pink muda', 'Dusty pink muda', 2.00),
    ('tali-giok-2mm', 'GIOK2-NAVY', 'Navy blue', 'Navy blue', 2.00),
    ('tali-giok-2mm', 'GIOK2-PUPUS', 'Ijo pupus tua', 'Ijo pupus tua', 2.00),
    ('tali-giok-2mm', 'GIOK2-TOSCA', 'Tosca tua', 'Tosca tua', 2.00),
    ('tali-giok-2mm', 'GIOK2-UNGU', 'Ungu muda', 'Ungu muda', 2.00),
    ('manik-centre', 'MC-BINTANG-HIJAU', 'Bintang Hijau', 'Hijau', NULL),
    ('manik-centre', 'MC-CAT-EYE-BIRU', 'Cat Eye Biru', 'Biru', NULL),
    ('manik-centre', 'MC-CAT-EYE-HITAM', 'Cat Eye Hitam', 'Hitam', NULL),
    ('manik-centre', 'MC-CAT-EYE-PINK', 'Cat Eye Pink', 'Pink', NULL),
    ('manik-centre', 'MC-CAT-EYE-PUTIH', 'Cat Eye Putih', 'Putih', NULL),
    ('manik-centre', 'MC-CAT-EYE-UNGU', 'Cat Eye Ungu', 'Ungu', NULL),
    ('manik-centre', 'MC-KELOPAK-BIRU', 'Kelopak Bunga Biru', 'Biru', NULL),
    ('manik-centre', 'MC-KELOPAK-HIJAU', 'Kelopak Hijau', 'Hijau', NULL),
    ('manik-centre', 'MC-KELOPAK-KUNING', 'Kelopak Kuning', 'Kuning', NULL),
    ('manik-centre', 'MC-KELOPAK-PINK', 'Kelopak Pink', 'Pink', NULL),
    ('manik-centre', 'MC-KUPU-KUNING', 'Kupu-kupu Kuning', 'Kuning', NULL),
    ('manik-centre', 'MC-KUPU-MERAH', 'Kupu-kupu Merah', 'Merah', NULL),
    ('manik-centre', 'MC-LOVE', 'Love', NULL, NULL),
    ('manik-npc', 'NPC-HEWAN-LAUT', 'Hewan Laut', NULL, NULL),
    ('manik-npc', 'NPC-HEWAN-LAUT-1', 'Hewan Laut 2', NULL, NULL),
    ('manik-npc', 'NPC-HEWAN-LAUT-2', 'Hewan Laut 3', NULL, NULL),
    ('manik-npc', 'NPC-HEWAN-LAUT-3', 'Hewan Laut 4', NULL, NULL),
    ('manik-npc', 'NPC-HEWAN-LAUT-4', 'Hewan Laut 5', NULL, NULL),
    ('manik-npc', 'NPC-KELOPAK-KECIL', 'Kelopak Kecil', NULL, NULL),
    ('manik-npc', 'NPC-KELOPAK-KECIL-1', 'Kelopak Kecil 2', NULL, NULL),
    ('manik-npc', 'NPC-KUPU-KUNING', 'Kupu-kupu Kuning', NULL, NULL),
    ('manik-npc', 'NPC-KUPU-MERAH', 'Kupu-kupu Merah', NULL, NULL),
    ('manik-npc', 'NPC-PEARL-SUNFLOWER', 'Pearl Sunflower', NULL, NULL),
    ('manik-npc-2', 'NPC2-CAT-EYE-BIRU', 'Pearl Cat Eye Biru', NULL, NULL),
    ('manik-npc-2', 'NPC2-CAT-EYE-KUNING', 'Pearl Cat Eye Kuning', NULL, NULL),
    ('manik-npc-2', 'NPC2-PEARL', 'Pearl', NULL, NULL),
    ('manik-npc-2', 'NPC2-PEARL-NIKEL', 'Pearl Nikel', NULL, NULL),
    ('charm', 'CHARM-BINTANG', 'Bintang', NULL, NULL),
    ('charm', 'CHARM-LOVE', 'Love', NULL, NULL),
    ('charm', 'CHARM-LOVE-CIRCLE', 'Love Circle', NULL, NULL),
    ('charm', 'CHARM-PITA-BESAR', 'Pita Besar', NULL, NULL),
    ('charm', 'CHARM-PITA-KECIL', 'Pita Kecil', NULL, NULL),
    ('cat-eye-charm', 'CAT-BIRMUD', 'Birmud', 'Birmud', NULL),
    ('cat-eye-charm', 'CAT-PINK', 'Pink', 'Pink', NULL),
    ('cat-eye-charm', 'CAT-PURPLE', 'Ungu', 'Ungu', NULL),
    ('cat-eye-charm', 'CAT-WHITE', 'Putih', 'Putih', NULL),
    ('mixed-beads', 'MIXED-ASSORTED', 'Assorted Mix', 'Campuran', NULL),
    ('cord-stopper', 'cord-stopper-gold', 'Gold', 'Gold', NULL),
    ('cord-stopper', 'cord-stopper-silver', 'Silver', 'Silver', NULL),
    ('cord-stopper', 'STOPPER-DEFAULT', 'Default', 'Default', NULL),
    ('lobster-clasp', 'lobster-clasp-gold', 'Gold', 'Gold', NULL),
    ('lobster-clasp', 'lobster-clasp-silver', 'Silver', 'Silver', NULL),
    ('lobster-clasp', 'LOBSTER-DEFAULT', 'Default', 'Default', NULL),
    ('o-ring', 'O-RING-DEFAULT', 'Default', 'Default', NULL)
), inserted AS (
  INSERT INTO material_variants (material_id, code, variant_name, color_name, width_mm, price, price_configured, stock_qty)
  SELECT m.id, v.code, v.variant_name, v.color_name, v.width_mm, 0, false,
         CASE WHEN m.inventory_mode = 'piece' THEN 15 ELSE 0 END
  FROM variant_seed v
  JOIN materials m ON m.slug = v.material_slug
  ON CONFLICT (code) DO UPDATE SET
    material_id = EXCLUDED.material_id,
    variant_name = EXCLUDED.variant_name,
    color_name = EXCLUDED.color_name,
    width_mm = EXCLUDED.width_mm
  RETURNING id, code
)
SELECT count(*) FROM inserted;

INSERT INTO material_stock_movements (variant_id, quantity_change, reason, note)
SELECT mv.id, mv.stock_qty, 'initial', 'Seed awal production'
FROM material_variants mv
JOIN materials m ON m.id = mv.material_id
WHERE m.inventory_mode = 'piece'
  AND mv.stock_qty > 0
  AND NOT EXISTS (
    SELECT 1 FROM material_stock_movements sm
    WHERE sm.variant_id = mv.id AND sm.reason = 'initial' AND sm.stock_unit_id IS NULL
  );

INSERT INTO material_stock_units (variant_id, stock_code, initial_length_cm, remaining_length_cm)
SELECT mv.id, 'INITIAL-' || lpad(g.n::text, 2, '0'), 100, 100
FROM material_variants mv
JOIN materials m ON m.id = mv.material_id
CROSS JOIN generate_series(1, 15) AS g(n)
WHERE m.inventory_mode = 'unit_length'
  AND NOT EXISTS (
    SELECT 1 FROM material_stock_units su
    WHERE su.variant_id = mv.id AND su.stock_code = 'INITIAL-' || lpad(g.n::text, 2, '0')
  );

INSERT INTO material_stock_movements (variant_id, stock_unit_id, length_change_cm, reason, note)
SELECT su.variant_id, su.id, su.initial_length_cm, 'initial', 'Seed awal: estimasi 100 cm per gulung'
FROM material_stock_units su
WHERE su.stock_code LIKE 'INITIAL-%'
  AND NOT EXISTS (
    SELECT 1 FROM material_stock_movements sm
    WHERE sm.stock_unit_id = su.id AND sm.reason = 'initial'
  );

INSERT INTO product_types (code, name, layout, base_price)
VALUES
  ('bracelet', 'Gelang', 'circle', 15000),
  ('keychain', 'Keychain', 'vertical_loop', 18000),
  ('phone_strap', 'Strap Phone', 'vertical_loop', 16000)
ON CONFLICT (code) DO NOTHING;

INSERT INTO size_options (product_type_id, label, length_mm, max_items, price_adjustment, stock_length_extra_cm, sort_order)
SELECT pt.id, v.label, v.length_mm, v.max_items, 0, 0, v.sort_order
FROM (VALUES
  ('bracelet', '14 cm', 140, NULL::integer, 1),
  ('bracelet', '16 cm', 160, NULL, 2),
  ('bracelet', '18 cm', 180, NULL, 3),
  ('bracelet', '20 cm', 200, NULL, 4),
  ('phone_strap', 'Panjang (25 cm)', 250, NULL, 1),
  ('phone_strap', 'Sedang (20 cm)', 200, NULL, 2),
  ('phone_strap', 'Pendek (15 cm)', 150, NULL, 3),
  ('keychain', 'Mini (5 NPC)', NULL, 5, 1),
  ('keychain', 'Standar (10 NPC)', NULL, 10, 2),
  ('keychain', 'Panjang (15 NPC)', NULL, 15, 3)
) AS v(product_code, label, length_mm, max_items, sort_order)
JOIN product_types pt ON pt.code = v.product_code
ON CONFLICT (product_type_id, label) DO NOTHING;

INSERT INTO product_components (product_type_id, component_key, name, selection_mode, requires_stock, is_required, min_selected, max_selected, default_quantity, sort_order)
SELECT pt.id, v.component_key, v.name, v.selection_mode, v.requires_stock, true, v.default_quantity,
       CASE
         WHEN v.selection_mode = 'automatic_fixed' THEN v.default_quantity
         WHEN v.product_code = 'phone_strap' AND v.component_key = 'cord' THEN v.default_quantity
         ELSE v.default_quantity + 5
       END,
       v.default_quantity, v.sort_order
FROM (VALUES
  ('bracelet', 'manik_centre', 'Manik Centre', 'automatic_selectable', true, 1, 1),
  ('bracelet', 'manik_npc_1', 'Manik NPC', 'automatic_selectable', true, 2, 2),
  ('bracelet', 'manik_npc_2', 'Manik NPC 2', 'automatic_selectable', true, 3, 3),
  ('bracelet', 'charm', 'Charm', 'automatic_selectable', true, 2, 4),
  ('bracelet', 'cord_stopper', 'Cord Stopper', 'automatic_selectable', true, 1, 5),
  ('bracelet', 'cord', 'Tali', 'automatic_selectable', true, 1, 6),
  ('keychain', 'charm', 'Charm', 'automatic_selectable', true, 1, 1),
  ('keychain', 'manik_npc', 'Manik NPC', 'automatic_selectable', true, 5, 2),
  ('keychain', 'knot', 'Simpul', 'automatic_fixed', false, 1, 3),
  ('keychain', 'accessory', 'Aksesori', 'automatic_selectable', true, 1, 4),
  ('phone_strap', 'cord', 'Tali Giok', 'automatic_selectable', true, 1, 1),
  ('phone_strap', 'cord_stopper', 'Cord Stopper', 'automatic_selectable', true, 1, 2),
  ('phone_strap', 'u_shape', 'U-shape', 'automatic_fixed', false, 1, 3),
  ('phone_strap', 'adjustable_knot', 'Simpul pendek', 'automatic_fixed', false, 1, 4),
  ('phone_strap', 'accessory', 'Aksesori', 'automatic_selectable', true, 1, 5)
) AS v(product_code, component_key, name, selection_mode, requires_stock, default_quantity, sort_order)
JOIN product_types pt ON pt.code = v.product_code
ON CONFLICT (product_type_id, component_key) DO NOTHING;

INSERT INTO size_component_rules (size_option_id, component_id, is_required, min_selected, max_selected, default_quantity)
SELECT so.id, pc.id, true, pc.default_quantity,
       CASE
         WHEN pc.selection_mode = 'automatic_fixed' THEN pc.default_quantity
         WHEN pt.code = 'phone_strap' AND pc.component_key = 'cord' THEN pc.default_quantity
         ELSE pc.default_quantity + 5
       END,
       pc.default_quantity
FROM size_options so
JOIN product_types pt ON pt.id = so.product_type_id
JOIN product_components pc ON pc.product_type_id = pt.id
ON CONFLICT (size_option_id, component_id) DO NOTHING;


UPDATE size_component_rules scr
SET default_quantity = v.default_quantity,
    min_selected = v.default_quantity,
    max_selected = v.default_quantity + 5
FROM size_options so
JOIN product_types pt ON pt.id = so.product_type_id
JOIN product_components pc
  ON pc.product_type_id = pt.id
 AND pc.component_key = 'manik_npc'
JOIN (
  VALUES
    ('Mini (5 NPC)', 5),
    ('Standar (10 NPC)', 10),
    ('Panjang (15 NPC)', 15)
) AS v(label, default_quantity)
  ON v.label = so.label
WHERE pt.code = 'keychain'
  AND scr.component_id = pc.id;

INSERT INTO component_options (component_id, variant_id, is_default, sort_order)
SELECT pc.id, mv.id, false, row_number() OVER (PARTITION BY pc.id ORDER BY mv.code)::integer
FROM product_components pc
JOIN product_types pt ON pt.id = pc.product_type_id
JOIN material_variants mv ON (
  (pt.code = 'bracelet' AND pc.component_key = 'manik_centre' AND mv.code LIKE 'MC-%') OR
  (pt.code = 'bracelet' AND pc.component_key = 'manik_npc_1' AND mv.code LIKE 'NPC-%') OR
  (pt.code = 'bracelet' AND pc.component_key = 'manik_npc_2' AND mv.code LIKE 'NPC2-%') OR
  (pt.code = 'bracelet' AND pc.component_key = 'charm' AND (mv.code LIKE 'CHARM-%' OR mv.code LIKE 'CAT-%')) OR
  (pt.code = 'bracelet' AND pc.component_key = 'cord_stopper' AND mv.code IN ('cord-stopper-gold','cord-stopper-silver','STOPPER-DEFAULT')) OR
  (pt.code = 'bracelet' AND pc.component_key = 'cord' AND mv.code LIKE 'EARTH-%') OR
  (pt.code = 'bracelet' AND pc.component_key = 'cord' AND mv.code LIKE 'PASTEL-%') OR
  (pt.code = 'keychain' AND pc.component_key = 'charm' AND (mv.code LIKE 'CHARM-%' OR mv.code LIKE 'CAT-%')) OR
  (pt.code = 'keychain' AND pc.component_key = 'manik_npc' AND mv.code LIKE 'NPC-%') OR
  (pt.code = 'keychain' AND pc.component_key = 'accessory' AND mv.code IN ('lobster-clasp-gold','lobster-clasp-silver','LOBSTER-DEFAULT','O-RING-DEFAULT')) OR
  (pt.code = 'phone_strap' AND pc.component_key = 'cord' AND (mv.code LIKE 'GIOK1-%' OR mv.code LIKE 'GIOK2-%')) OR
  (pt.code = 'phone_strap' AND pc.component_key = 'cord_stopper' AND mv.code IN ('cord-stopper-gold','cord-stopper-silver','STOPPER-DEFAULT')) OR
  (pt.code = 'phone_strap' AND pc.component_key = 'accessory' AND mv.code IN ('lobster-clasp-gold','lobster-clasp-silver','LOBSTER-DEFAULT','O-RING-DEFAULT'))
)
ON CONFLICT (component_id, variant_id) DO NOTHING;

INSERT INTO payment_settings (merchant_name)
VALUES ('Studio Craft')
ON CONFLICT (singleton) DO NOTHING;

COMMIT;
