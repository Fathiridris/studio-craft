"use server";

import { redirect } from "next/navigation";
import { pool, requireAdmin } from "./lib";

// Status yang boleh diubah lewat tombol di halaman detail pesanan.
// (Setujui / tolak bukti bayar tetap lewat setVerification di lib.ts.)
const ALLOWED = new Set(["confirmed", "in_production", "ready", "completed", "cancelled"]);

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
