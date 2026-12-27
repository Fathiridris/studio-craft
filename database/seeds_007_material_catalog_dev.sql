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
ON CONFLICT (slug) DO NOTHING;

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
ON CONFLICT (slug) DO NOTHING;

INSERT INTO material_category_map (material_id, category_id)
SELECT m.id, c.id
FROM (VALUES
  ('earthtone-cord', 'earthtone'),
  ('pastel-cord', 'pastel'),
  ('tali-giok-1mm', 'tali-giok'),
  ('tali-giok-2mm', 'tali-giok'),
  ('manik-centre', 'manik-centre'),
  ('manik-npc', 'manik-npc'),
  ('manik-npc-2', 'manik-npc-2'),
  ('charm', 'charm'),
  ('cat-eye-charm', 'cat-eye-charm'),
  ('mixed-beads', 'mixed-beads'),
  ('cord-stopper', 'aksesori'),
  ('lobster-clasp', 'aksesori'),
  ('o-ring', 'aksesori')
) AS x(material_slug, category_slug)
JOIN materials m ON m.slug = x.material_slug
JOIN material_categories c ON c.slug = x.category_slug
ON CONFLICT DO NOTHING;

INSERT INTO material_variants
  (material_id, code, variant_name, color_name, width_mm,
   price, price_configured, stock_qty)
SELECT
  m.id, v.code, v.variant_name, v.color_name, v.width_mm,
  0, false,
  CASE WHEN m.inventory_mode = 'piece' THEN 15 ELSE 0 END
FROM (VALUES
  ('earthtone-cord', 'EARTH-CREAM', 'Cream', 'Cream', NULL::numeric),
  ('earthtone-cord', 'EARTH-NAVY', 'Biru tua', 'Biru tua', NULL::numeric),

  ('pastel-cord', 'PASTEL-BLUE', 'Biru Baby', 'Biru Baby', NULL::numeric),
  ('pastel-cord', 'PASTEL-PINK', 'Baby Pink', 'Baby Pink', NULL::numeric),
  ('pastel-cord', 'PASTEL-YELLOW-PINK', 'Kuning strip pink', 'Kuning strip pink', NULL::numeric),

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

  ('manik-centre', 'MC-BINTANG-HIJAU', 'Bintang Hijau', NULL, NULL),
  ('manik-centre', 'MC-CAT-EYE-BIRU', 'Cat Eye Biru', NULL, NULL),
  ('manik-centre', 'MC-CAT-EYE-HITAM', 'Cat Eye Hitam', NULL, NULL),
  ('manik-centre', 'MC-CAT-EYE-PINK', 'Cat Eye Pink', NULL, NULL),
  ('manik-centre', 'MC-CAT-EYE-PUTIH', 'Cat Eye Putih', NULL, NULL),
  ('manik-centre', 'MC-CAT-EYE-UNGU', 'Cat Eye Ungu', NULL, NULL),
  ('manik-centre', 'MC-KELOPAK-BIRU', 'Kelopak Bunga Biru', NULL, NULL),
  ('manik-centre', 'MC-KELOPAK-HIJAU', 'Kelopak Hijau', NULL, NULL),
  ('manik-centre', 'MC-KELOPAK-KUNING', 'Kelopak Kuning', NULL, NULL),
  ('manik-centre', 'MC-KELOPAK-PINK', 'Kelopak Pink', NULL, NULL),
  ('manik-centre', 'MC-KUPU-KUNING', 'Kupu-kupu Kuning', NULL, NULL),
  ('manik-centre', 'MC-KUPU-MERAH', 'Kupu-kupu Merah', NULL, NULL),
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
  ('cord-stopper', 'STOPPER-DEFAULT', 'Default', NULL, NULL),

  ('lobster-clasp', 'lobster-clasp-gold', 'Gold', 'Gold', NULL),
  ('lobster-clasp', 'lobster-clasp-silver', 'Silver', 'Silver', NULL),
  ('lobster-clasp', 'LOBSTER-DEFAULT', 'Default', NULL, NULL),

  ('o-ring', 'O-RING-DEFAULT', 'Default', NULL, NULL)
) AS v(material_slug, code, variant_name, color_name, width_mm)
JOIN materials m ON m.slug = v.material_slug
ON CONFLICT (code) DO UPDATE SET
  variant_name = EXCLUDED.variant_name,
  color_name = EXCLUDED.color_name,
  width_mm = EXCLUDED.width_mm;

INSERT INTO material_stock_units
  (variant_id, stock_code, initial_length_cm, remaining_length_cm)
SELECT
  mv.id,
  mv.code || '-' || lpad(gs.n::text, 2, '0'),
  100,
  100
FROM material_variants mv
JOIN materials m ON m.id = mv.material_id
CROSS JOIN generate_series(1, 15) AS gs(n)
WHERE m.inventory_mode = 'unit_length'
ON CONFLICT (variant_id, stock_code) DO NOTHING;

COMMIT;
