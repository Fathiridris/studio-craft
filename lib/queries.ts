
import { pool } from "@/lib/db";
import type {
  Batch,
  BuilderData,
  OrderDetail,
  OrderSummary,
  PaymentSettings,
} from "@/lib/types";
import { getMaterialBuilderData } from "@/lib/material-queries";

export async function getOpenBatch(): Promise<Batch | null> {
  const { rows } = await pool.query(
    `SELECT id, name, close_at,
            to_char(estimated_ready_at, 'YYYY-MM-DD') AS estimated_ready_at
       FROM preorder_batches
      WHERE status = 'open'
      ORDER BY close_at
      LIMIT 1`
  );

  const batch = rows[0];
  if (!batch) return null;

  return {
    id: batch.id,
    name: batch.name,
    closeAt: new Date(batch.close_at).toISOString(),
    estimatedReadyAt: batch.estimated_ready_at,
  };
}

export async function getBuilderData(): Promise<BuilderData> {
  const [products, sizes, batch, materialData] = await Promise.all([
    pool.query(
      `SELECT id, code, name, layout, base_price
         FROM product_types
        WHERE is_active = true
        ORDER BY CASE code
          WHEN 'bracelet' THEN 1
          WHEN 'phone_strap' THEN 2
          ELSE 3
        END`
    ),
    pool.query(
      `SELECT id, product_type_id, label, length_mm,
              max_items, price_adjustment, stock_length_extra_cm
         FROM size_options
        WHERE is_active = true
        ORDER BY sort_order`
    ),
    getOpenBatch(),
    getMaterialBuilderData(),
  ]);

  return {
    ...materialData,
    products: products.rows.map((product) => ({
      id: product.id,
      code: product.code,
      name: product.name,
      layout: product.layout,
      basePrice: Number(product.base_price),
      sizes: sizes.rows
        .filter((size) => size.product_type_id === product.id)
        .map((size) => ({
          id: size.id,
          label: size.label,
          lengthMm:
            size.length_mm === null ? null : Number(size.length_mm),
          maxItems:
            size.max_items === null ? null : Number(size.max_items),
          priceAdjustment: Number(size.price_adjustment),
          stockLengthExtraCm: Number(size.stock_length_extra_cm),
        })),
    })),
    batch,
  };
}

export async function getOrderByCode(
  code: string
): Promise<OrderDetail | null> {
  const { rows } = await pool.query(
    `SELECT
       o.id,
       o.order_code,
       o.status,
       o.payment_method,
       o.total_price,
       o.product_quantity,
       o.expires_at,
       o.paid_at,
       o.created_at,
       pb.name AS batch_name,
       to_char(pb.estimated_ready_at, 'YYYY-MM-DD') AS estimated_ready_at,
       pt.name AS product_name,
       so.label AS size_label
     FROM orders o
     JOIN preorder_batches pb ON pb.id = o.batch_id
     JOIN product_types pt ON pt.id = o.product_type_id
     JOIN size_options so ON so.id = o.size_option_id
     WHERE o.order_code = $1`,
    [code]
  );

  const order = rows[0];
  if (!order) return null;

  const [items, rejected] = await Promise.all([
    pool.query(
      `SELECT
         oi.position,
         COALESCE(oi.snapshot_name, mv.variant_name) AS name,
         COALESCE(oi.snapshot_material, m.name) AS material_name,
         COALESCE(oi.snapshot_variant, mv.variant_name) AS variant_name,
         COALESCE(oi.snapshot_color_hex, mv.color_hex) AS color_hex,
         COALESCE(oi.snapshot_image_url, mv.image_url) AS image_url,
         COALESCE(oi.snapshot_width_mm, mv.width_mm) AS width_mm,
         oi.quantity,
         oi.length_cm,
         oi.is_automatic
       FROM order_items oi
       LEFT JOIN material_variants mv
         ON mv.id = oi.material_variant_id
       LEFT JOIN materials m
         ON m.id = mv.material_id
       WHERE oi.order_id = $1
       ORDER BY oi.position`,
      [order.id]
    ),
    pool.query(
      `SELECT reject_reason, proof_url
         FROM payments
        WHERE order_id = $1
          AND status = 'rejected'
        ORDER BY created_at DESC`,
      [order.id]
    ),
  ]);

  return {
    code: order.order_code,
    status: order.status,
    paymentMethod: order.payment_method,
    totalPrice: Number(order.total_price),
    productQuantity: order.product_quantity,
    expiresAt: order.expires_at
      ? new Date(order.expires_at).toISOString()
      : null,
    createdAt: new Date(order.created_at).toISOString(),
    paidAt: order.paid_at ? new Date(order.paid_at).toISOString() : null,
    batchName: order.batch_name,
    estimatedReadyAt: order.estimated_ready_at,
    productName: order.product_name,
    sizeLabel: order.size_label,
    items: items.rows.map((item) => ({
      position: item.position,
      name: item.name,
      materialName: item.material_name,
      variantName: item.variant_name,
      colorHex: item.color_hex,
      imageUrl: item.image_url,
      widthMm:
        item.width_mm === null ? null : Number(item.width_mm),
      quantity: item.quantity,
      lengthCm:
        item.length_cm === null ? null : Number(item.length_cm),
      isAutomatic: item.is_automatic,
    })),
    proofRejected: rejected.rows.some((item) => item.proof_url),
    lastRejectReason:
      rejected.rows.find((item) => item.reject_reason)?.reject_reason ?? null,
  };
}

export async function getOrdersForCustomer(
  customerId: string
): Promise<OrderSummary[]> {
  const { rows } = await pool.query(
    `SELECT
       o.order_code,
       o.status,
       o.payment_method,
       o.total_price,
       o.product_quantity,
       o.created_at,
       pt.name AS product_name,
       so.label AS size_label,
       pb.name AS batch_name,
       EXISTS (
         SELECT 1
         FROM payments p
         WHERE p.order_id = o.id
           AND p.status = 'rejected'
           AND p.proof_url IS NOT NULL
       ) AS proof_rejected,
       (
         SELECT p.reject_reason
         FROM payments p
         WHERE p.order_id = o.id
           AND p.status = 'rejected'
           AND p.reject_reason IS NOT NULL
         ORDER BY p.created_at DESC
         LIMIT 1
       ) AS reject_reason
     FROM orders o
     JOIN preorder_batches pb ON pb.id = o.batch_id
     JOIN product_types pt ON pt.id = o.product_type_id
     JOIN size_options so ON so.id = o.size_option_id
     WHERE o.customer_id = $1
     ORDER BY o.created_at DESC`,
    [customerId]
  );

  return rows.map((order) => ({
    code: order.order_code,
    status: order.status,
    paymentMethod: order.payment_method,
    totalPrice: Number(order.total_price),
    productQuantity: order.product_quantity,
    createdAt: new Date(order.created_at).toISOString(),
    productName: order.product_name,
    sizeLabel: order.size_label,
    batchName: order.batch_name,
    proofRejected: order.proof_rejected,
    rejectReason: order.reject_reason,
  }));
}

export async function getPaymentSettings(): Promise<PaymentSettings> {
  const { rows } = await pool.query(
    `SELECT merchant_name, qris_image_url, instructions
       FROM payment_settings
      LIMIT 1`
  );

  const settings = rows[0];

  return {
    merchantName: settings?.merchant_name ?? "Studio Craft",
    qrisImageUrl: settings?.qris_image_url ?? "",
    instructions: settings?.instructions ?? null,
  };
}
