import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { pool } from "@/lib/db";

// Pool database bersama (lib/db) diekspor ulang agar seluruh modul admin
// memakai koneksi yang sama dan tidak ada Pool kedua yang dibuat.
export { pool };

// ADMIN_SECRET wajib tersedia: tanpa fallback, tanpa nilai default, tanpa
// pembuatan otomatis. Dibaca saat dipakai (bukan saat modul diimpor) supaya
// production build tidak gagal ketika environment variable belum ada. Jika
// tidak tersedia, createSession gagal (login tidak bisa membuat session)
// dan getAdmin menolak semua session — sistem fail closed.
const sign = (v: string) =>
  crypto.createHmac("sha256", adminSecret()).update(v).digest("hex");

function adminSecret(): string {
  const secret = process.env.ADMIN_SECRET;
  if (!secret) throw new Error("ADMIN_SECRET belum dikonfigurasi");
  return secret;
}

export function verifyPassword(password: string, stored: string) {
  const [alg, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const h = crypto.scryptSync(password, salt, 64).toString("hex");
  return h.length === hash.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(hash));
}

export async function createSession(adminId: string) {
  const exp = Date.now() + 1000 * 60 * 60 * 12; // 12 jam
  const value = `${adminId}.${exp}`;
  (await cookies()).set("admin_session", `${value}.${sign(value)}`, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 12,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function destroySession() {
  (await cookies()).delete("admin_session");
}

// Hash password admin. Format sama dengan scripts/create-admin.mjs:
// "scrypt$<salt hex>$<hash hex>"; verifyPassword memakai salt sebagai
// string hex secara langsung (bukan di-decode), jadi jangan ubah format.
export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

// Hash dummy (salt acak, bukan kredensial, tidak terhubung ke akun mana
// pun) untuk menyetarkan kerja scrypt saat email login tidak ditemukan,
// sehingga waktu respons tidak membocorkan keberadaan email admin.
const DUMMY_HASH = hashPassword(crypto.randomBytes(32).toString("hex"));
export { DUMMY_HASH };

// ---------------------------------------------------------------------
// Rate limiting login admin.
// State disimpan di database (tabel admin_login_throttle, lihat
// database/migrations/001_admin_login_throttle.sql) supaya tetap berlaku
// di deployment serverless yang punya banyak instance tanpa memori bersama.
// Jika tabel belum dimigrasikan (error 42P01), pembatasan dilewati agar
// login tidak rusak — jalankan migrasi untuk mengaktifkannya.
// ---------------------------------------------------------------------
const LOGIN_MAX_FAILURES = 5;
const LOGIN_WINDOW_MINUTES = 15;

function isMissingTable(e: unknown) {
  return typeof e === "object" && e !== null && "code" in e &&
    (e as { code?: string }).code === "42P01";
}

export async function loginAllowed(email: string) {
  try {
    const { rows } = await pool.query(
      "SELECT failed_count, window_start FROM admin_login_throttle WHERE email = $1",
      [email]
    );
    const r = rows[0];
    if (!r) return true;
    if (Date.now() - new Date(r.window_start).getTime() > LOGIN_WINDOW_MINUTES * 60_000) return true;
    return r.failed_count < LOGIN_MAX_FAILURES;
  } catch (e) {
    if (isMissingTable(e)) return true;
    throw e;
  }
}

export async function recordLoginFailure(email: string) {
  try {
    await pool.query(
      `INSERT INTO admin_login_throttle (email, failed_count, window_start)
       VALUES ($1, 1, now())
       ON CONFLICT (email) DO UPDATE SET
         failed_count = CASE
           WHEN admin_login_throttle.window_start < now() - make_interval(mins => $2)
           THEN 1 ELSE admin_login_throttle.failed_count + 1 END,
         window_start = CASE
           WHEN admin_login_throttle.window_start < now() - make_interval(mins => $2)
           THEN now() ELSE admin_login_throttle.window_start END`,
      [email, LOGIN_WINDOW_MINUTES]
    );
  } catch (e) {
    if (!isMissingTable(e)) throw e;
  }
}

export async function clearLoginFailures(email: string) {
  try {
    await pool.query("DELETE FROM admin_login_throttle WHERE email = $1", [email]);
  } catch (e) {
    if (!isMissingTable(e)) throw e;
  }
}

export async function getAdmin() {
  const raw = (await cookies()).get("admin_session")?.value;
  // Fail closed: tanpa ADMIN_SECRET tidak ada session yang dianggap valid.
  if (!raw || !process.env.ADMIN_SECRET) return null;
  const [id, exp, sig] = raw.split(".");
  if (!id || !exp || !sig) return null;
  const expected = sign(`${id}.${exp}`);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (Number(exp) < Date.now()) return null;
  const r = await pool.query("SELECT id, full_name FROM admins WHERE id=$1 AND is_active=true", [id]);
  return r.rows[0] as { id: string; full_name: string } | undefined ?? null;
}

export async function requireAdmin() {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

// Setujui / tolak bukti bayar lewat fungsi database (stok, log, dan paid_at diurus di sana)
export async function setVerification(code: string, adminId: string, approve: boolean, reason?: string) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const o = await c.query("SELECT id, status FROM orders WHERE order_code=$1 FOR UPDATE", [code]);
    const order = o.rows[0];
    if (!order || order.status !== "awaiting_verification") {
      throw new Error("Pesanan tidak dalam status menunggu verifikasi");
    }
    await c.query("SELECT change_order_status($1, $2, $3, $4)", [
      order.id,
      approve ? "confirmed" : "cancelled",
      adminId,
      approve ? null : reason ?? null,
    ]);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}