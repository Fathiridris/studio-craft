-- =====================================================================
-- Studio Craft — DATA CONTOH untuk mencoba skema
-- Jalankan SETELAH schema.sql:
--   psql -U postgres -d studio_craft -f seed.sql
--
-- PENTING: ukuran manik, harga, stok, dan panjang ukuran di bawah hanyalah
-- tebakan/dummy dari tampilan video client. Ganti dengan data asli
-- (lewat dashboard admin atau edit file ini) setelah dikonfirmasi client.
-- =====================================================================

BEGIN;

-- Jenis produk
INSERT INTO product_types (code, name, layout, base_price) VALUES
  ('bracelet',    'Gelang',      'circle',        0),
  ('phone_strap', 'Strap Phone', 'vertical_loop', 0),
  ('keychain',    'Keychain',    'vertical_loop', 0);

-- Ukuran: gelang & strap phone berbasis panjang (mm), keychain berbasis jumlah manik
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

-- Kategori manik
INSERT INTO bead_categories (name, slug, sort_order) VALUES
  ('Huruf A-Z',    'huruf',  1),
  ('Pastel Polos', 'pastel', 2),
  ('Kristal',      'kristal',3);

-- Manik huruf A-Z (dummy: Rp 1.500, lebar 8 mm, stok 50)
INSERT INTO beads (category_id, name, label_char, price, width_mm, stock_qty)
SELECT (SELECT id FROM bead_categories WHERE slug = 'huruf'),
       'Huruf ' || chr(64 + g), chr(64 + g), 1500, 8, 50
  FROM generate_series(1, 26) AS g;

-- Manik pastel dan kristal (dummy)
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

-- Catat stok awal ke jejak stok
INSERT INTO stock_movements (bead_id, change_qty, reason)
SELECT id, stock_qty, 'initial' FROM beads WHERE stock_qty > 0;

-- Pengaturan toko (isi qris_image_url lewat dashboard admin nanti)
INSERT INTO payment_settings (merchant_name) VALUES ('Studio Craft');

-- Batch contoh yang sedang buka (supaya create_order bisa dicoba)
INSERT INTO preorder_batches (name, open_at, close_at, estimated_ready_at, status)
VALUES ('Batch Contoh', now() - interval '1 day', now() + interval '30 days',
        current_date + 45, 'open');

COMMIT;

-- ---------------------------------------------------------------------
-- COBA FUNGSI (hapus tanda -- lalu jalankan satu per satu)
-- ---------------------------------------------------------------------
-- 1) Buat pesanan gelang 16 cm bertuliskan "AB", bayar QRIS:
-- SELECT * FROM create_order(
--   (SELECT id FROM preorder_batches LIMIT 1),
--   (SELECT id FROM product_types WHERE code = 'bracelet'),
--   (SELECT so.id FROM size_options so JOIN product_types pt ON pt.id = so.product_type_id
--     WHERE pt.code = 'bracelet' AND so.label = '16 cm'),
--   'Tes Pelanggan', '081234567890', NULL, 'qris',
--   ARRAY(SELECT id FROM beads WHERE label_char IN ('A', 'B') ORDER BY label_char)
-- );
--
-- 2) Lihat stok manik A dan B (harus berkurang 1):
-- SELECT name, stock_qty FROM beads WHERE label_char IN ('A', 'B') ORDER BY name;
--
-- 3) Batalkan pesanan itu (stok harus kembali), ganti KODE dengan kode order dari langkah 1:
-- SELECT change_order_status((SELECT id FROM orders WHERE order_code = 'KODE'), 'cancelled', NULL);

-- ---------------------------------------------------------------------
-- BUAT AKUN ADMIN PERTAMA (opsional, lewat SQL; atau buat lewat aplikasi)
-- Memakai bcrypt dari ekstensi pgcrypto. Ganti email dan password.
-- ---------------------------------------------------------------------
-- CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- INSERT INTO admins (email, full_name, password_hash)
-- VALUES ('admin@contoh.com', 'Admin Studio Craft', crypt('GANTI_PASSWORD_INI', gen_salt('bf')));
