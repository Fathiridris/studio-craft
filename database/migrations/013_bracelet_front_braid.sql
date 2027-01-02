-- Bagian depan gelang: simpul samping, anyaman depan, anyaman ujung (opsional),
-- dan mengaktifkan lagi simpul pengatur. Jalankan setelah 012. Aman diulang.
BEGIN;

UPDATE product_components pc SET is_active = true
  FROM product_types pt
 WHERE pt.id = pc.product_type_id AND pt.code = 'bracelet' AND pc.component_key = 'cord_stopper';

INSERT INTO materials (name, slug, inventory_mode, pricing_mode)
VALUES ('Simpul Samping', 'simpul-samping', 'piece', 'per_piece'),
       ('Anyaman Polos', 'anyaman-polos', 'piece', 'per_piece'),
       ('Anyaman Kombinasi', 'anyaman-kombinasi', 'piece', 'per_piece')
ON CONFLICT (slug) DO NOTHING;

CREATE TEMP TABLE design_variants (
  material text, code text, name text, color text, url text, pos integer
) ON COMMIT DROP;

INSERT INTO design_variants VALUES
  ('simpul-samping', 'SS-PUTIH', 'Simpul putih', 'Putih', '/images/materials/gelang/simpul-kecil-putih.png', 0),
  ('simpul-samping', 'SS-COKELAT', 'Simpul cokelat', 'Cokelat', '/images/materials/gelang/simpul-kecil-cokelat.png', 1),
  ('simpul-samping', 'SS-PINK', 'Simpul pink', 'Pink', '/images/materials/gelang/simpul-kecil-pink.png', 2),
  ('simpul-samping', 'SS-HITAM', 'Simpul hitam', 'Hitam', '/images/materials/gelang/simpul-kecil-hitam.png', 3),
  ('anyaman-polos', 'AP-NAVY', 'Polos navy', 'Navy', '/images/materials/gelang/simpul-besar-navy.png', 0),
  ('anyaman-polos', 'AP-ABU', 'Polos abu', 'Abu', '/images/materials/gelang/simpul-besar-abu.png', 1),
  ('anyaman-polos', 'AP-UNGU', 'Polos ungu', 'Ungu', '/images/materials/gelang/simpul-besar-ungu.png', 2),
  ('anyaman-kombinasi', 'AK-01', 'Kombinasi 1', NULL, '/images/materials/gelang/kombinasi-01.png', 4),
  ('anyaman-kombinasi', 'AK-02', 'Kombinasi 2', NULL, '/images/materials/gelang/kombinasi-02.png', 5),
  ('anyaman-kombinasi', 'AK-03', 'Kombinasi 3', NULL, '/images/materials/gelang/kombinasi-03.png', 6),
  ('anyaman-kombinasi', 'AK-04', 'Kombinasi 4', NULL, '/images/materials/gelang/kombinasi-04.png', 7),
  ('anyaman-kombinasi', 'AK-05', 'Kombinasi 5', NULL, '/images/materials/gelang/kombinasi-05.png', 8),
  ('anyaman-kombinasi', 'AK-06', 'Kombinasi 6', NULL, '/images/materials/gelang/kombinasi-06.png', 9),
  ('anyaman-kombinasi', 'AK-07', 'Kombinasi 7', NULL, '/images/materials/gelang/kombinasi-07.png', 10),
  ('anyaman-kombinasi', 'AK-08', 'Kombinasi 8', NULL, '/images/materials/gelang/kombinasi-08.png', 11),
  ('anyaman-kombinasi', 'AK-09', 'Kombinasi 9', NULL, '/images/materials/gelang/kombinasi-09.png', 12),
  ('anyaman-kombinasi', 'AK-10', 'Kombinasi 10', NULL, '/images/materials/gelang/kombinasi-10.png', 13),
  ('anyaman-kombinasi', 'AK-11', 'Kombinasi 11', NULL, '/images/materials/gelang/kombinasi-11.png', 14),
  ('anyaman-kombinasi', 'AK-12', 'Kombinasi 12', NULL, '/images/materials/gelang/kombinasi-12.png', 15);

INSERT INTO material_variants
  (material_id, code, variant_name, color_name, image_url, price, price_configured, stock_qty)
SELECT m.id, d.code, d.name, d.color, d.url, 0, false, 15
  FROM design_variants d JOIN materials m ON m.slug = d.material
ON CONFLICT (code) DO UPDATE SET image_url = EXCLUDED.image_url, is_active = true;

-- Ikut kategori tab yang sudah dipakai Tali 1 / Tali 2.
INSERT INTO material_category_map (material_id, category_id)
SELECT DISTINCT n.id, mcm.category_id
  FROM (VALUES ('simpul-samping', 'TALI1-%'), ('anyaman-polos', 'TALI2-%'),
               ('anyaman-kombinasi', 'TALI2-%')) AS x(slug, pattern)
  JOIN materials n ON n.slug = x.slug
  JOIN material_variants old ON old.code LIKE x.pattern
  JOIN material_category_map mcm ON mcm.material_id = old.material_id
ON CONFLICT DO NOTHING;

INSERT INTO product_components
  (product_type_id, component_key, name, selection_mode, requires_stock,
   is_required, min_selected, max_selected, default_quantity, sort_order)
SELECT pt.id, x.key, x.name, 'automatic_selectable', true, false, 0, 1, 1, x.sort
  FROM product_types pt,
       (VALUES ('cord_npc_1', 'Simpul Samping', 7), ('cord_npc_2', 'Anyaman Depan', 8),
               ('cord_ujung', 'Anyaman Ujung (opsional)', 9)) AS x(key, name, sort)
 WHERE pt.code = 'bracelet'
ON CONFLICT (product_type_id, component_key) DO UPDATE SET
  name = EXCLUDED.name, is_required = false, min_selected = 0, max_selected = 1,
  default_quantity = 1, is_active = true;

UPDATE size_component_rules scr
   SET is_required = false, min_selected = 0, max_selected = 1, default_quantity = 1
  FROM product_components pc JOIN product_types pt ON pt.id = pc.product_type_id
 WHERE scr.component_id = pc.id AND pt.code = 'bracelet'
   AND pc.component_key IN ('cord_npc_1', 'cord_npc_2', 'cord_ujung');

UPDATE component_options co SET is_active = false
  FROM product_components pc JOIN product_types pt ON pt.id = pc.product_type_id
 WHERE co.component_id = pc.id AND pt.code = 'bracelet'
   AND pc.component_key IN ('cord_npc_1', 'cord_npc_2', 'cord_ujung')
   AND co.variant_id NOT IN (
     SELECT mv.id FROM material_variants mv JOIN design_variants d ON d.code = mv.code);

INSERT INTO component_options (component_id, variant_id, sort_order)
SELECT pc.id, mv.id, d.pos
  FROM design_variants d
  JOIN material_variants mv ON mv.code = d.code
  JOIN product_components pc ON
       (d.material = 'simpul-samping' AND pc.component_key = 'cord_npc_1')
    OR (d.material <> 'simpul-samping' AND pc.component_key IN ('cord_npc_2', 'cord_ujung'))
  JOIN product_types pt ON pt.id = pc.product_type_id AND pt.code = 'bracelet'
ON CONFLICT (component_id, variant_id) DO UPDATE SET is_active = true;

-- Tali kombinasi maksimal 1 per gelang.
CREATE OR REPLACE FUNCTION check_one_combination() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT count(*) FROM order_items
       WHERE order_id = NEW.order_id
         AND snapshot_image_url LIKE '%/kombinasi-%') > 1 THEN
    RAISE EXCEPTION 'COMPONENT_MAX_EXCEEDED:kombinasi';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS order_items_one_combination ON order_items;
CREATE TRIGGER order_items_one_combination
AFTER INSERT ON order_items
FOR EACH ROW EXECUTE FUNCTION check_one_combination();

COMMIT;
