"use server";

import { redirect } from "next/navigation";
import { pool, requireAdmin } from "./lib";

// Status yang boleh diubah lewat tombol di halaman detail pesanan.
// (Setujui / tolak bukti bayar tetap lewat setVerification di lib.ts.)
const ALLOWED = new Set(["confirmed", "in_production", "ready", "completed", "cancelled"]);

export async function confirmCashPayment(formData: FormData) {
  const admin = await requireAdmin();
  const code = String(formData.get("code") ?? "");

  if (!/^SC-[A-Z2-9]{6}$/.test(code)) {
    throw new Error("Permintaan tidak valid");
  }

  let errMsg = "";

  try {
    const { rows } = await pool.query(
      `WITH target_order AS (
        SELECT id
        FROM orders
        WHERE order_code = $1
          AND payment_method = 'cash'
          AND status NOT IN ('cancelled', 'expired')
        FOR UPDATE
      ),
      updated_payment AS (
        UPDATE payments p
        SET status = 'verified',
            verified_by = $2,
            verified_at = now()
        FROM target_order t
        WHERE p.order_id = t.id
          AND p.method = 'cash'
          AND p.status = 'pending'
        RETURNING p.order_id
      ),
      updated_order AS (
        UPDATE orders o
        SET paid_at = COALESCE(o.paid_at, now()),
            updated_at = now()
        FROM updated_payment p
        WHERE o.id = p.order_id
        RETURNING o.id
      )
      SELECT id FROM updated_order`,
      [code, admin.id]
    );

    if (!rows[0]) {
      throw new Error("PAYMENT_NOT_PENDING");
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";

    errMsg = msg.includes("PAYMENT_NOT_PENDING")
      ? "Pembayaran tidak ditemukan atau sudah dikonfirmasi."
      : "Gagal mengonfirmasi pembayaran COD.";

    if (!msg.includes("PAYMENT_NOT_PENDING")) {
      console.error(e);
    }
  }

  redirect(
    errMsg
      ? `/admin/pesanan/${code}?err=${encodeURIComponent(errMsg)}`
      : `/admin/pesanan/${code}`
  );
}

export async function changeOrderStatus(formData: FormData) {
  const admin = await requireAdmin();
  const code = String(formData.get("code") ?? "");
  const to = String(formData.get("to") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 200) || null;

  if (!/^SC-[A-Z2-9]{6}$/.test(code) || !ALLOWED.has(to)) {
    throw new Error("Permintaan tidak valid");
  }

  let errMsg = "";
  try {
    const { rows } = await pool.query("SELECT id FROM orders WHERE order_code = $1", [code]);
    if (!rows[0]) throw new Error("NOT_FOUND");
    await pool.query("SELECT change_order_status($1, $2, $3, $4)", [
      rows[0].id,
      to,
      admin.id,
      to === "cancelled" ? reason : null,
    ]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    errMsg = msg.includes("INVALID_TRANSITION")
      ? "Status pesanan sudah berubah. Muat ulang halaman."
      : "Gagal mengubah status pesanan.";
    if (!msg.includes("INVALID_TRANSITION")) console.error(e);
  }

  redirect(
    errMsg
      ? `/admin/pesanan/${code}?err=${encodeURIComponent(errMsg)}`
      : `/admin/pesanan/${code}`
  );
}
