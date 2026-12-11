import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { saveProof } from "@/lib/proof-storage";
import { getCustomer } from "@/lib/customer-auth";

const MAX_BYTES = 3 * 1024 * 1024;
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function looksLikeImage(buf: Buffer, type: string) {
  if (type === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (type === "image/png") return buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (type === "image/webp")
    return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  return false;
}

const reply = (ok: boolean, message: string, status = 200) =>
  NextResponse.json({ ok, message }, { status });

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code: raw } = await ctx.params;
  const code = decodeURIComponent(raw).toUpperCase();
  if (!/^SC-[A-Z2-9]{6}$/.test(code)) return reply(false, "Kode pesanan tidak valid.", 400);

  const form = await request.formData();
  const file = form.get("proof");
  if (!(file instanceof File) || file.size === 0) return reply(false, "Pilih foto bukti bayar dulu.", 400);
  if (file.size > MAX_BYTES) return reply(false, "Ukuran foto maksimal 3 MB.", 400);
  const ext = EXT[file.type];
  if (!ext) return reply(false, "Format harus JPG, PNG, atau WEBP.", 400);
  const buf = Buffer.from(await file.arrayBuffer());
  if (!looksLikeImage(buf, file.type)) return reply(false, "File bukan gambar yang valid.", 400);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const o = await client.query(
      `SELECT id, status, payment_method, expires_at, customer_id FROM orders WHERE order_code = $1 FOR UPDATE`,
      [code]
    );
    const order = o.rows[0];
    if (!order) {
      await client.query("ROLLBACK");
      return reply(false, "Pesanan tidak ditemukan.", 404);
    }
    if (order.payment_method !== "qris" || order.status !== "pending_payment") {
      await client.query("ROLLBACK");
      return reply(false, "Pesanan ini tidak sedang menunggu bukti bayar QRIS.", 409);
    }
    if (order.expires_at && new Date(order.expires_at) < new Date()) {
      await client.query("ROLLBACK");
      return reply(false, "Batas waktu pembayaran sudah lewat.", 409);
    }
    // Pesanan milik akun customer hanya boleh di-upload pemiliknya.
    // Pesanan tanpa akun (guest) tetap mengandalkan kode pesanan, sesuai
    // aturan bisnis yang sudah ada.
    if (order.customer_id) {
      const customer = await getCustomer();
      if (!customer || customer.id !== order.customer_id) {
        await client.query("ROLLBACK");
        return reply(false, "Bukti bayar hanya bisa diunggah pemilik pesanan.", 403);
      }
    }

    const filename = `${order.id}-${Date.now()}.${ext}`;
    await saveProof(`payment-proofs/${filename}`, buf);

    await client.query(
      `UPDATE payments SET proof_url = $1 WHERE order_id = $2 AND status = 'pending'`,
      [`payment-proofs/${filename}`, order.id]
    );
    await client.query(`SELECT change_order_status($1, 'awaiting_verification', NULL)`, [order.id]);
    await client.query("COMMIT");
    return reply(true, "Bukti bayar diterima.");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(e);
    return reply(false, "Terjadi kesalahan di server. Coba lagi.", 500);
  } finally {
    client.release();
  }
}