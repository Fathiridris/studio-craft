

BEGIN;

-- ---------------------------------------------------------------------
-- Guard database target + idempotensi: file ini HANYA untuk database
-- production Neon "neondb" yang masih kosong.
-- 1. Jika koneksi tidak mengarah ke database neondb (mis. database
--    lokal studio_craft), hentikan seluruh transaksi.
-- 2. Jika katalog sudah terisi (seed pernah dijalankan, atau data sudah
--    diisi manual), hentikan seluruh transaksi agar tidak ada duplikasi.
-- ---------------------------------------------------------------------
DO $seed_guard$
BEGIN
  IF current_database() <> 'neondb' THEN
    RAISE EXCEPTION 'WRONG_DATABASE: target database salah (%). Seed production hanya boleh dijalankan pada database neondb di Neon production.', current_database();
  END IF;
  IF EXISTS (SELECT 1 FROM product_types)
     OR EXISTS (SELECT 1 FROM bead_categories)
     OR EXISTS (SELECT 1 FROM beads)
     OR EXISTS (SELECT 1 FROM payment_settings)
     OR EXISTS (SELECT 1 FROM preorder_batches) THEN
    RAISE EXCEPTION 'SEED_NOT_EMPTY: database sudah berisi data katalog. Seed production hanya untuk database kosong. Periksa data existing terlebih dahulu.';
  END IF;
END
$seed_guard$;

-- ---------------------------------------------------------------------
-- DEMO: base_price di bawah adalah nilai demo, wajib dicek sebelum
-- go-live (lihat database/seed.production.checklist.md).
-- ---------------------------------------------------------------------
INSERT INTO product_types (code, name, layout, base_price) VALUES
  ('bracelet',    'Gelang',      'circle',        0),
  ('phone_strap', 'Strap Phone', 'vertical_loop', 0),
  ('keychain',    'Keychain',    'vertical_loop', 0);

-- DEMO: panjang ukuran (length_mm) dan jumlah manik (max_beads) adalah
-- nilai demo. price_adjustment tidak diset (default 0) — sama seperti
-- seed asli; wajib dicek sebelum go-live.
INSERT INTO size_options (product_type_id, label, length_mm, max_beads, sort_order)
SELECT pt.id, v.label, v.length_mm, v.max_beads, v.ord
  FROM (VALUES
    ('bracelet',    '14 cm',          140,  NULL, 1),
    ('bracelet',    '16 cm',          160,  NULL, 2),
    ('bracelet',    '18 cm',          180,  NULL, 3),
    ('bracelet',    '20 cm',          200,  NULL, 4),
    ('phone_strap', 'Pendek (15 cm)', 150,  NULL, 1),
    ('phone_strap', 'Sedang (20 cm)', 200,  NULL, 2),
    ('phone_strap', 'Panjang (25 cm)',250,  NULL, 3),
    ('keychain',    'Mini (5 manik)',     NULL, 5, 1),
    ('keychain',    'Standar (10 manik)', NULL, 10, 2),
    ('keychain',    'Panjang (15 manik)', NULL, 15, 3)
  ) AS v(code, label, length_mm, max_beads, ord)
  JOIN product_types pt ON pt.code = v.code;

-- Kategori manik (identitas sama dengan seed asli)
INSERT INTO bead_categories (name, slug, sort_order) VALUES
  ('Huruf A-Z',    'huruf',  1),
  ('Pastel Polos', 'pastel', 2),
  ('Kristal',      'kristal',3);

-- ---------------------------------------------------------------------
-- DEMO: harga (1500/1000/2000), lebar (8/6 mm), dan stok (50/100)
-- seluruhnya nilai dummy. Urutan dan identitas manik sama dengan seed
-- asli: 26 manik huruf A-Z, 4 pastel, 2 kristal.
-- ---------------------------------------------------------------------
INSERT INTO beads (category_id, name, label_char, price, width_mm, stock_qty)
SELECT (SELECT id FROM bead_categories WHERE slug = 'huruf'),
       'Huruf ' || chr(64 + g), chr(64 + g), 1500, 8, 50
  FROM generate_series(1, 26) AS g;

INSERT INTO beads (category_id, name, color_hex, price, width_mm, stock_qty)
SELECT bc.id, v.name, v.color_hex, v.price, 6, 100
  FROM (VALUES
    ('pastel',  'Manik Pink Pastel',  '#F4A6C0', 1000),
    ('pastel',  'Manik Lilac',        '#C3A6E8', 1000),
    ('pastel',  'Manik Mint',         '#A8E6CF', 1000),
    ('pastel',  'Manik Lemon',        '#F5E27A', 1000),
    ('kristal', 'Kristal Ruby',       '#D6203A', 2000),
    ('kristal', 'Kristal Sapphire',   '#2A5BD7', 2000)
  ) AS v(slug, name, color_hex, price)
  JOIN bead_categories bc ON bc.slug = v.slug;

-- Catat stok awal ke jejak stok (reason 'initial' diizinkan schema)
INSERT INTO stock_movements (bead_id, change_qty, reason)
SELECT id, stock_qty, 'initial' FROM beads WHERE stock_qty > 0;

INSERT INTO payment_settings (merchant_name) VALUES ('Studio Craft');

INSERT INTO preorder_batches (name, open_at, close_at, estimated_ready_at, status)
VALUES ('DRAFT - DATA DEMO - BELUM SIAP UNTUK CUSTOMER',
        now() - interval '1 day', now() + interval '30 days',
        current_date + 45, 'draft');

COMMIT;

