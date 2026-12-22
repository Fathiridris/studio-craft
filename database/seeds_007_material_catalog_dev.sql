-- Seed development untuk katalog material baru.
-- Jalankan setelah migration 007. Harga sengaja 0 + price_configured=false
-- karena owner belum memberikan harga jual tiap varian. Stok 15 adalah
-- placeholder pengembangan, bukan rekonsiliasi stok aktual.

BEGIN;

INSERT INTO material_categories (name, slug, sort_order)
VALUES
  ('Earthtone', 'earthtone', 1),
  ('Pastel', 'pastel', 2),
  ('Tali Giok', 'tali-giok', 3),
  ('Charm Cat Eye', 'charm-cat-eye', 4),
  ('Mixed Beads', 'mixed-beads', 5),
  ('Aksesori', 'aksesori', 6)
ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name;

INSERT INTO materials (name, slug, inventory_mode, pricing_mode)
VALUES
  ('Earthtone', 'earthtone-cord', 'piece', 'per_piece'),
  ('Pastel', 'pastel-cord', 'piece', 'per_piece'),
  ('Tali Giok 2 mm', 'tali-giok-2mm', 'unit_length', 'per_cm'),
  ('Tali Giok 1 mm', 'tali-giok-1mm', 'unit_length', 'per_cm'),
  ('Charm Cat Eye lubang besar', 'charm-cat-eye-large-hole', 'piece', 'per_piece'),
  ('Mixed Beads', 'mixed-beads-mix', 'piece', 'per_piece'),
  ('Stoper tali', 'cord-stopper', 'piece', 'per_piece'),
  ('Kait udang', 'lobster-clasp', 'piece', 'per_piece')
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      inventory_mode = EXCLUDED.inventory_mode,
      pricing_mode = EXCLUDED.pricing_mode;

INSERT INTO material_category_map (material_id, category_id)
SELECT m.id, c.id
  FROM (VALUES
    ('earthtone-cord', 'earthtone'),
    ('pastel-cord', 'pastel'),
    ('tali-giok-2mm', 'tali-giok'),
    ('tali-giok-1mm', 'tali-giok'),
    ('charm-cat-eye-large-hole', 'charm-cat-eye'),
    ('mixed-beads-mix', 'mixed-beads'),
    ('cord-stopper', 'aksesori'),
    ('lobster-clasp', 'aksesori')
  ) AS x(material_slug, category_slug)
  JOIN materials m ON m.slug = x.material_slug
  JOIN material_categories c ON c.slug = x.category_slug
ON CONFLICT DO NOTHING;

INSERT INTO material_variants
  (material_id, code, variant_name, color_name, width_mm, price, price_configured, stock_qty)
SELECT m.id, v.code, v.variant_name, v.color_name, v.width_mm, 0, false, 15
  FROM (VALUES
    ('earthtone-cord', 'EARTH-CREAM', 'Cream', 'Cream', NULL::numeric),
    ('earthtone-cord', 'EARTH-NAVY', 'Biru tua', 'Biru tua', NULL::numeric),
    ('pastel-cord', 'PASTEL-BABYPINK', 'Baby Pink', 'Baby Pink', NULL::numeric),
    ('pastel-cord', 'PASTEL-BABYBLUE', 'Biru Baby', 'Biru Baby', NULL::numeric),
    ('pastel-cord', 'PASTEL-YELLOW-PINK', 'Kuning strip pink', 'Kuning strip pink', NULL::numeric),
    ('tali-giok-2mm', 'GIok2-TOSCA-TUA', '2 mm - Tosca tua', 'Tosca tua', 2.00),
    ('tali-giok-2mm', 'GIok2-UNGU-MUDA', '2 mm - Ungu muda', 'Ungu muda', 2.00),
    ('tali-giok-2mm', 'GIok2-IJO-PUPUS-TUA', '2 mm - Ijo pupus tua', 'Ijo pupus tua', 2.00),
    ('tali-giok-2mm', 'GIok2-NAVY-BLUE', '2 mm - Navy blue', 'Navy blue', 2.00),
    ('tali-giok-2mm', 'GIok2-DUSTY-PINK-MUDA', '2 mm - Dusty pink muda', 'Dusty pink muda', 2.00),
    ('tali-giok-1mm', 'GIok1-B-PINK', '1 mm - B pink', 'B pink', 1.00),
    ('tali-giok-1mm', 'GIok1-B-BLUE', '1 mm - B blue', 'B blue', 1.00),
    ('tali-giok-1mm', 'GIok1-LAVENDER', '1 mm - Lavender', 'Lavender', 1.00),
    ('tali-giok-1mm', 'GIok1-YELLOW', '1 mm - Yellow', 'Yellow', 1.00),
    ('tali-giok-1mm', 'GIok1-LIGHT-CREAM', '1 mm - Light Cream', 'Light Cream', 1.00),
    ('charm-cat-eye-large-hole', 'CAT-EYE-PINK', 'Pink', 'Pink', NULL::numeric),
    ('charm-cat-eye-large-hole', 'CAT-EYE-PUTIH', 'Putih', 'Putih', NULL::numeric),
    ('charm-cat-eye-large-hole', 'CAT-EYE-BIRMUD', 'Birmud', 'Birmud', NULL::numeric),
    ('charm-cat-eye-large-hole', 'CAT-EYE-UNGU', 'Ungu', 'Ungu', NULL::numeric)
  ) AS v(material_slug, code, variant_name, color_name, width_mm)
  JOIN materials m ON m.slug = v.material_slug
ON CONFLICT (code) DO UPDATE
  SET variant_name = EXCLUDED.variant_name,
      color_name = EXCLUDED.color_name,
      width_mm = EXCLUDED.width_mm;

-- Tali Giok: setiap unit pengembangan diasumsikan satu unit 100 cm,
-- mengikuti keterangan pembelian 1 meter per unit. Stok aktual dikoreksi admin.
INSERT INTO material_stock_units (variant_id, stock_code, initial_length_cm, remaining_length_cm)
SELECT mv.id,
       mv.code || '-' || lpad(gs.n::text, 2, '0'),
       100,
       100
  FROM material_variants mv
  JOIN materials m ON m.id = mv.material_id
 CROSS JOIN generate_series(1, 15) AS gs(n)
 WHERE m.inventory_mode = 'unit_length'
ON CONFLICT (variant_id, stock_code) DO NOTHING;

-- Catatan: Stoper tali, kait udang, dan Mixed Beads belum diberi varian
-- karena daftar warna/pilihan yang dapat dipilih pelanggan belum tersedia.
-- Harga jual seluruh varian baru tetap perlu dikonfigurasi sebelum checkout.

COMMIT;
