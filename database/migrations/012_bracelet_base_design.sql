-- Gelang mengikuti desain Canva: 3 tali dasar, simpul pengatur, dan 6 manik NPC 2.
-- Jalankan setelah 011. Aman dijalankan ulang.
BEGIN;

INSERT INTO materials (name, slug, inventory_mode, pricing_mode)
VALUES ('Tali Gelang', 'tali-gelang', 'piece', 'per_piece'),
       ('Simpul Pengatur', 'simpul-pengatur', 'piece', 'per_piece')
ON CONFLICT (slug) DO NOTHING;

CREATE TEMP TABLE design_variants (
  material text, code text, name text, color text, url text, component text, pos integer
) ON COMMIT DROP;

INSERT INTO design_variants VALUES
  ('tali-gelang', 'TG-PINK', 'Tali Pink', 'Pink', '/images/materials/gelang/tali-pink.png', 'cord', 0),
  ('tali-gelang', 'TG-HIJAU', 'Tali Hijau', 'Hijau', '/images/materials/gelang/tali-hijau.png', 'cord', 1),
  ('tali-gelang', 'TG-COKELAT', 'Tali Cokelat', 'Cokelat', '/images/materials/gelang/tali-cokelat.png', 'cord', 2),
  ('simpul-pengatur', 'SP-KECIL-PUTIH', 'Simpul kecil putih', 'Putih', '/images/materials/gelang/simpul-kecil-putih.png', 'cord_stopper', 0),
  ('simpul-pengatur', 'SP-KECIL-COKELAT', 'Simpul kecil cokelat', 'Cokelat', '/images/materials/gelang/simpul-kecil-cokelat.png', 'cord_stopper', 1),
  ('simpul-pengatur', 'SP-KECIL-PINK', 'Simpul kecil pink', 'Pink', '/images/materials/gelang/simpul-kecil-pink.png', 'cord_stopper', 2),
  ('simpul-pengatur', 'SP-KECIL-HITAM', 'Simpul kecil hitam', 'Hitam', '/images/materials/gelang/simpul-kecil-hitam.png', 'cord_stopper', 3),
  ('simpul-pengatur', 'SP-BESAR-NAVY', 'Simpul besar navy', 'Navy', '/images/materials/gelang/simpul-besar-navy.png', 'cord_stopper', 4),
  ('simpul-pengatur', 'SP-BESAR-ABU', 'Simpul besar abu', 'Abu', '/images/materials/gelang/simpul-besar-abu.png', 'cord_stopper', 5),
  ('simpul-pengatur', 'SP-BESAR-UNGU', 'Simpul besar ungu', 'Ungu', '/images/materials/gelang/simpul-besar-ungu.png', 'cord_stopper', 6);

INSERT INTO material_variants
  (material_id, code, variant_name, color_name, image_url, price, price_configured, stock_qty)
SELECT m.id, d.code, d.name, d.color, d.url, 0, false, 15
  FROM design_variants d JOIN materials m ON m.slug = d.material
ON CONFLICT (code) DO UPDATE SET image_url = EXCLUDED.image_url, is_active = true;

-- Tali dan pengatur gelang hanya memakai pilihan dari desain.
UPDATE component_options co SET is_active = false
  FROM product_components pc JOIN product_types pt ON pt.id = pc.product_type_id
 WHERE co.component_id = pc.id AND pt.code = 'bracelet'
   AND pc.component_key IN ('cord', 'cord_stopper')
   AND co.variant_id NOT IN (
     SELECT mv.id FROM material_variants mv JOIN design_variants d ON d.code = mv.code);

INSERT INTO component_options (component_id, variant_id, sort_order)
SELECT pc.id, mv.id, d.pos
  FROM design_variants d
  JOIN material_variants mv ON mv.code = d.code
  JOIN product_components pc ON pc.component_key = d.component
  JOIN product_types pt ON pt.id = pc.product_type_id AND pt.code = 'bracelet'
ON CONFLICT (component_id, variant_id) DO UPDATE SET is_active = true;

UPDATE product_components pc SET name = 'Simpul Pengatur'
  FROM product_types pt
 WHERE pt.id = pc.product_type_id AND pt.code = 'bracelet' AND pc.component_key = 'cord_stopper';

-- Jumlah per gelang: 1 tali, 1 pengatur, 6 manik NPC 2 (maksimal +2).
CREATE TEMP TABLE design_counts (component text, qty integer, max_qty integer) ON COMMIT DROP;
INSERT INTO design_counts VALUES ('cord', 1, 1), ('cord_stopper', 1, 1), ('manik_npc_2', 6, 8);

UPDATE product_components pc
   SET default_quantity = d.qty, min_selected = d.qty, max_selected = d.max_qty
  FROM design_counts d, product_types pt
 WHERE pc.component_key = d.component AND pt.id = pc.product_type_id AND pt.code = 'bracelet';

UPDATE size_component_rules scr
   SET default_quantity = d.qty, min_selected = d.qty, max_selected = d.max_qty
  FROM design_counts d, product_components pc, product_types pt
 WHERE scr.component_id = pc.id AND pc.component_key = d.component
   AND pt.id = pc.product_type_id AND pt.code = 'bracelet';

COMMIT;
