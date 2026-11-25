
"use server";

import { revalidatePath } from "next/cache";
import { pool, requireAdmin } from "../lib";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateBeadStock(formData: FormData) {
  await requireAdmin();

  const beadId = String(formData.get("beadId") ?? "");
  const mode = String(formData.get("mode") ?? "");
  const qty = Number(formData.get("qty"));

  if (!UUID.test(beadId)) {
    throw new Error("ID manik tidak valid.");
  }

  if (!Number.isSafeInteger(qty) || qty < 0) {
    throw new Error("Jumlah stok tidak valid.");
  }

  let result;

  if (mode === "add" || mode === "subtract") {
    if (qty < 1) {
      throw new Error("Jumlah harus lebih dari 0.");
    }

    if (mode === "add") {
      result = await pool.query(
        `UPDATE beads
         SET stock_qty = stock_qty + $1
         WHERE id = $2
         RETURNING id`,
        [qty, beadId]
      );
    } else {
      result = await pool.query(
        `UPDATE beads
         SET stock_qty = stock_qty - $1
         WHERE id = $2 AND stock_qty >= $1
         RETURNING id`,
        [qty, beadId]
      );
    }
  } else if (mode === "set") {
    result = await pool.query(
      `UPDATE beads
       SET stock_qty = $1
       WHERE id = $2
       RETURNING id`,
      [qty, beadId]
    );
  } else {
    throw new Error("Mode perubahan stok tidak valid.");
  }

  if (result.rowCount === 0) {
    throw new Error("Manik tidak ditemukan atau stok tidak mencukupi.");
  }

  revalidatePath("/admin/stok");
  revalidatePath("/builder");
}
