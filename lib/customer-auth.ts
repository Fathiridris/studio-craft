import { cookies } from "next/headers";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { pool } from "@/lib/db";
import { sendAdminPasswordResetNotification } from "@/lib/email";

const scrypt = promisify(scryptCb) as unknown as (
  password: string,
  salt: Buffer,
  keylen: number
) => Promise<Buffer>;

const COOKIE = "sc_session";
const SESSION_DAYS = 30;
const sha256 = (t: string) => createHash("sha256").update(t).digest("hex");

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [alg, saltHex, hashHex] = stored.split("$");
  if (alg !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function createSession(customerId: string) {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await pool.query("DELETE FROM customer_sessions WHERE expires_at < now()");
  await pool.query(
    "INSERT INTO customer_sessions (token_hash, customer_id, expires_at) VALUES ($1, $2, $3)",
    [sha256(token), customerId, expires]
  );
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await pool.query("DELETE FROM customer_sessions WHERE token_hash = $1", [sha256(token)]);
  jar.delete(COOKIE);
}

export type Customer = { id: string; email: string; fullName: string; phone: string | null };

export async function getCustomer(): Promise<Customer | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const { rows } = await pool.query(
    `SELECT c.id, c.email, c.full_name, c.phone
       FROM customer_sessions s
       JOIN customers c ON c.id = s.customer_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)]
  );
  const r = rows[0];
  return r ? { id: r.id, email: r.email, fullName: r.full_name, phone: r.phone } : null;
}

// ---------------------------------------------------------------------
// Reset password pelanggan. Dipakai dua jalur: self-service (customer
// minta link lewat /lupa-password, link dikirim via email) dan manual
// (penjual membuat link di panel admin, dikirim lewat WhatsApp).
// Token sekali pakai, berlaku 30 menit, dibatasi maksimal 3 permintaan
// per jam per email. Yang disimpan di database hanya hash token.
// ---------------------------------------------------------------------
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const RESET_RATE_LIMIT = 3;
const RESET_RATE_WINDOW_MS = 60 * 60 * 1000;

export type PasswordResetRequest = { token: string; expiresAt: Date };
export type PasswordResetResult =
  | { ok: true; token: string; expiresAt: Date }
  | { ok: false; reason: "not_found" | "rate_limited" };

export async function createPasswordResetToken(email: string): Promise<PasswordResetResult> {
  const { rows } = await pool.query(
    "SELECT id FROM customers WHERE lower(email) = $1",
    [email]
  );
  const customer = rows[0];
  if (!customer) return { ok: false, reason: "not_found" };

  // Rate limit: hitung token yang dibuat untuk customer ini dalam 1 jam terakhir.
  const { rows: recent } = await pool.query(
    `SELECT count(*)::int AS n FROM customer_password_resets
      WHERE customer_id = $1 AND created_at > now() - ($2::bigint * interval '1 millisecond')`,
    [customer.id, RESET_RATE_WINDOW_MS]
  );
  if ((recent[0]?.n ?? 0) >= RESET_RATE_LIMIT) return { ok: false, reason: "rate_limited" };

  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
  // Tandai token lama milik customer ini sebagai terpakai supaya link
  // lama tidak berlaku. Riwayat barisnya dipertahankan sebagai dasar
  // hitungan rate limit (jangan DELETE — riwayat created_at harus ada).
  await pool.query(
    "UPDATE customer_password_resets SET used_at = now() WHERE customer_id = $1 AND used_at IS NULL",
    [customer.id]
  );
  await pool.query(
    `INSERT INTO customer_password_resets (token_hash, customer_id, expires_at)
     VALUES ($1, $2, $3)`,
    [sha256(token), customer.id, expiresAt]
  );
  return { ok: true, token, expiresAt };
}

// Pakai token sekali: valid, belum terpakai, belum kedaluwarsa.
// Mengembalikan id customer, lalu token ditandai terpakai.
export async function consumePasswordResetToken(token: string): Promise<string | null> {
  if (!token || token.length > 128) return null;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `SELECT customer_id FROM customer_password_resets
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        FOR UPDATE`,
      [sha256(token)]
    );
    const row = rows[0];
    if (!row) {
      await client.query("ROLLBACK");
      return null;
    }
    await client.query(
      "UPDATE customer_password_resets SET used_at = now() WHERE token_hash = $1",
      [sha256(token)]
    );
    await client.query("COMMIT");
    return row.customer_id;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// Invalidasi semua session customer (dipakai setelah reset password
// berhasil supaya sesi lama di perangkat mana pun tidak berlaku lagi).
export async function invalidateCustomerSessions(customerId: string) {
  await pool.query("DELETE FROM customer_sessions WHERE customer_id = $1", [customerId]);
}

// ---------------------------------------------------------------------
// Permintaan reset password dari customer (/lupa-password). Hanya
// mencatat pengajuan — token tidak dibuat di sini; admin yang
// memproses lewat dashboard. Yang tercatat hanya email dan waktu;
// respons ke customer selalu generik agar email tak bisa ditebak.
// ---------------------------------------------------------------------
export type ResetRequestResult = { ok: true } | { ok: false; reason: "invalid" | "not_registered" | "rate_limited" };

const REQUEST_RATE_LIMIT = 3;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function recordPasswordResetRequest(email: string): Promise<ResetRequestResult> {
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normalized) || normalized.length > 120) {
    return { ok: false, reason: "invalid" };
  }

  const { rows: customer } = await pool.query(
    "SELECT id FROM customers WHERE lower(email) = $1",
    [normalized]
  );
  if (!customer[0]) return { ok: false, reason: "not_registered" };

  // Rate limit: maksimal 3 pengajuan per jam per email.
  const { rows: recent } = await pool.query(
    `SELECT count(*)::int AS n FROM password_reset_requests
      WHERE email = $1 AND created_at > now() - interval '1 hour'`,
    [normalized]
  );
  if ((recent[0]?.n ?? 0) >= REQUEST_RATE_LIMIT) return { ok: false, reason: "rate_limited" };

  await pool.query("INSERT INTO password_reset_requests (email) VALUES ($1)", [normalized]);

  // Notifikasi email ke admin, hanya setelah INSERT berhasil. Batas tunggu
  // NOTIFY_WAIT_MS menjaga respons pelanggan tetap cepat; kegagalan SMTP
  // tidak pernah menggagalkan pencatatan (sendAdminPasswordResetNotification
  // tidak melempar exception, dan database tetap sumber kebenaran —
  // permintaan tetap tampil di dashboard admin walau email gagal).
  // Isi notifikasi tidak pernah memuat token, password, atau link reset.
  await waitAtMost(
    sendAdminPasswordResetNotification(normalized, new Date()),
    NOTIFY_WAIT_MS
  );

  return { ok: true };
}

// Batas tunggu notifikasi: SMTP sendiri sudah punya timeout ketat di
// lib/email.ts, race ini memastikan worst-case respons pelanggan maksimal
// NOTIFY_WAIT_MS lebih lama. Timer di-unref agar tidak menahan event loop
// (penting saat test dan serverless).
const NOTIFY_WAIT_MS = 5000;

function waitAtMost(p: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(), ms);
    timer.unref?.();
    p.finally(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}
