-- =====================================================================
-- Studio Craft — skema database PostgreSQL
-- Target : PostgreSQL 14 atau lebih baru (gen_random_uuid() bawaan sejak 13)
-- Jalankan: psql -U postgres -d studio_craft -f schema.sql
--
-- Kode status pesanan (kolom orders.status):
--   pending_payment      = Menunggu Pembayaran
--   awaiting_verification= Menunggu Verifikasi
--   confirmed            = Terkonfirmasi
--   in_production        = Diproduksi
--   ready                = Siap Diambil
--   completed            = Selesai
--   expired              = Kedaluwarsa
--   cancelled            = Dibatalkan
--
-- Catatan: PostgreSQL biasa tidak punya login dan penyimpanan file bawaan.
-- Login admin ditangani aplikasi (tabel admins + password_hash), dan kolom
-- image_url / proof_url / qris_image_url hanya menyimpan path atau URL file.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- Fungsi umum
-- ---------------------------------------------------------------------
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------
-- Admin (pengganti "profiles"; login dikelola aplikasi)
-- ---------------------------------------------------------------------
CREATE TABLE admins (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  full_name     text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin')),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX admins_email_lower_idx ON admins (lower(email));

-- ---------------------------------------------------------------------
-- Pelanggan (akun login pelanggan; hash password format aplikasi)
-- ---------------------------------------------------------------------
CREATE TABLE customers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  full_name     text NOT NULL,
  phone         text,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX customers_email_lower_idx ON customers (lower(email));

-- Sesi login pelanggan: aplikasi menyimpan hash token, bukan token mentah.
CREATE TABLE customer_sessions (
  token_hash  text PRIMARY KEY,
  customer_id uuid NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_sessions_customer_idx ON customer_sessions (customer_id);

-- ---------------------------------------------------------------------
-- Produk dan ukuran
-- ---------------------------------------------------------------------
CREATE TABLE product_types (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code       text NOT NULL UNIQUE,                    -- bracelet, phone_strap, keychain
  name       text NOT NULL,
  layout     text NOT NULL CHECK (layout IN ('circle', 'vertical_loop')),
  base_price integer NOT NULL DEFAULT 0 CHECK (base_price >= 0),
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Kapasitas ukuran bisa berbasis panjang (length_mm, mis. gelang 16 cm)
-- dan/atau jumlah maksimal manik (max_beads, mis. keychain "Standar (10 manik)").
-- Minimal salah satu harus diisi.
CREATE TABLE size_options (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_type_id  uuid NOT NULL REFERENCES product_types (id),
  label            text NOT NULL,
  length_mm        integer CHECK (length_mm > 0),
  max_beads        integer CHECK (max_beads > 0),
  price_adjustment integer NOT NULL DEFAULT 0,
  sort_order       integer NOT NULL DEFAULT 0,
  is_active        boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_type_id, label),
  UNIQUE (id, product_type_id),                       -- dipakai FK komposit dari orders
  CONSTRAINT size_has_capacity CHECK (length_mm IS NOT NULL OR max_beads IS NOT NULL)
);

-- ---------------------------------------------------------------------
-- Katalog manik
-- ---------------------------------------------------------------------
CREATE TABLE bead_categories (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  slug       text NOT NULL UNIQUE,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE beads (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES bead_categories (id),
  name        text NOT NULL,
  label_char  text CHECK (label_char IS NULL OR char_length(label_char) = 1),
  color_hex   text CHECK (color_hex IS NULL OR color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  image_url   text,
  price       integer NOT NULL CHECK (price >= 0),
  width_mm    numeric(6,2) NOT NULL CHECK (width_mm > 0),
  stock_qty   integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT beads_stock_nonneg CHECK (stock_qty >= 0)
);
CREATE INDEX beads_category_active_idx ON beads (category_id, is_active);
CREATE TRIGGER beads_set_updated_at BEFORE UPDATE ON beads
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- Pre-order dan pengaturan pembayaran
-- ---------------------------------------------------------------------
CREATE TABLE preorder_batches (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL,
  open_at            timestamptz NOT NULL,
  close_at           timestamptz NOT NULL,
  estimated_ready_at date,
  status             text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  notes              text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT batch_dates_valid CHECK (close_at > open_at)
);

-- Hanya boleh ada satu baris (pengaturan toko).
CREATE TABLE payment_settings (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton         boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  merchant_name     text NOT NULL,
  qris_image_url    text NOT NULL DEFAULT '',
  instructions      text,
  qris_expiry_hours integer NOT NULL DEFAULT 24 CHECK (qris_expiry_hours > 0),
  cash_expiry_hours integer NOT NULL DEFAULT 336,     -- batas jam bayar tunai (tercatat; belum dipakai create_order)
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER payment_settings_set_updated_at BEFORE UPDATE ON payment_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------
-- Pesanan
-- ---------------------------------------------------------------------
CREATE TABLE orders (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code      text NOT NULL UNIQUE,
  batch_id        uuid NOT NULL REFERENCES preorder_batches (id),
  product_type_id uuid NOT NULL REFERENCES product_types (id),
  size_option_id  uuid NOT NULL,
  customer_id     uuid REFERENCES customers (id) ON DELETE SET NULL,
  customer_name   text NOT NULL,
  customer_phone  text NOT NULL,
  customer_note   text,
  bead_count      integer NOT NULL CHECK (bead_count > 0),
  total_price     integer NOT NULL CHECK (total_price >= 0),
  payment_method  text NOT NULL CHECK (payment_method IN ('cash', 'qris')),
  status          text NOT NULL DEFAULT 'pending_payment' CHECK (status IN (
                    'pending_payment', 'awaiting_verification', 'confirmed',
                    'in_production', 'ready', 'completed', 'expired', 'cancelled')),
  expires_at      timestamptz,
  paid_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  -- memastikan ukuran memang milik jenis produk yang sama
  CONSTRAINT orders_size_matches_product
    FOREIGN KEY (size_option_id, product_type_id)
    REFERENCES size_options (id, product_type_id)
);
CREATE INDEX orders_batch_idx   ON orders (batch_id);
CREATE INDEX orders_status_idx  ON orders (status);
CREATE INDEX orders_phone_idx   ON orders (customer_phone);
CREATE INDEX orders_customer_idx ON orders (customer_id, created_at DESC);
CREATE INDEX orders_expiry_idx  ON orders (expires_at) WHERE status = 'pending_payment';
CREATE TRIGGER orders_set_updated_at BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE custom_uploads (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    uuid REFERENCES orders (id) ON DELETE SET NULL,
  image_url   text NOT NULL,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  price       integer CHECK (price >= 0),
  reviewed_by uuid REFERENCES admins (id),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id         uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  position         integer NOT NULL CHECK (position >= 1),
  bead_id          uuid REFERENCES beads (id),
  custom_upload_id uuid REFERENCES custom_uploads (id),
  unit_price       integer NOT NULL CHECK (unit_price >= 0),
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, position),
  CONSTRAINT item_has_one_source CHECK (num_nonnulls(bead_id, custom_upload_id) = 1)
);
CREATE INDEX order_items_order_idx ON order_items (order_id);
CREATE INDEX order_items_bead_idx  ON order_items (bead_id);

CREATE TABLE payments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id      uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  method        text NOT NULL CHECK (method IN ('cash', 'qris')),
  amount        integer NOT NULL CHECK (amount >= 0),
  proof_url     text,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  verified_by   uuid REFERENCES admins (id),
  verified_at   timestamptz,
  reject_reason text,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_order_idx ON payments (order_id);

-- ---------------------------------------------------------------------
-- Jejak stok dan status
-- ---------------------------------------------------------------------
CREATE TABLE stock_movements (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bead_id    uuid NOT NULL REFERENCES beads (id),
  order_id   uuid REFERENCES orders (id),
  change_qty integer NOT NULL CHECK (change_qty <> 0),
  reason     text NOT NULL CHECK (reason IN (
               'initial', 'restock', 'adjustment', 'order_reserve', 'order_release')),
  created_by uuid REFERENCES admins (id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_bead_idx  ON stock_movements (bead_id, created_at DESC);
CREATE INDEX stock_movements_order_idx ON stock_movements (order_id);

CREATE TABLE order_status_logs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  from_status text,
  to_status   text NOT NULL,
  changed_by  uuid REFERENCES admins (id),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_status_logs_order_idx ON order_status_logs (order_id, created_at);

-- =====================================================================
-- FUNGSI BISNIS
-- Pesan kesalahan diawali kode (mis. "STOCK_INSUFFICIENT:<id>") supaya
-- aplikasi bisa mengenalinya dan menampilkan pesan yang ramah.
-- =====================================================================

-- Kode order acak, mis. SC-7K3Q9X (tanpa huruf/angka yang mirip: I, O, 0, 1)
CREATE FUNCTION generate_order_code() RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  chars CONSTANT text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- tepat 32 karakter
  bytes bytea;
  code  text;
  i     integer;
BEGIN
  LOOP
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    code := 'SC-';
    FOR i IN 0..5 LOOP
      code := code || substr(chars, 1 + (get_byte(bytes, i) % 32), 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM orders WHERE order_code = code);
  END LOOP;
  RETURN code;
END;
$$;

-- Tambah/kurangi stok manik oleh admin (tercatat di stock_movements).
-- Mengembalikan stok terbaru. Gagal jika hasil akhir akan kurang dari 0.
CREATE FUNCTION adjust_stock(
  p_bead_id    uuid,
  p_change_qty integer,
  p_reason     text,
  p_admin_id   uuid
) RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  v_new_qty integer;
BEGIN
  IF p_reason NOT IN ('initial', 'restock', 'adjustment') THEN
    RAISE EXCEPTION 'INVALID_REASON: %', p_reason;
  END IF;
  IF p_change_qty = 0 THEN
    RAISE EXCEPTION 'INVALID_QTY: perubahan stok tidak boleh 0';
  END IF;

  UPDATE beads
     SET stock_qty = stock_qty + p_change_qty
   WHERE id = p_bead_id
  RETURNING stock_qty INTO v_new_qty;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BEAD_NOT_FOUND: %', p_bead_id;
  END IF;

  INSERT INTO stock_movements (bead_id, change_qty, reason, created_by)
  VALUES (p_bead_id, p_change_qty, p_reason, p_admin_id);

  RETURN v_new_qty;
END;
$$;

-- Membuat pesanan + mencadangkan stok dalam SATU transaksi.
-- p_bead_ids = urutan manik sesuai rangkaian (boleh ada id yang sama berulang).
-- Harga, stok, kapasitas, dan batch selalu dihitung ulang di sini.
CREATE FUNCTION create_order(
  p_batch_id        uuid,
  p_product_type_id uuid,
  p_size_option_id  uuid,
  p_customer_name   text,
  p_customer_phone  text,
  p_customer_note   text,
  p_payment_method  text,
  p_bead_ids        uuid[]
) RETURNS TABLE (
  out_order_id    uuid,
  out_order_code  text,
  out_total_price integer,
  out_expires_at  timestamptz
)
LANGUAGE plpgsql AS $$
DECLARE
  v_batch        preorder_batches%ROWTYPE;
  v_base_price   integer;
  v_size_adj     integer;
  v_size_len     integer;
  v_max_beads    integer;
  v_bead_count   integer;
  v_total        integer;
  v_total_width  numeric;
  v_expiry_hours integer;
  v_expires      timestamptz;
  v_order_id     uuid;
  v_code         text;
  v_missing      uuid;
BEGIN
  -- 1. validasi input dasar
  v_bead_count := coalesce(array_length(p_bead_ids, 1), 0);
  IF v_bead_count = 0 THEN
    RAISE EXCEPTION 'EMPTY_DESIGN: rangkaian kosong';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_bead_ids) AS t(b) WHERE b IS NULL) THEN
    RAISE EXCEPTION 'INVALID_BEAD: ada manik tidak valid';
  END IF;
  IF p_payment_method NOT IN ('cash', 'qris') THEN
    RAISE EXCEPTION 'INVALID_PAYMENT_METHOD: %', p_payment_method;
  END IF;
  IF btrim(coalesce(p_customer_name, '')) = '' OR btrim(coalesce(p_customer_phone, '')) = '' THEN
    RAISE EXCEPTION 'CUSTOMER_REQUIRED: nama dan nomor WhatsApp wajib diisi';
  END IF;

  -- 2. batch harus berstatus open (Always Open Preorder: tanpa cek
  --    open_at/close_at; pembukaan/penutupan hanya lewat status)
  SELECT * INTO v_batch FROM preorder_batches WHERE id = p_batch_id;
  IF NOT FOUND OR v_batch.status <> 'open' THEN
    RAISE EXCEPTION 'BATCH_CLOSED: batch pre-order tidak sedang dibuka';
  END IF;

  -- 3. produk dan ukuran
  SELECT pt.base_price, so.price_adjustment, so.length_mm, so.max_beads
    INTO v_base_price, v_size_adj, v_size_len, v_max_beads
    FROM product_types pt
    JOIN size_options so ON so.product_type_id = pt.id
   WHERE pt.id = p_product_type_id
     AND so.id = p_size_option_id
     AND pt.is_active AND so.is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_PRODUCT_OR_SIZE: produk atau ukuran tidak valid';
  END IF;

  -- 4. kunci baris manik (urut by id agar tidak deadlock), lalu cek stok
  PERFORM 1 FROM beads WHERE id = ANY (p_bead_ids) ORDER BY id FOR UPDATE;

  SELECT c.bead_id INTO v_missing
    FROM (SELECT t.b AS bead_id, count(*) AS qty
            FROM unnest(p_bead_ids) AS t(b)
           GROUP BY t.b) c
    LEFT JOIN beads be ON be.id = c.bead_id
   WHERE be.id IS NULL OR NOT be.is_active OR be.stock_qty < c.qty
   LIMIT 1;
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'STOCK_INSUFFICIENT:%', v_missing;
  END IF;

  -- 5. hitung harga dan cek kapasitas
  SELECT sum(be.price), sum(be.width_mm)
    INTO v_total, v_total_width
    FROM unnest(p_bead_ids) AS t(b)
    JOIN beads be ON be.id = t.b;

  -- Aturan kapasitas ini masih ASUMSI (PRD bagian 6 no. 1) dan perlu
  -- dikonfirmasi dengan ukuran fisik manik asli dari client.
  IF v_max_beads IS NOT NULL AND v_bead_count > v_max_beads THEN
    RAISE EXCEPTION 'CAPACITY_EXCEEDED: maksimal % manik untuk ukuran ini', v_max_beads;
  END IF;
  IF v_size_len IS NOT NULL AND v_total_width > v_size_len THEN
    RAISE EXCEPTION 'CAPACITY_EXCEEDED: total lebar manik % mm melebihi % mm', v_total_width, v_size_len;
  END IF;

  v_total := v_total + v_base_price + v_size_adj;

  -- 6. batas waktu bayar: QRIS = jam di payment_settings (default 24),
  --    tunai = sampai batch ditutup
  IF p_payment_method = 'qris' THEN
    SELECT qris_expiry_hours INTO v_expiry_hours FROM payment_settings LIMIT 1;
    v_expires := now() + make_interval(hours => coalesce(v_expiry_hours, 24));
  ELSE
    v_expires := v_batch.close_at;
  END IF;

  -- 7. buat pesanan dan item
  v_code := generate_order_code();

  INSERT INTO orders (order_code, batch_id, product_type_id, size_option_id,
                      customer_name, customer_phone, customer_note,
                      bead_count, total_price, payment_method, status, expires_at)
  VALUES (v_code, p_batch_id, p_product_type_id, p_size_option_id,
          btrim(p_customer_name), btrim(p_customer_phone),
          nullif(btrim(coalesce(p_customer_note, '')), ''),
          v_bead_count, v_total, p_payment_method, 'pending_payment', v_expires)
  RETURNING id INTO v_order_id;

  INSERT INTO order_items (order_id, position, bead_id, unit_price)
  SELECT v_order_id, t.pos, t.b, be.price
    FROM unnest(p_bead_ids) WITH ORDINALITY AS t(b, pos)
    JOIN beads be ON be.id = t.b;

  -- 8. kurangi stok + catat
  WITH need AS (
    SELECT t.b AS bead_id, count(*)::integer AS qty
      FROM unnest(p_bead_ids) AS t(b)
     GROUP BY t.b
  ), upd AS (
    UPDATE beads
       SET stock_qty = beads.stock_qty - need.qty
      FROM need
     WHERE beads.id = need.bead_id
    RETURNING beads.id AS bead_id, need.qty AS qty
  )
  INSERT INTO stock_movements (bead_id, order_id, change_qty, reason)
  SELECT upd.bead_id, v_order_id, -upd.qty, 'order_reserve' FROM upd;

  -- 9. catatan pembayaran + log status awal
  INSERT INTO payments (order_id, method, amount, status)
  VALUES (v_order_id, p_payment_method, v_total, 'pending');

  INSERT INTO order_status_logs (order_id, from_status, to_status)
  VALUES (v_order_id, NULL, 'pending_payment');

  RETURN QUERY SELECT v_order_id, v_code, v_total, v_expires;
END;
$$;

-- Mengembalikan stok sebuah pesanan (dipakai saat kedaluwarsa/dibatalkan).
-- Fungsi internal: dipanggil oleh change_order_status.
CREATE FUNCTION release_order_stock(p_order_id uuid) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM beads
   WHERE id IN (SELECT oi.bead_id FROM order_items oi
                 WHERE oi.order_id = p_order_id AND oi.bead_id IS NOT NULL)
   ORDER BY id FOR UPDATE;

  WITH back AS (
    SELECT oi.bead_id, count(*)::integer AS qty
      FROM order_items oi
     WHERE oi.order_id = p_order_id AND oi.bead_id IS NOT NULL
     GROUP BY oi.bead_id
  ), upd AS (
    UPDATE beads
       SET stock_qty = beads.stock_qty + back.qty
      FROM back
     WHERE beads.id = back.bead_id
    RETURNING beads.id AS bead_id, back.qty AS qty
  )
  INSERT INTO stock_movements (bead_id, order_id, change_qty, reason)
  SELECT upd.bead_id, p_order_id, upd.qty, 'order_release' FROM upd;
END;
$$;

-- Mengubah status pesanan sesuai alur di PRD bagian 8.
-- Menangani efek sampingnya: stok kembali (expired/cancelled), pembayaran
-- terverifikasi/ditolak, paid_at, dan log status.
-- p_reason = alasan penolakan dari admin; dipakai sebagai reject_reason
-- (fallback ke alasan bawaan jika NULL).
-- Pesanan tunai (cash) tidak otomatis dianggap lunas saat confirmed;
-- paid_at hanya diisi untuk QRIS.
-- Saat bukti bayar QRIS ditolak (awaiting_verification -> pending_payment),
-- dibuat baris payments baru agar pelanggan bisa upload ulang.
CREATE FUNCTION change_order_status(
  p_order_id  uuid,
  p_to_status text,
  p_admin_id  uuid DEFAULT NULL,
  p_reason    text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_from           text;
  v_payment_method text;
  v_ok             boolean;
BEGIN
  SELECT status, payment_method
    INTO v_from, v_payment_method
    FROM orders
   WHERE id = p_order_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND: %', p_order_id;
  END IF;

  v_ok := CASE v_from
    WHEN 'pending_payment' THEN
      p_to_status IN ('awaiting_verification', 'confirmed', 'expired', 'cancelled')
    WHEN 'awaiting_verification' THEN
      p_to_status IN ('confirmed', 'pending_payment', 'cancelled')
    WHEN 'confirmed' THEN
      p_to_status IN ('in_production', 'cancelled')
    WHEN 'in_production' THEN
      p_to_status = 'ready'
    WHEN 'ready' THEN
      p_to_status = 'completed'
    ELSE false
  END;
  IF NOT v_ok THEN
    RAISE EXCEPTION 'INVALID_TRANSITION: % -> %', v_from, p_to_status;
  END IF;

  IF p_to_status IN ('expired', 'cancelled') THEN
    PERFORM release_order_stock(p_order_id);

    UPDATE payments
       SET status = 'rejected',
           reject_reason = COALESCE(
             p_reason,
             reject_reason,
             CASE p_to_status
               WHEN 'expired' THEN 'Pesanan kedaluwarsa'
               ELSE 'Pesanan dibatalkan' END
           ),
           verified_by = p_admin_id,
           verified_at = now()
     WHERE order_id = p_order_id AND status = 'pending';
  END IF;

  -- QRIS tetap diverifikasi saat pesanan dikonfirmasi.
  IF p_to_status = 'confirmed'
     AND v_payment_method = 'qris' THEN

    UPDATE payments
       SET status = 'verified', verified_by = p_admin_id, verified_at = now()
     WHERE order_id = p_order_id AND status = 'pending';
  END IF;

  UPDATE orders
     SET status  = p_to_status,
         paid_at = CASE
           WHEN p_to_status = 'confirmed'
                AND v_payment_method = 'qris'
             THEN now()
           ELSE paid_at
         END
   WHERE id = p_order_id;

  -- Jika bukti QRIS ditolak dan dikembalikan ke pending.
  IF v_from = 'awaiting_verification'
     AND p_to_status = 'pending_payment' THEN

    UPDATE payments
       SET status = 'rejected',
           reject_reason = COALESCE(p_reason, reject_reason),
           verified_by = p_admin_id,
           verified_at = now()
     WHERE order_id = p_order_id AND status = 'pending';

    INSERT INTO payments (order_id, method, amount, status)
    SELECT o.id, o.payment_method, o.total_price, 'pending'
      FROM orders o WHERE o.id = p_order_id;
  END IF;

  INSERT INTO order_status_logs (order_id, from_status, to_status, changed_by)
  VALUES (p_order_id, v_from, p_to_status, p_admin_id);
END;
$$;

-- Menandai pesanan yang belum dibayar dan sudah lewat batas waktu sebagai
-- kedaluwarsa (stok kembali). Mengembalikan jumlah pesanan yang diproses.
-- Jalankan berkala (mis. tiap 5-10 menit): SELECT expire_unpaid_orders();
-- Pesanan berstatus awaiting_verification TIDAK ikut kedaluwarsa.
CREATE FUNCTION expire_unpaid_orders() RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  r record;
  n integer := 0;
BEGIN
  FOR r IN
    SELECT o.id FROM orders o
     WHERE o.status = 'pending_payment'
       AND o.expires_at IS NOT NULL
       AND o.expires_at < now()
     ORDER BY o.expires_at
     FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM change_order_status(r.id, 'expired', NULL);
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$$;

-- ---------------------------------------------------------------------
-- View: rekap kebutuhan manik per batch (fitur admin A-11)
-- ---------------------------------------------------------------------
CREATE VIEW v_batch_bead_requirements AS
SELECT o.batch_id,
       b.id   AS bead_id,
       b.name AS bead_name,
       count(*)::integer AS qty_needed
  FROM order_items oi
  JOIN orders o ON o.id = oi.order_id
  JOIN beads  b ON b.id = oi.bead_id
 WHERE o.status NOT IN ('expired', 'cancelled')
 GROUP BY o.batch_id, b.id, b.name;

COMMIT;

-- ---------------------------------------------------------------------
-- OPSIONAL (jalankan terpisah): akun database khusus untuk aplikasi,
-- supaya aplikasi tidak memakai superuser "postgres".
-- ---------------------------------------------------------------------
-- CREATE ROLE studio_app LOGIN PASSWORD '<isi password kuat saat menjalankan perintah>';
-- GRANT CONNECT ON DATABASE studio_craft TO studio_app;
-- GRANT USAGE ON SCHEMA public TO studio_app;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO studio_app;
-- GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO studio_app;
