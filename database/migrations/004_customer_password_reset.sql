-- =====================================================================
-- Studio Craft — migrasi 004: reset password pelanggan
-- Tabel token reset password satu pakai (single-use), dikirim penjual
-- ke pelanggan lewat WhatsApp dari panel admin (app/admin/pelanggan).
--
-- Aman untuk database existing: idempoten (IF NOT EXISTS), tidak
-- mengubah atau menghapus data.
--
-- Jalankan SETELAH disetujui (tidak dijalankan otomatis):
--   psql -U postgres -d studio_craft -f database/migrations/004_customer_password_reset.sql
-- =====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS customer_password_resets (
  token_hash  text PRIMARY KEY,
  customer_id uuid NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS customer_password_resets_customer_idx
  ON customer_password_resets (customer_id);

COMMIT;
