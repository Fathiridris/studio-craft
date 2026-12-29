"use server";

import { revalidatePath } from "next/cache";
import { pool, requireAdmin } from "../lib";
import { saveVariantImage } from "@/lib/variant-image-storage";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const HEX = /^#[0-9a-f]{6}$/i;

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

function imageExtension(buf: Buffer) {
  if (buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
  if (buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "png";
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

function textField(data: FormData, key: string, max = 120) {
  const value = String(data.get(key) ?? "").trim();

  if (!value || value.length > max) {
    throw new Error(`${key} tidak valid.`);
  }
  return value;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function refresh() {
  revalidatePath("/admin/material");
  revalidatePath("/admin/katalog");
  revalidatePath("/builder");
}

export async function createMaterialCategory(data: FormData) {
  await requireAdmin();

  const name = textField(data, "name", 80);

  await pool.query(
    `INSERT INTO material_categories (name, slug)
     VALUES ($1, $2)
     ON CONFLICT (slug)
     DO UPDATE SET name = EXCLUDED.name, updated_at = now()`,
    [name, slugify(name)]
  );

  refresh();
}

export async function createMaterial(data: FormData) {
  await requireAdmin();

  const name = textField(data, "name", 100);
  const inventoryMode = String(data.get("inventoryMode") ?? "");
  const pricingMode = String(data.get("pricingMode") ?? "");
  const categoryIds = data.getAll("categoryIds").map(String);

  if (!["piece", "unit_length"].includes(inventoryMode)) {
    throw new Error("Mode stok tidak valid.");
  }

  if (!["per_piece", "per_cm"].includes(pricingMode)) {
    throw new Error("Mode harga tidak valid.");
  }

  if (categoryIds.some((id) => !UUID.test(id))) {
    throw new Error("Kategori tidak valid.");
  }

  if (inventoryMode === "unit_length" && pricingMode !== "per_cm") {
    throw new Error("Material berbasis panjang harus menggunakan harga per cm.");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const inserted = await client.query(
      `INSERT INTO materials (name, slug, inventory_mode, pricing_mode)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [name, slugify(name), inventoryMode, pricingMode]
    );

    for (const categoryId of categoryIds) {
      await client.query(
        `INSERT INTO material_category_map (material_id, category_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [inserted.rows[0].id, categoryId]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  refresh();
}

export async function createMaterialVariant(data: FormData) {
  await requireAdmin();

  const materialId = textField(data, "materialId");
  const code = textField(data, "code", 60)
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "-");

  const variantName = textField(data, "variantName", 100);
  const colorName = String(data.get("colorName") ?? "").trim() || null;
  const colorHex = String(data.get("colorHex") ?? "").trim() || null;

  const widthRaw = String(data.get("widthMm") ?? "").trim();
  const widthMm = widthRaw ? Number(widthRaw) : null;

  const priceRaw = String(data.get("price") ?? "").trim();
  const price = priceRaw === "" ? 0 : Number(priceRaw);
  const priceConfigured = priceRaw !== "";

  const stockQty = Number(data.get("stockQty"));
  const initialLengthCm = Number(data.get("initialLengthCm"));

  if (!UUID.test(materialId)) {
    throw new Error("Material tidak valid.");
  }

  if (colorHex && !HEX.test(colorHex)) {
    throw new Error("Kode warna harus HEX.");
  }

  if (
    widthMm !== null &&
    (!Number.isFinite(widthMm) || widthMm <= 0 || widthMm > 100)
  ) {
    throw new Error("Ukuran tidak valid.");
  }

  if (!Number.isSafeInteger(price) || price < 0) {
    throw new Error("Harga tidak valid.");
  }

  if (
    !Number.isSafeInteger(stockQty) ||
    stockQty < 0 ||
    stockQty > 10000
  ) {
    throw new Error("Jumlah stok tidak valid.");
  }

  const material = await pool.query(
    "SELECT inventory_mode FROM materials WHERE id = $1",
    [materialId]
  );

  if (!material.rowCount) {
    throw new Error("Material tidak ditemukan.");
  }

  const isLength = material.rows[0].inventory_mode === "unit_length";

  if (
    isLength &&
    (!Number.isFinite(initialLengthCm) ||
      initialLengthCm <= 0 ||
      initialLengthCm > 100000)
  ) {
    throw new Error("Panjang setiap unit tali harus diisi.");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const inserted = await client.query(
      `INSERT INTO material_variants
        (material_id, code, variant_name, color_name, color_hex,
         width_mm, price, price_configured, stock_qty)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id`,
      [
        materialId,
        code,
        variantName,
        colorName,
        colorHex,
        widthMm,
        price,
        priceConfigured,
        isLength ? 0 : stockQty,
      ]
    );

    if (isLength && stockQty > 0) {
      for (let i = 1; i <= stockQty; i++) {
        await client.query(
          `INSERT INTO material_stock_units
            (variant_id, stock_code, initial_length_cm, remaining_length_cm)
           VALUES ($1, $2, $3, $3)`,
          [
            inserted.rows[0].id,
            `${code}-${String(i).padStart(3, "0")}`,
            initialLengthCm,
          ]
        );
      }
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  refresh();
}

export async function updateMaterialVariant(data: FormData) {
  await requireAdmin();

  const variantId = textField(data, "variantId");
  const variantName = textField(data, "variantName", 100);
  const colorName = String(data.get("colorName") ?? "").trim() || null;
  const colorHex = String(data.get("colorHex") ?? "").trim() || null;

  const price = Number(data.get("price"));
  const widthRaw = String(data.get("widthMm") ?? "").trim();
  const widthMm = widthRaw ? Number(widthRaw) : null;

  if (!UUID.test(variantId)) {
    throw new Error("ID varian tidak valid.");
  }

  if (colorHex && !HEX.test(colorHex)) {
    throw new Error("Kode warna harus HEX.");
  }

  if (!Number.isSafeInteger(price) || price < 0) {
    throw new Error("Harga tidak valid.");
  }

  if (
    widthMm !== null &&
    (!Number.isFinite(widthMm) || widthMm <= 0 || widthMm > 100)
  ) {
    throw new Error("Ukuran tidak valid.");
  }

  const result = await pool.query(
    `UPDATE material_variants
     SET variant_name=$1,
         color_name=$2,
         color_hex=$3,
         width_mm=$4,
         price=$5,
         price_configured=true,
         updated_at=now()
     WHERE id=$6
     RETURNING id`,
    [variantName, colorName, colorHex, widthMm, price, variantId]
  );

  if (!result.rowCount) {
    throw new Error("Varian tidak ditemukan.");
  }

  refresh();
}


export async function toggleMaterialVariant(data: FormData) {
  await requireAdmin();

  const variantId = textField(data, "variantId");
  const active = String(data.get("active") ?? "");

  if (
    !UUID.test(variantId) ||
    !["true", "false"].includes(active)
  ) {
    throw new Error("Data status tidak valid.");
  }

  const result = await pool.query(
    `UPDATE material_variants
     SET is_active=$1, updated_at=now()
     WHERE id=$2
     RETURNING id`,
    [active === "true", variantId]
  );

  if (!result.rowCount) {
    throw new Error("Varian tidak ditemukan.");
  }

  refresh();
}

export async function uploadVariantImage(data: FormData) {
  await requireAdmin();

  const variantId = textField(data, "variantId");
  const file = data.get("image");

  if (!UUID.test(variantId)) {
    throw new Error("ID varian tidak valid.");
  }

  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Pilih file gambar dulu.");
  }

  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("Ukuran gambar maksimal 3 MB.");
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const extension = imageExtension(buf);

  if (!extension) {
    throw new Error("Gambar harus berformat JPG, PNG, atau WEBP.");
  }

  const variant = await pool.query(
    "SELECT id FROM material_variants WHERE id=$1",
    [variantId]
  );

  if (!variant.rowCount) {
    throw new Error("Varian tidak ditemukan.");
  }

  const name = `${variantId}-${Date.now()}.${extension}`;
  await saveVariantImage(name, buf);

  await pool.query(
    `UPDATE material_variants
     SET image_url=$1, updated_at=now()
     WHERE id=$2`,
    [`/material-images/${name}`, variantId]
  );

  refresh();
}
