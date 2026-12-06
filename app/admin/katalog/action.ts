
"use server"; 

import { revalidatePath } from "next/cache";
import { pool, requireAdmin } from "../lib";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COLOR_HEX = /^#[0-9a-fA-F]{6}$/;

function getBeadFields(formData: FormData) {
  const categoryId = String(formData.get("categoryId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const labelChar = String(formData.get("labelChar") ?? "").trim();
  const colorHex = String(formData.get("colorHex") ?? "").trim();
  const price = Number(formData.get("price"));
  const widthMm = Number(formData.get("widthMm"));

  if (!UUID.test(categoryId)) {
    throw new Error("Kategori tidak valid.");
  }

  if (!name || name.length > 100) {
    throw new Error("Nama manik wajib diisi (maksimal 100 karakter).");
  }

  if (labelChar.length > 10) {
    throw new Error("Karakter manik maksimal 10 karakter.");
  }

  if (!COLOR_HEX.test(colorHex)) {
    throw new Error("Format warna harus HEX, contoh #FFFFFF.");
  }

  if (!Number.isSafeInteger(price) || price < 0) {
    throw new Error("Harga tidak valid.");
  }

  if (!Number.isFinite(widthMm) || widthMm <= 0 || widthMm > 1000) {
    throw new Error("Ukuran manik tidak valid.");
  }

  return {
    categoryId,
    name,
    labelChar: labelChar || null,
    colorHex,
    price,
    widthMm,
  };
}

export async function createBead(formData: FormData) {
  await requireAdmin();

  const bead = getBeadFields(formData);

  const category = await pool.query(
    "SELECT id FROM bead_categories WHERE id = $1",
    [bead.categoryId]
  );

  if (category.rowCount === 0) {
    throw new Error("Kategori tidak ditemukan.");
  }

  await pool.query(
    `INSERT INTO beads (
      category_id, name, label_char, color_hex,
      price, width_mm, stock_qty, is_active
    )
    VALUES ($1, $2, $3, $4, $5, $6, 0, true)`,
    [
      bead.categoryId,
      bead.name,
      bead.labelChar,
      bead.colorHex,
      bead.price,
      bead.widthMm,
    ]
  );

  revalidatePath("/admin/katalog");
  revalidatePath("/admin/stok");
  revalidatePath("/builder");
}

export async function updateBead(formData: FormData) {
  await requireAdmin();

  const beadId = String(formData.get("beadId") ?? "");

  if (!UUID.test(beadId)) {
    throw new Error("ID manik tidak valid.");
  }

  const bead = getBeadFields(formData);

  const result = await pool.query(
    `UPDATE beads
     SET category_id = $1,
         name = $2,
         label_char = $3,
         color_hex = $4,
         price = $5,
         width_mm = $6,
         updated_at = now()
     WHERE id = $7
     RETURNING id`,
    [
      bead.categoryId,
      bead.name,
      bead.labelChar,
      bead.colorHex,
      bead.price,
      bead.widthMm,
      beadId,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error("Manik tidak ditemukan.");
  }

  revalidatePath("/admin/katalog");
  revalidatePath("/builder");
}

export async function toggleBeadStatus(formData: FormData) {
  await requireAdmin();

  const beadId = String(formData.get("beadId") ?? "");
  const isActive = String(formData.get("isActive") ?? "");

  if (!UUID.test(beadId)) {
    throw new Error("ID manik tidak valid.");
  }

  if (isActive !== "true" && isActive !== "false") {
    throw new Error("Status tidak valid.");
  }

  const result = await pool.query(
    `UPDATE beads
     SET is_active = $1,
         updated_at = now()
     WHERE id = $2
     RETURNING id`,
    [isActive === "true", beadId]
  );

  if (result.rowCount === 0) {
    throw new Error("Manik tidak ditemukan.");
  }

  revalidatePath("/admin/katalog");
  revalidatePath("/builder");
}
