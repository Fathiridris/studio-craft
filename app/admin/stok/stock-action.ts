
"use server";

import { revalidatePath } from "next/cache";
import { pool, requireAdmin } from "../lib";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateBeadStock(formData: FormData) {
  await requireAdmin();

  const variantId = String(formData.get("beadId") ?? "");
  const mode = String(formData.get("mode") ?? "");
  const qty = Number(formData.get("qty"));

  if (!UUID.test(variantId)) {
    throw new Error("ID varian material tidak valid.");
  }

  if (!Number.isSafeInteger(qty) || qty < 0) {
    throw new Error("Jumlah stok tidak valid.");
  }

  if (!["add", "subtract", "set"].includes(mode)) {
    throw new Error("Mode perubahan stok tidak valid.");
  }

  if (mode !== "set" && qty < 1) {
    throw new Error("Jumlah harus lebih dari 0.");
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const variantResult = await client.query(
      `SELECT mv.id, mv.stock_qty
       FROM material_variants mv
       JOIN materials m ON m.id = mv.material_id
       WHERE mv.id = $1
         AND m.inventory_mode = 'piece'
       FOR UPDATE OF mv`,
      [variantId]
    );

    if (variantResult.rowCount === 0) {
      throw new Error("Varian material tidak ditemukan.");
    }

    const currentStock = Number(variantResult.rows[0].stock_qty);

    let newStock: number;

    if (mode === "add") {
      newStock = currentStock + qty;
    } else if (mode === "subtract") {
      if (currentStock < qty) {
        throw new Error("Stok tidak mencukupi.");
      }

      newStock = currentStock - qty;
    } else {
      newStock = qty;
    }

    const delta = newStock - currentStock;

    if (delta !== 0) {
      await client.query(
        `UPDATE material_variants
         SET stock_qty = $1,
             updated_at = now()
         WHERE id = $2`,
        [newStock, variantId]
      );

      await client.query(
        `INSERT INTO material_stock_movements (
          variant_id,
          quantity_change,
          reason,
          note
        )
        VALUES ($1, $2, 'adjustment', $3)`,
        [
          variantId,
          delta,
          mode === "add"
            ? "Penambahan stok manual"
            : mode === "subtract"
              ? "Pengurangan stok manual"
              : "Penyesuaian stok manual",
        ]
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  revalidatePath("/admin/stok");
  revalidatePath("/admin/katalog");
  revalidatePath("/builder");
}
