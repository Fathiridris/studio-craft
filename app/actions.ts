
"use server";

import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { getOpenBatch } from "@/lib/queries";
import { getCustomer } from "@/lib/customer-auth";

type MaterialOrderInput = {
  productId: string;
  sizeId: string;
  items: {
    componentId: string;
    variantId: string | null;
    quantity: number;
    lengthCm?: number | null;
    isAutomatic?: boolean;
  }[];
  customerName: string;
  customerPhone: string;
  customerNote: string;
  paymentMethod: "cash" | "qris";
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PHONE = /^(\+?62|0)8[1-9][0-9]{6,11}$/;

const fail = (message: string) => ({
  ok: false as const,
  message,
});

async function explainError(e: unknown): Promise<string> {
  const msg = e instanceof Error ? e.message : "";

  if (
    msg.startsWith("STOCK_INSUFFICIENT") ||
    msg.startsWith("STOCK_LENGTH_INSUFFICIENT")
  ) {
    const match = msg.match(
      /(?:STOCK_INSUFFICIENT|STOCK_LENGTH_INSUFFICIENT):\s*([0-9a-f-]{36})/i
    );

    if (match && UUID.test(match[1])) {
      const r = await pool.query(
        `SELECT m.name AS material_name, mv.variant_name, mv.color_name
         FROM material_variants mv
         JOIN materials m ON m.id = mv.material_id
         WHERE mv.id = $1`,
        [match[1]]
      );

      const variant = r.rows[0];

      if (variant) {
        const name = [
          variant.material_name,
          variant.variant_name,
          variant.color_name,
        ]
          .filter(Boolean)
          .join(" ");

        return `Maaf, stok ${name} tidak mencukupi. Silakan ubah pilihan materialmu.`;
      }
    }

    return "Maaf, stok material tidak mencukupi atau sudah tidak tersedia. Silakan ubah pilihan materialmu.";
  }

  if (msg.startsWith("VARIANT_NOT_FOUND")) {
    return "Material yang dipilih sudah tidak tersedia. Silakan muat ulang halaman dan coba lagi.";
  }

  if (msg.startsWith("INVALID_MATERIAL_LENGTH")) {
    return "Konfigurasi material tidak valid. Silakan muat ulang halaman dan coba lagi.";
  }

  if (msg.startsWith("BATCH_CLOSED")) {
    return "Pre-order sedang tidak dibuka.";
  }

  if (msg.startsWith("COMPONENT_MIN_NOT_MET")) {
    return "Komposisi bawaan belum lengkap. Periksa kembali pilihan bahanmu.";
  }

  if (msg.startsWith("COMPONENT_MAX_EXCEEDED")) {
    return "Jumlah salah satu bahan melebihi batas. Kurangi pilihanmu.";
  }

  if (msg.startsWith("CAPACITY_EXCEEDED")) {
    return "Rangkaian melebihi kapasitas ukuran yang dipilih.";
  }

  if (msg.startsWith("INVALID_PRODUCT_OR_SIZE")) {
    return "Produk atau ukuran tidak valid.";
  }

  console.error(e);
  return "Terjadi kesalahan saat membuat pesanan. Coba lagi sebentar lagi.";
}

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
        (item?.variantId == null || UUID.test(item.variantId)) &&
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

  if (!batch) {
    return fail("Pre-order belum dibuka atau sudah ditutup.");
  }

  const customer = await getCustomer();

  if (!customer) {
    return fail("Silakan login terlebih dahulu untuk melanjutkan pemesanan.");
  }

  const payload = items.map((item) => ({
    component_id: item.componentId,
    variant_id: item.variantId,
    quantity: item.quantity,
    length_cm: item.lengthCm ?? null,
    is_automatic: item.isAutomatic ?? false,
  }));

  let code: string;

  try {
    const { rows } = await pool.query(
      `SELECT *
       FROM create_material_order(
         $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10
       )`,
      [
        batch.id,
        input.productId,
        input.sizeId,
        1,
        name,
        phone,
        note || null,
        input.paymentMethod,
        JSON.stringify(payload),
        customer.id,
      ]
    );

    code = rows[0]?.created_order_code;

    if (!code) {
      return fail("Pesanan gagal dibuat. Silakan coba lagi.");
    }
  } catch (e) {
    return fail(await explainError(e));
  }

  redirect(`/pesanan/${code}`);
}
