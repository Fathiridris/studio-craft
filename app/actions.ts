"use server";

import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { getOpenBatch } from "@/lib/queries";
import { getCustomer } from "@/lib/customer-auth";

type OrderInput = {
  productId: string;
  sizeId: string;
  beadIds: string[];
  customerName: string;
  customerPhone: string;
  customerNote: string;
  paymentMethod: "cash" | "qris";
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHONE = /^(\+?62|0)8[1-9][0-9]{6,11}$/;

const fail = (message: string) => ({ ok: false as const, message });

async function explainError(e: unknown): Promise<string> {
  const msg = e instanceof Error ? e.message : "";
  if (msg.startsWith("STOCK_INSUFFICIENT:")) {
    const id = msg.split(":")[1]?.trim() ?? "";
    let name = "salah satu manik";
    if (UUID.test(id)) {
      const r = await pool.query("SELECT name FROM beads WHERE id = $1", [id]);
      if (r.rows[0]?.name) name = r.rows[0].name;
    }
    return `Maaf, stok ${name} tidak mencukupi silakan ubah rangkaianmu`;
  }
  if (msg.startsWith("BATCH_CLOSED")) return "Pre-order sedang tidak dibuka.";
  if (msg.startsWith("CAPACITY_EXCEEDED")) return "Rangkaian melebihi kapasitas ukuran yang dipilih.";
  if (msg.startsWith("INVALID_PRODUCT_OR_SIZE")) return "Produk atau ukuran tidak valid.";
  console.error(e);
  return "Terjadi kesalahan saat membuat pesanan. Coba lagi sebentar lagi.";
}

export async function createOrderAction(input: OrderInput) {
  const beadIds = Array.isArray(input?.beadIds) ? input.beadIds : [];
  if (
    !UUID.test(input?.productId ?? "") ||
    !UUID.test(input?.sizeId ?? "") ||
    beadIds.length === 0 ||
    beadIds.length > 100 ||
    !beadIds.every((id) => typeof id === "string" && UUID.test(id))
  ) {
    return fail("Data rangkaian tidak valid.");
  }
  if (input.paymentMethod !== "cash" && input.paymentMethod !== "qris") {
    return fail("Pilih metode pembayaran.");
  }

  const name = (input.customerName ?? "").trim();
  const phone = (input.customerPhone ?? "").replace(/[\s-]/g, "");
  const note = (input.customerNote ?? "").trim().slice(0, 300);
  if (name.length < 2 || name.length > 60) return fail("Nama harus 2-60 karakter");
  if (!PHONE.test(phone)) return fail("Nomor WhatsApp tidak valid, contoh: 081234567890");

  const batch = await getOpenBatch();
  if (!batch) return fail("Pre-order belum dibuka atau sudah ditutup");

  const customer = await getCustomer();
  if (!customer) return fail("Silakan login terlebih dahulu untuk melanjutkan pemesanan");

  let code: string;
  try {
    const { rows } = await pool.query(
      "SELECT out_order_code FROM create_order($1, $2, $3, $4, $5, $6, $7, $8::uuid[])",
      [batch.id, input.productId, input.sizeId, name, phone, note || null, input.paymentMethod, beadIds]
    );
    code = rows[0].out_order_code;
    if (customer) {
      await pool.query("UPDATE orders SET customer_id = $1 WHERE order_code = $2", [customer.id, code]);
    }
  } catch (e) {
    return fail(await explainError(e));
  }

  redirect(`/pesanan/${code}`);
}
type MaterialOrderInput = {
  productId: string;
  sizeId: string;
  items: {
    componentId: string;
    variantId: string;
    quantity: number;
    lengthCm?: number | null;
  }[];
  customerName: string;
  customerPhone: string;
  customerNote: string;
  paymentMethod: "cash" | "qris";
};

export async function createMaterialOrderAction(input: MaterialOrderInput) {
  const items = Array.isArray(input?.items) ? input.items : [];

  if (
    !UUID.test(input?.productId ?? "") ||
    !UUID.test(input?.sizeId ?? "") ||
    items.length === 0 ||
    items.length > 100 ||
    !items.every(
      (item) =>
        UUID.test(item?.componentId ?? "") &&
        UUID.test(item?.variantId ?? "") &&
        Number.isInteger(item?.quantity) &&
        item.quantity > 0 &&
        (item.lengthCm == null ||
          (typeof item.lengthCm === "number" &&
            Number.isFinite(item.lengthCm) &&
            item.lengthCm > 0))
    )
  ) {
    return fail("Data bahan atau komponen tidak valid.");
  }

  if (input.paymentMethod !== "cash" && input.paymentMethod !== "qris") {
    return fail("Pilih metode pembayaran.");
  }

  const name = (input.customerName ?? "").trim();
  const phone = (input.customerPhone ?? "").replace(/[\s-]/g, "");
  const note = (input.customerNote ?? "").trim().slice(0, 300);

  if (name.length < 2 || name.length > 60) {
    return fail("Nama harus 2-60 karakter.");
  }

  if (!PHONE.test(phone)) {
    return fail("Nomor WhatsApp tidak valid, contoh: 081234567890");
  }

  const batch = await getOpenBatch();
  if (!batch) return fail("Pre-order belum dibuka atau sudah ditutup.");

  const customer = await getCustomer();
  if (!customer) {
    return fail("Silakan login terlebih dahulu untuk melanjutkan pemesanan.");
  }

  try {
    const payload = items.map((item) => ({
      component_id: item.componentId,
      variant_id: item.variantId,
      quantity: item.quantity,
      length_cm: item.lengthCm ?? null,
    }));

    const { rows } = await pool.query(
      `SELECT *
       FROM create_material_order(
         $1, $2, $3, $4, $5, $6, $7, $8::jsonb
       )`,
      [
        batch.id,
        input.productId,
        input.sizeId,
        name,
        phone,
        note || null,
        input.paymentMethod,
        JSON.stringify(payload),
      ]
    );

    const code = rows[0]?.created_order_code;

    if (!code) {
      return fail("Pesanan gagal dibuat. Silakan coba lagi.");
    }

    await pool.query(
      "UPDATE orders SET customer_id = $1 WHERE order_code = $2",
      [customer.id, code]
    );

    redirect(`/pesanan/${code}`);
  } catch (e) {
    return fail(await explainError(e));
  }
}
