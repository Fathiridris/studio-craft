"use server";

import { revalidatePath } from "next/cache";
import { pool, requireAdmin } from "../lib";

const validId = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

export async function addPieceStock(data: FormData) {
  await requireAdmin();

  const id = String(data.get("variantId") || "");
  const qty = Number(data.get("quantity"));

  if (!validId(id) || !Number.isInteger(qty) || qty < 1 || qty > 5000)
    throw new Error("Data stok tidak valid.");

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `UPDATE material_variants v
       SET stock_qty = stock_qty + $2, updated_at = NOW()
       FROM materials m
       WHERE v.id = $1 AND v.material_id = m.id
         AND m.inventory_mode = 'piece'
       RETURNING v.id`,
      [id, qty]
    );

    if (!result.rowCount) throw new Error("Varian tidak ditemukan.");

    await client.query(
      `INSERT INTO material_stock_movements
       (variant_id, quantity_change, reason, note)
       VALUES ($1, $2, 'restock', 'Penambahan stok')`,
      [id, qty]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  revalidatePath("/admin/material/stock");
}

export async function addCordStock(data: FormData) {
  await requireAdmin();

  const id = String(data.get("variantId") || "");
  const qty = Number(data.get("quantity"));
  const length = Number(data.get("lengthCm"));

  if (!validId(id) || !Number.isInteger(qty) || qty < 1 || qty > 500 ||
      !Number.isFinite(length) || length <= 0 || length > 100000)
    throw new Error("Data stok tali tidak valid.");

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const check = await client.query(
      `SELECT v.id FROM material_variants v
       JOIN materials m ON m.id = v.material_id
       WHERE v.id = $1 AND m.inventory_mode = 'unit_length'
       FOR UPDATE`,
      [id]
    );

    if (!check.rowCount) throw new Error("Varian tali tidak ditemukan.");

    for (let i = 0; i < qty; i++) {
      const unit = await client.query(
        `INSERT INTO material_stock_units
         (variant_id, initial_length_cm, remaining_length_cm)
         VALUES ($1, $2, $2) RETURNING id`,
        [id, length]
      );

      await client.query(
        `INSERT INTO material_stock_movements
         (variant_id, stock_unit_id, length_change_cm, reason, note)
         VALUES ($1, $2, $3, 'restock', 'Penambahan unit tali')`,
        [id, unit.rows[0].id, length]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  revalidatePath("/admin/material/stock");
}

export async function updateCordLength(data: FormData) {
  await requireAdmin();

  const id = String(data.get("stockUnitId") || "");
  const length = Number(data.get("remainingLengthCm"));

  if (!validId(id) || !Number.isFinite(length) || length < 0)
    throw new Error("Panjang tali tidak valid.");

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `SELECT variant_id, remaining_length_cm, initial_length_cm
       FROM material_stock_units
       WHERE id = $1 AND status <> 'retired'
       FOR UPDATE`,
      [id]
    );

    if (!result.rowCount) throw new Error("Unit tali tidak ditemukan.");

    const unit = result.rows[0];
    const change = length - Number(unit.remaining_length_cm);

    if (length > Number(unit.initial_length_cm))
      throw new Error("Panjang melebihi stok awal.");

    await client.query(
      `UPDATE material_stock_units
       SET remaining_length_cm = $2
       WHERE id = $1`,
      [id, length]
    );

    if (change !== 0) {
      await client.query(
        `INSERT INTO material_stock_movements
         (variant_id, stock_unit_id, length_change_cm, reason, note)
         VALUES ($1, $2, $3, 'adjustment', 'Penyesuaian sisa panjang')`,
        [unit.variant_id, id, change]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  revalidatePath("/admin/material/stock");
}
