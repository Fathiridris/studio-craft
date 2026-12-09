-- =====================================================================
-- Studio Craft — migrasi 005: permintaan reset password dari customer
--
-- Menyimpan pengajuan reset password yang dikirim customer dari
-- halaman publik /lupa-password. Tidak ada token di tabel ini —
-- token tetap di customer_password_resets dan hanya dibuat admin
-- saat memproses permintaan lewat dashboard.
--
-- Aman untuk database existing: idempoten (IF NOT EXISTS), tidak
-- mengubah atau menghapus data, tidak menyentuh customer_password_resets.
--
-- Jalankan SETELAH disetujui (tidak dijalankan otomatis):
--   psql -U postgres -d studio_craft -f database/migrations/005_password_reset_requests.sql
-- =====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS password_reset_requests (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email        text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

-- Untuk rate limit per email (hitung permintaan dalam 1 jam terakhir)
-- dan daftar permintaan di dashboard admin.
CREATE INDEX IF NOT EXISTS password_reset_requests_email_idx
  ON password_reset_requests (email, created_at);

COMMIT;
