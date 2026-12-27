
"use server";

import { revalidatePath } from "next/cache";
import { pool, requireAdmin } from "../lib";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COLOR_HEX = /^#[0-9a-fA-F]{6}$/;

function getMaterialFields(formData: FormData) {
  const categoryId = String(formData.get("categoryId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const colorHex = String(formData.get("colorHex") ?? "").trim();
  const price = Number(formData.get("price"));
  const widthMm = Number(formData.get("widthMm"));

  if (!UUID.test(categoryId)) {
    throw new Error("Kategori tidak valid.");
  }

  if (!name || name.length > 100) {
    throw new Error("Nama material wajib diisi (maksimal 100 karakter).");
  }

  if (!COLOR_HEX.test(colorHex)) {
    throw new Error("Format warna harus HEX, contoh #FFFFFF.");
  }

  if (!Number.isSafeInteger(price) || price < 0) {
    throw new Error("Harga tidak valid.");
  }

  if (!Number.isFinite(widthMm) || widthMm <= 0 || widthMm > 1000) {
    throw new Error("Ukuran material tidak valid.");
  }

  return { categoryId, name, colorHex, price, widthMm };
}

function createSlug(name: string) {
  return `${name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}-${crypto.randomUUID().slice(0, 8)}`;
}

export async function createBead(formData: FormData) {
  await requireAdmin();

  const material = getMaterialFields(formData);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const category = await client.query(
      `SELECT id FROM material_categories
       WHERE id = $1 AND is_active = true`,
      [material.categoryId]
    );

    if (category.rowCount === 0) {
      throw new Error("Kategori tidak ditemukan.");
    }

    const materialResult = await client.query(
      `INSERT INTO materials (name, slug, inventory_mode, pricing_mode)
       VALUES ($1, $2, 'piece', 'per_piece')
       RETURNING id`,
      [material.name, createSlug(material.name)]
    );

    const materialId = materialResult.rows[0].id;

    await client.query(
      `INSERT INTO material_category_map (material_id, category_id)
       VALUES ($1, $2)`,
      [materialId, material.categoryId]
    );

    await client.query(
      `INSERT INTO material_variants (
        material_id, code, variant_name, color_hex,
        width_mm, price, price_configured, stock_qty
      )
      VALUES ($1, $2, 'Default', $3, $4, $5, true, 0)`,
      [
        materialId,
        `MAT-${crypto.randomUUID()}`,
        material.colorHex,
        material.widthMm,
        material.price,
      ]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  revalidatePath("/admin/katalog");
  revalidatePath("/admin/stok");
  revalidatePath("/builder");
}


export async function updateBead(formData: FormData) {
  await requireAdmin();

  const materialId = String(formData.get("beadId") ?? "");

  if (!UUID.test(materialId)) {
    throw new Error("ID material tidak valid.");
  }

  const material = getMaterialFields(formData);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const category = await client.query(
      `SELECT id FROM material_categories
       WHERE id = $1 AND is_active = true`,
      [material.categoryId]
    );

    if (category.rowCount === 0) {
      throw new Error("Kategori tidak ditemukan.");
    }

    const existing = await client.query(
      `SELECT m.id, mv.id AS variant_id
       FROM materials m
       JOIN material_variants mv ON mv.material_id = m.id
       WHERE m.id = $1
         AND mv.variant_name = 'Default'
       FOR UPDATE OF m, mv`,
      [materialId]
    );

    if (existing.rowCount === 0) {
      throw new Error("Material atau varian Default tidak ditemukan.");
    }

    await client.query(
      `UPDATE materials
       SET name = $1,
           updated_at = now()
       WHERE id = $2`,
      [material.name, materialId]
    );

    await client.query(
      `UPDATE material_variants
       SET color_hex = $1,
           width_mm = $2,
           price = $3,
           price_configured = true,
           updated_at = now()
       WHERE id = $4`,
      [
        material.colorHex,
        material.widthMm,
        material.price,
        existing.rows[0].variant_id,
      ]
    );

    await client.query(
      `DELETE FROM material_category_map
       WHERE material_id = $1`,
      [materialId]
    );

    await client.query(
      `INSERT INTO material_category_map (material_id, category_id)
       VALUES ($1, $2)`,
      [materialId, material.categoryId]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  revalidatePath("/admin/katalog");
  revalidatePath("/admin/stok");
  revalidatePath("/builder");
}


export async function toggleBeadStatus(formData: FormData) {
  await requireAdmin();

  const materialId = String(formData.get("beadId") ?? "");
  const isActive = String(formData.get("isActive") ?? "");

  if (!UUID.test(materialId)) {
    throw new Error("ID material tidak valid.");
  }

  if (isActive !== "true" && isActive !== "false") {
    throw new Error("Status tidak valid.");
  }

  const result = await pool.query(
    `UPDATE materials
     SET is_active = $1,
         updated_at = now()
     WHERE id = $2
     RETURNING id`,
    [isActive === "true", materialId]
  );

  if (result.rowCount === 0) {
    throw new Error("Material tidak ditemukan.");
  }

  revalidatePath("/admin/katalog");
  revalidatePath("/builder");
}
