"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { pool, requireAdmin } from "../lib";
import { imageExtension, saveVariantImage } from "@/lib/variant-image-storage";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

export async function savePaymentSettings(data: FormData) {
  await requireAdmin();

  const merchantName = String(data.get("merchantName") ?? "").trim();
  const instructions = String(data.get("instructions") ?? "").trim();
  const file = data.get("image");

  if (!merchantName || merchantName.length > 100 || instructions.length > 500) {
    redirect("/admin/qris?err=text");
  }

  let buf: Buffer | null = null;
  let extension: string | null = null;

  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_IMAGE_BYTES) redirect("/admin/qris?err=image");

    buf = Buffer.from(await file.arrayBuffer());
    extension = imageExtension(buf);

    if (!extension) redirect("/admin/qris?err=image");
  }

  const { rows } = await pool.query(
    `INSERT INTO payment_settings (merchant_name, instructions)
     VALUES ($1, $2)
     ON CONFLICT (singleton)
     DO UPDATE SET merchant_name = EXCLUDED.merchant_name,
                   instructions = EXCLUDED.instructions,
                   updated_at = now()
     RETURNING id`,
    [merchantName, instructions || null]
  );

  if (buf && extension) {
    const name = `${rows[0].id}-${Date.now()}.${extension}`;
    await saveVariantImage(name, buf);
    await pool.query(
      "UPDATE payment_settings SET qris_image_url = $1 WHERE id = $2",
      [`/material-images/${name}`, rows[0].id]
    );
  }

  revalidatePath("/admin/qris");
  redirect("/admin/qris?ok=1");
}
