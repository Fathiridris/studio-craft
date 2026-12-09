import { afterAll, beforeAll, describe, it, expect } from "vitest";
import { randomBytes } from "node:crypto";
import { createHash } from "node:crypto";
import { pool } from "./db";
import {
  hashPassword,
  verifyPassword,
  createPasswordResetToken,
  consumePasswordResetToken,
  invalidateCustomerSessions,
  recordPasswordResetRequest,
} from "./customer-auth";

// Test alur reset password self-service. Memakai database sungguhan
// (DATABASE_URL) dengan data test berprefiks khusus dan dibersihkan
// di akhir. Token yang diuji dibuat lewat API publik, bukan hardcoded.

const EMAIL = `reset-test-${randomBytes(6).toString("hex")}@example.com`;
const OLD_PASSWORD = "password-lama-123";
const NEW_PASSWORD = "password-baru-456";

let customerId: string;
const createdSessionHashes: string[] = [];

async function insertSession(customerId: string) {
  const tokenHash = createHash("sha256").update(randomBytes(32)).digest("hex");
  createdSessionHashes.push(tokenHash);
  await pool.query(
    `INSERT INTO customer_sessions (token_hash, customer_id, expires_at)
     VALUES ($1, $2, now() + interval '1 day')`,
    [tokenHash, customerId]
  );
  return tokenHash;
}

beforeAll(async () => {
  const { rows } = await pool.query(
    `INSERT INTO customers (email, full_name, phone, password_hash)
     VALUES ($1, 'Reset Test', null, $2) RETURNING id`,
    [EMAIL, await hashPassword(OLD_PASSWORD)]
  );
  customerId = rows[0].id;
});

afterAll(async () => {
  if (customerId) {
    await pool.query("DELETE FROM password_reset_requests WHERE email = $1", [EMAIL]);
    await pool.query("DELETE FROM customers WHERE id = $1", [customerId]);
  }
  await pool.end();
});

describe("createPasswordResetToken", () => {
  it("email terdaftar: token acak 64 hex, hash tersimpan, bukan token asli", async () => {
    const req = await createPasswordResetToken(EMAIL);
    if (!req.ok) throw new Error(`harus ok, dapat ${req.reason}`);
    expect(req.token).toMatch(/^[0-9a-f]{64}$/);

    const { rows } = await pool.query(
      "SELECT token_hash, used_at FROM customer_password_resets WHERE customer_id = $1",
      [customerId]
    );
    expect(rows).toHaveLength(1);
    // Yang tersimpan hash token, bukan token mentah.
    expect(rows[0].token_hash).not.toBe(req.token);
    expect(rows[0].token_hash).toBe(createHash("sha256").update(req.token).digest("hex"));
    expect(rows[0].used_at).toBeNull();
  });

  it("token berlaku 30 menit", async () => {
    const req = await createPasswordResetToken(EMAIL);
    if (!req.ok) throw new Error(`harus ok, dapat ${req.reason}`);
    const diffMs = req.expiresAt.getTime() - Date.now();
    expect(diffMs).toBeGreaterThan(29 * 60 * 1000);
    expect(diffMs).toBeLessThanOrEqual(30 * 60 * 1000);
  });

  it("email tidak terdaftar: ditolak tanpa membocorkan sesuatu", async () => {
    const req = await createPasswordResetToken("tidak-ada@example.com");
    expect(req).toEqual({ ok: false, reason: "not_found" });
  });

  it("pembuatan token baru menonaktifkan token lama", async () => {
    // Bersihkan riwayat supaya tidak kena rate limit dari test sebelumnya.
    await pool.query("DELETE FROM customer_password_resets WHERE customer_id = $1", [customerId]);
    const first = await createPasswordResetToken(EMAIL);
    if (!first.ok) throw new Error(`harus ok, dapat ${first.reason}`);
    const second = await createPasswordResetToken(EMAIL);
    if (!second.ok) throw new Error(`harus ok, dapat ${second.reason}`);
    expect(second.token).not.toBe(first.token);
    // Token lama sudah ditandai terpakai → tidak bisa dikonsumsi lagi.
    expect(await consumePasswordResetToken(first.token)).toBeNull();
    // Token baru tetap valid.
    expect(await consumePasswordResetToken(second.token)).toBe(customerId);
  });

  it("rate limiting: maksimal 3 permintaan per jam per email", async () => {
    // Sesi sebelumnya menyisakan riwayat; bersihkan agar hitungan mulai nol.
    await pool.query("DELETE FROM customer_password_resets WHERE customer_id = $1", [customerId]);
    expect((await createPasswordResetToken(EMAIL)).ok).toBe(true);
    expect((await createPasswordResetToken(EMAIL)).ok).toBe(true);
    expect((await createPasswordResetToken(EMAIL)).ok).toBe(true);
    const fourth = await createPasswordResetToken(EMAIL);
    expect(fourth).toEqual({ ok: false, reason: "rate_limited" });
  });
});

describe("consumePasswordResetToken", () => {
  it("token valid sekali pakai: konsumsi kedua gagal", async () => {
    await pool.query("DELETE FROM customer_password_resets WHERE customer_id = $1", [customerId]);
    const req = await createPasswordResetToken(EMAIL);
    if (!req.ok) throw new Error(`harus ok, dapat ${req.reason}`);
    expect(await consumePasswordResetToken(req.token)).toBe(customerId);
    expect(await consumePasswordResetToken(req.token)).toBeNull();
  });

  it("token kedaluwarsa ditolak", async () => {
    await pool.query("DELETE FROM customer_password_resets WHERE customer_id = $1", [customerId]);
    const expiredHash = createHash("sha256").update("token-kedaluwarsa-test").digest("hex");
    await pool.query(
      `INSERT INTO customer_password_resets (token_hash, customer_id, expires_at)
       VALUES ($1, $2, now() - interval '1 minute')`,
      [expiredHash, customerId]
    );
    expect(await consumePasswordResetToken("token-kedaluwarsa-test")).toBeNull();
  });

  it("token acak yang tidak ada ditolak", async () => {
    expect(await consumePasswordResetToken(randomBytes(32).toString("hex"))).toBeNull();
    expect(await consumePasswordResetToken("")).toBeNull();
  });
});

describe("recordPasswordResetRequest (pengajuan dari /lupa-password)", () => {
  it("email terdaftar: permintaan tercatat dengan waktu", async () => {
    const res = await recordPasswordResetRequest(EMAIL);
    expect(res).toEqual({ ok: true });
    const { rows } = await pool.query(
      "SELECT email, created_at, processed_at FROM password_reset_requests WHERE email = $1",
      [EMAIL]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].processed_at).toBeNull();
  });

  it("email tidak terdaftar: ditolak dan tidak tercatat", async () => {
    const res = await recordPasswordResetRequest("bukan-customer@example.com");
    expect(res).toEqual({ ok: false, reason: "not_registered" });
    const { rows } = await pool.query(
      "SELECT 1 FROM password_reset_requests WHERE email = $1",
      ["bukan-customer@example.com"]
    );
    expect(rows).toHaveLength(0);
  });

  it("email tidak valid: ditolak", async () => {
    expect(await recordPasswordResetRequest("bukan-email")).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("rate limit: maksimal 3 pengajuan per jam per email", async () => {
    await recordPasswordResetRequest(EMAIL);
    await recordPasswordResetRequest(EMAIL);
    const fourth = await recordPasswordResetRequest(EMAIL);
    expect(fourth).toEqual({ ok: false, reason: "rate_limited" });
  });
});

describe("setelah reset password", () => {
  it("password baru terverifikasi, lama ditolak", async () => {
    const newHash = await hashPassword(NEW_PASSWORD);
    expect(await verifyPassword(NEW_PASSWORD, newHash)).toBe(true);
    expect(await verifyPassword(OLD_PASSWORD, newHash)).toBe(false);
  });

  it("invalidasi session: semua sesi customer lama hapus, customer lain tetap", async () => {
    const mySession = await insertSession(customerId);
    // Customer pembanding dengan satu session.
    const other = await pool.query(
      `INSERT INTO customers (email, full_name, phone, password_hash)
       VALUES ($1, 'Reset Test Lain', null, 'x') RETURNING id`,
      [`reset-test-other-${randomBytes(6).toString("hex")}@example.com`]
    );
    const otherId = other.rows[0].id;
    const otherSession = await insertSession(otherId);

    await invalidateCustomerSessions(customerId);

    const mine = await pool.query(
      "SELECT 1 FROM customer_sessions WHERE token_hash = $1",
      [mySession]
    );
    const theirs = await pool.query(
      "SELECT 1 FROM customer_sessions WHERE token_hash = $1",
      [otherSession]
    );
    expect(mine.rows).toHaveLength(0);
    expect(theirs.rows).toHaveLength(1);

    await pool.query("DELETE FROM customers WHERE id = $1", [otherId]);
  });
});
