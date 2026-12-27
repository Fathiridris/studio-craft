
BEGIN;

INSERT INTO product_types (code, name, layout, base_price, is_active)
VALUES
  ('bracelet', 'Gelang', 'circle', 15000, true),
  ('keychain', 'Keychain', 'vertical_loop', 0, true),
  ('phone_strap', 'Strap Phone', 'vertical_loop', 0, true)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  layout = EXCLUDED.layout,
  is_active = EXCLUDED.is_active;

INSERT INTO size_options
  (product_type_id, label, length_mm, max_items, price_adjustment, sort_order, is_active)
SELECT pt.id, s.label, s.length_mm, s.max_items, 0, s.sort_order, true
FROM product_types pt
JOIN (
  VALUES
    ('bracelet', '14 cm', 140, NULL::integer, 1),
    ('bracelet', '16 cm', 160, NULL::integer, 2),
    ('bracelet', '18 cm', 180, NULL::integer, 3),
    ('bracelet', '20 cm', 200, NULL::integer, 4),
    ('phone_strap', 'Panjang', 250, NULL::integer, 1),
    ('phone_strap', 'Sedang', 200, NULL::integer, 2),
    ('phone_strap', 'Pendek', 150, NULL::integer, 3)
) AS s(code, label, length_mm, max_items, sort_order)
  ON pt.code = s.code
ON CONFLICT (product_type_id, label) DO UPDATE SET
  length_mm = EXCLUDED.length_mm,
  max_items = EXCLUDED.max_items,
  sort_order = EXCLUDED.sort_order,
  is_active = true;

INSERT INTO product_components (
  product_type_id,
  component_key,
  name,
  selection_mode,
  is_required,
  min_selected,
  max_selected,
  default_quantity,
  sort_order,
  is_active
)
SELECT
  pt.id,
  c.component_key,
  c.name,
  c.selection_mode,
  true,
  c.quantity,
  c.quantity,
  c.quantity,
  c.sort_order,
  true
FROM (
  VALUES
    ('bracelet', 'manik_centre', 'Manik Centre', 'automatic_selectable', 1, 1),
    ('bracelet', 'manik_npc_1', 'Manik NPC 1', 'automatic_selectable', 2, 2),
    ('bracelet', 'manik_npc_2', 'Manik NPC 2', 'automatic_selectable', 3, 3),
    ('bracelet', 'charm', 'Charm', 'automatic_selectable', 2, 4),
    ('bracelet', 'cord_stopper', 'Cord Stopper', 'automatic_selectable', 1, 5),
    ('bracelet', 'cord', 'Tali', 'automatic_selectable', 1, 6),

    ('keychain', 'charm', 'Charm', 'automatic_selectable', 1, 1),
    ('keychain', 'manik_npc', 'Manik NPC', 'automatic_selectable', 5, 2),
    ('keychain', 'knot', 'Simpul', 'automatic_fixed', 1, 3),
    ('keychain', 'accessory', 'Aksesori', 'automatic_selectable', 1, 4),

    ('phone_strap', 'cord_stopper', 'Cord Stopper', 'automatic_selectable', 1, 1),
    ('phone_strap', 'u_shape', 'U-shape', 'automatic_fixed', 1, 2),
    ('phone_strap', 'adjustable_knot', 'Simpul pendek', 'automatic_fixed', 1, 3),
    ('phone_strap', 'accessory', 'Aksesori', 'automatic_selectable', 1, 4)
) AS c(code, component_key, name, selection_mode, quantity, sort_order)
JOIN product_types pt ON pt.code = c.code
ON CONFLICT (product_type_id, component_key) DO UPDATE SET
  name = EXCLUDED.name,
  selection_mode = EXCLUDED.selection_mode,
  is_required = EXCLUDED.is_required,
  min_selected = EXCLUDED.min_selected,
  max_selected = EXCLUDED.max_selected,
  default_quantity = EXCLUDED.default_quantity,
  sort_order = EXCLUDED.sort_order,
  is_active = true;

INSERT INTO payment_settings (
  merchant_name,
  qris_image_url,
  instructions,
  qris_expiry_hours,
  cash_expiry_hours
)
SELECT 'Studio Craft', '', NULL, 24, 336
WHERE NOT EXISTS (
  SELECT 1 FROM payment_settings WHERE singleton = true
);

COMMIT;
