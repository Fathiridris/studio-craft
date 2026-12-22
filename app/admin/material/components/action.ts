"use server";

import { revalidatePath } from "next/cache";
import { pool, requireAdmin } from "../../lib";

const validId = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);

export async function createComponent(data: FormData) {
  await requireAdmin();

  const productId = String(data.get("productId") || "");
  const key = String(data.get("componentKey") || "");
  const name = String(data.get("name") || "");
  const mode = String(data.get("selectionMode") || "");
  const min = Number(data.get("minSelected") || 0);
  const max = Number(data.get("maxSelected") || 1);
  const quantity = Number(data.get("defaultQuantity") || 1);

  if (!validId(productId) || !key || !name ||
      !["customer_choice", "automatic_selectable", "automatic_fixed"].includes(mode) ||
      !Number.isInteger(min) || !Number.isInteger(max) ||
      !Number.isInteger(quantity) || min < 0 || max < min || quantity < 1)
    throw new Error("Data komponen tidak valid.");

  await pool.query(
    `INSERT INTO product_components
     (product_type_id, component_key, name, selection_mode,
      min_selected, max_selected, default_quantity)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [productId, key, name, mode, min, max, quantity]
  );
  revalidatePath("/admin/material/components");
}

export async function addComponentOption(data: FormData) {
  await requireAdmin();

  const componentId = String(data.get("componentId") || "");
  const variantId = String(data.get("variantId") || "");

  if (!validId(componentId) || !validId(variantId))
    throw new Error("ID komponen atau varian tidak valid");

  await pool.query(
    `INSERT INTO component_options (component_id, variant_id)
    VALUES ($1,$2)
    ON CONFLICT (component_id, variant_id) DO NOTHING`,
    [componentId, variantId]
  );

  revalidatePath("/admin/material/components");
}

export async function toggleComponentOption(data: FormData) {
  await requireAdmin();

  const id = String(data.get("optionId") || "");
  if (!validId(id)) throw new Error("ID opsi tidak valid");

  await pool.query(
    `UPDATE component_options SET is_active = NOT is_active
    WHERE id = $1`,
    [id]
  );
  revalidatePath("/admin/material/components");
}
