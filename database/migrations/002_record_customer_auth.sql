-- =====================================================================
-- Studio Craft — migrasi 002: catat fitur auth pelanggan
-- Menyamakan database existing dengan schema.sql yang sudah mencakup:
--   - tabel customers dan customer_sessions (login pelanggan)
--   - orders.customer_id + FK + index
--   - payment_settings.cash_expiry_hours
--   - change_order_status versi 4 parameter (p_reason)
--
-- Aman untuk database existing:
--   - Semua DDL idempoten (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS /
--     CREATE OR REPLACE), tidak mengubah atau menghapus data.
--   - Fungsi change_order_status 3-parameter lama di-DROP SETELAH versi
--     4-parameter terpasang, jadi tidak ada jendela waktu tanpa fungsi.
--     Panggilan lama 3-argumen (mis. expire_unpaid_orders) tetap sah
--     karena p_reason punya DEFAULT NULL (PostgreSQL mengikat argumen
--     yang hilang ke default).
--
-- Jalankan SETELAH disetujui (tidak dijalankan otomatis):
--   psql -U postgres -d studio_craft -f database/migrations/002_record_customer_auth.sql
--
-- Catatan: jika tabel orders sudah sangat besar, ganti CREATE INDEX
-- orders_customer_idx menjadi CREATE INDEX CONCURRENTLY di luar transaksi.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Tabel auth pelanggan (dipakai app/auth-actions.ts, lib/customer-auth.ts)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL,
  full_name     text NOT NULL,
  phone         text,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS customers_email_lower_idx
  ON customers (lower(email));

CREATE TABLE IF NOT EXISTS customer_sessions (
  token_hash  text PRIMARY KEY,
  customer_id uuid NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_sessions_customer_idx
  ON customer_sessions (customer_id);

-- ---------------------------------------------------------------------
-- 2. Pesanan milik akun pelanggan (opsional untuk pesanan tanpa akun)
-- ---------------------------------------------------------------------
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS customer_id uuid
  REFERENCES customers (id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS orders_customer_idx
  ON orders (customer_id, created_at DESC);

-- ---------------------------------------------------------------------
-- 3. Pengaturan batas jam bayar tunai (kolom tercatat; perilaku COD
--    di create_order tidak diubah oleh migrasi ini)
-- ---------------------------------------------------------------------
ALTER TABLE payment_settings
  ADD COLUMN IF NOT EXISTS cash_expiry_hours integer NOT NULL DEFAULT 336;

-- ---------------------------------------------------------------------
-- 4. change_order_status versi 4 parameter (persis schema.sql).
--    CREATE OR REPLACE menambah overload baru tanpa mematikan yang lama;
--    overload 3-parameter lama di-drop setelahnya agar tidak ada dua
--    implementasi berbeda untuk alur yang sama.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION change_order_status(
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

-- Hapus implementasi lama 3-parameter (jika ada) agar panggilan
-- 3-argumen mengikat ke fungsi di atas lewat default p_reason.
DROP FUNCTION IF EXISTS change_order_status(uuid, text, uuid);

COMMIT;
