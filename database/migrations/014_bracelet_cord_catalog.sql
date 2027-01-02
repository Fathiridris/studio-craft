-- Katalog tali gelang: Tali 1 (kecil 0.8mm), Tali 2 (besar 2mm), Tali Kombinasi.
-- Jalankan setelah 013. Aman diulang.
BEGIN;

INSERT INTO materials (name, slug, inventory_mode, pricing_mode)
VALUES ('Tali Kombinasi', 'anyaman-kombinasi', 'piece', 'per_piece')
ON CONFLICT (slug) DO NOTHING;

UPDATE materials SET name = CASE slug
         WHEN 'simpul-samping' THEN 'Tali 1'
         WHEN 'anyaman-polos' THEN 'Tali 2'
         ELSE 'Tali Kombinasi' END,
       updated_at = now()
 WHERE slug IN ('simpul-samping', 'anyaman-polos', 'anyaman-kombinasi');

UPDATE material_variants SET variant_name = 'Tali kecil ' || lower(color_name)
 WHERE code IN ('SS-PUTIH', 'SS-COKELAT', 'SS-PINK', 'SS-HITAM');
UPDATE material_variants SET variant_name = 'Tali besar ' || lower(color_name)
 WHERE code IN ('AP-NAVY', 'AP-ABU', 'AP-UNGU');

-- Tab katalog.
INSERT INTO material_categories (name, slug, sort_order)
VALUES ('Tali 1', 'tali-kecil', 1), ('Tali 2', 'tali-besar', 2),
       ('Tali Kombinasi', 'tali-kombinasi', 3)
ON CONFLICT (slug) DO NOTHING;

DELETE FROM material_category_map mcm
 USING materials m
 WHERE m.id = mcm.material_id
   AND m.slug IN ('simpul-samping', 'anyaman-polos', 'anyaman-kombinasi');

-- Pakai tab "Tali 1"/"Tali 2" yang sudah ada bila namanya sama.
INSERT INTO material_category_map (material_id, category_id)
SELECT m.id, (SELECT c.id FROM material_categories c
               WHERE c.name = x.tab AND c.is_active
               ORDER BY (c.slug = x.slug), c.sort_order LIMIT 1)
  FROM (VALUES ('simpul-samping', 'Tali 1', 'tali-kecil'),
               ('anyaman-polos', 'Tali 2', 'tali-besar'),
               ('anyaman-kombinasi', 'Tali Kombinasi', 'tali-kombinasi')) AS x(material, tab, slug)
  JOIN materials m ON m.slug = x.material;

-- Tab cadangan yang tidak terpakai disembunyikan.
UPDATE material_categories c SET is_active = false
 WHERE c.slug IN ('tali-kecil', 'tali-besar')
   AND NOT EXISTS (SELECT 1 FROM material_category_map m WHERE m.category_id = c.id);

INSERT INTO product_components
  (product_type_id, component_key, name, selection_mode, requires_stock,
   is_required, min_selected, max_selected, default_quantity, sort_order)
SELECT pt.id, 'cord_kombinasi', 'Tali Kombinasi', 'automatic_selectable', true,
       false, 0, 1, 1, 9
  FROM product_types pt WHERE pt.code = 'bracelet'
ON CONFLICT (product_type_id, component_key) DO UPDATE SET is_active = true;

UPDATE product_components pc SET
       name = CASE pc.component_key WHEN 'cord_npc_1' THEN 'Tali 1' ELSE 'Tali 2' END,
       sort_order = CASE pc.component_key WHEN 'cord_npc_1' THEN 7 ELSE 8 END
  FROM product_types pt
 WHERE pt.id = pc.product_type_id AND pt.code = 'bracelet'
   AND pc.component_key IN ('cord_npc_1', 'cord_npc_2');

-- "Anyaman Ujung" diganti oleh gabungan Tali 2 + Tali Kombinasi.
UPDATE product_components pc SET is_active = false
  FROM product_types pt
 WHERE pt.id = pc.product_type_id AND pt.code = 'bracelet' AND pc.component_key = 'cord_ujung';

-- Kombinasi pindah dari Tali 2 ke komponennya sendiri.
INSERT INTO component_options (component_id, variant_id, sort_order)
SELECT pc.id, mv.id, substring(mv.code from 4)::integer
  FROM product_components pc
  JOIN product_types pt ON pt.id = pc.product_type_id AND pt.code = 'bracelet'
  JOIN material_variants mv ON mv.code ~ '^AK-[0-9]{2}$'
 WHERE pc.component_key = 'cord_kombinasi'
ON CONFLICT (component_id, variant_id) DO UPDATE SET is_active = true;

UPDATE component_options co SET is_active = false
  FROM product_components pc, material_variants mv
 WHERE pc.id = co.component_id AND pc.component_key = 'cord_npc_2'
   AND mv.id = co.variant_id AND mv.code ~ '^AK-';

COMMIT;
