import { Pool } from "pg";
import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const g = globalThis as unknown as { _pool?: Pool };
export const pool = g._pool ?? (g._pool = new Pool({ connectionString: process.env.DATABASE_URL }));

const SECRET = process.env.ADMIN_SECRET ?? "";
const sign = (v: string) => crypto.createHmac("sha256", SECRET).update(v).digest("hex");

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
  });
}

export async function destroySession() {
  (await cookies()).delete("admin_session");
}

export async function getAdmin() {
  const raw = (await cookies()).get("admin_session")?.value;
  if (!raw || !SECRET) return null;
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

// Ubah status pesanan + pembayaran + catat log, dalam satu transaksi
export async function setVerification(code: string, adminId: string, approve: boolean, reason?: string) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const o = await c.query("SELECT id, status FROM orders WHERE order_code=$1 FOR UPDATE", [code]);
    const order = o.rows[0];
    if (!order || order.status !== "awaiting_verification") throw new Error("Pesanan tidak dalam status menunggu verifikasi");
    const newOrderStatus = approve ? "confirmed" : "pending_payment";
    await c.query(
      `UPDATE payments SET status=$1, verified_by=$2, verified_at=now(), reject_reason=$3
       WHERE id=(SELECT id FROM payments WHERE order_id=$4 ORDER BY created_at DESC LIMIT 1)`,
      [approve ? "verified" : "rejected", adminId, approve ? null : reason ?? null, order.id]
    );
    await c.query("UPDATE orders SET status=$1 WHERE id=$2", [newOrderStatus, order.id]);
       await c.query(
      "INSERT INTO order_status_logs (id, order_id, from_status, to_status, changed_by) VALUES (gen_random_uuid(),$1,$2,$3,$4)",
      [order.id, order.status, newOrderStatus, adminId]
    );
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}