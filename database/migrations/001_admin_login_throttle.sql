-- =====================================================================
-- Studio Craft — migrasi: throttle login admin
-- Menyimpan hitungan gagal login per email di database agar rate
-- limiting tetap berlaku di deployment serverless (banyak instance,
-- tidak ada memori bersama).
--
-- Jalankan SETELAH disetujui (tidak dijalankan otomatis):
--   psql -U postgres -d studio_craft -f database/migrations/001_admin_login_throttle.sql
--
-- Dipakai oleh app/admin/lib.ts (loginAllowed / recordLoginFailure /
-- clearLoginFailures). Tanpa tabel ini, pembatasan dilewati (fail-open)
-- dan login tetap berfungsi.
-- =====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS admin_login_throttle (
  email        text PRIMARY KEY,          -- email yang dikirim di form login (sudah lowercase)
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  window_start timestamptz NOT NULL DEFAULT now()
);

COMMIT;
