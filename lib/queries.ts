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
  const b = rows[0];
  if (!b) return null;
  return {
    id: b.id,
    name: b.name,
    closeAt: new Date(b.close_at).toISOString(),
    estimatedReadyAt: b.estimated_ready_at,
  };
}

export async function getBuilderData(): Promise<BuilderData> {
  const [pt, so, bc, be, batch] = await Promise.all([
    pool.query(
      `SELECT id, code, name, layout, base_price FROM product_types
       WHERE is_active
       ORDER BY CASE code WHEN 'bracelet' THEN 1 WHEN 'phone_strap' THEN 2 ELSE 3 END`
    ),
    pool.query(
      `SELECT id, product_type_id, label, length_mm, max_beads, price_adjustment
       FROM size_options WHERE is_active ORDER BY sort_order`
    ),
    pool.query(`SELECT id, name, slug FROM bead_categories ORDER BY sort_order`),
    pool.query(
      `SELECT id, category_id, name, label_char, color_hex, image_url, price, width_mm, stock_qty
       FROM beads WHERE is_active ORDER BY name`
    ),
    getOpenBatch(),
  ]);
  const materialData = await getMaterialBuilderData();
  return {
    ...materialData,

    products: pt.rows.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      layout: p.layout,
      basePrice: p.base_price,
      sizes: so.rows
        .filter((s) => s.product_type_id === p.id)
        .map((s) => ({
          id: s.id,
          label: s.label,
          lengthMm: s.length_mm,
          maxBeads: s.max_beads,
          priceAdjustment: s.price_adjustment,
        })),
    })),

    categories: bc.rows.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
    })),

    beads: be.rows.map((b) => ({
      id: b.id,
      categoryId: b.category_id,
      name: b.name,
      labelChar: b.label_char,
      colorHex: b.color_hex,
      imageUrl: b.image_url,
      price: b.price,
      widthMm: Number(b.width_mm),
      stockQty: b.stock_qty,
    })),

    batch,
  };
}

export async function getOrderByCode(code: string): Promise<OrderDetail | null> {
  const o = await pool.query(
    `SELECT o.id, o.order_code, o.status, o.payment_method, o.total_price,
            o.bead_count, o.expires_at, o.created_at,
            pb.name AS batch_name,
            to_char(pb.estimated_ready_at, 'YYYY-MM-DD') AS estimated_ready_at,
            pt.name AS product_name, so.label AS size_label
       FROM orders o
       JOIN preorder_batches pb ON pb.id = o.batch_id
       JOIN product_types pt ON pt.id = o.product_type_id
       JOIN size_options so ON so.id = o.size_option_id
      WHERE o.order_code = $1`,
    [code]
  );
  const r = o.rows[0];
  if (!r) return null;

  const [items, rejected] = await Promise.all([
    pool.query(
      `SELECT oi.position, oi.unit_price,
              COALESCE(b.name, oi.snapshot_name) AS name,
              b.label_char,
              COALESCE(b.color_hex, oi.snapshot_color) AS color_hex,
              COALESCE(oi.quantity, 1) AS quantity,
              oi.length_cm,
              COALESCE(oi.is_automatic, false) AS is_automatic
         FROM order_items oi
         LEFT JOIN beads b ON b.id = oi.bead_id
        WHERE oi.order_id = $1
        ORDER BY oi.position`,
      [r.id]
    ),
    pool.query(
      `SELECT reject_reason, proof_url FROM payments
        WHERE order_id = $1 AND status = 'rejected'
        ORDER BY created_at DESC`,
      [r.id]
    ),
  ]);

  return {
    code: r.order_code,
    status: r.status,
    paymentMethod: r.payment_method,
    totalPrice: r.total_price,
    beadCount: r.bead_count,
    expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null,
    createdAt: new Date(r.created_at).toISOString(),
    batchName: r.batch_name,
    estimatedReadyAt: r.estimated_ready_at,
    productName: r.product_name,
    sizeLabel: r.size_label,
    items: items.rows.map((i) => ({
      position: i.position,
      name: i.name,
      labelChar: i.label_char,
      colorHex: i.color_hex,
      unitPrice: i.unit_price,
      quantity: i.quantity,
      lengthCm: i.length_cm,
      isAutomatic: i.is_automatic,
    })),
    proofRejected: rejected.rows.some((x) => x.proof_url),
    lastRejectReason: rejected.rows.find((x) => x.reject_reason)?.reject_reason ?? null,
  };
}

export async function getOrdersForCustomer(customerId: string): Promise<OrderSummary[]> {
  const { rows } = await pool.query(
    `SELECT o.order_code, o.status, o.payment_method, o.total_price, o.bead_count, o.created_at,
            pt.name AS product_name, so.label AS size_label, pb.name AS batch_name,
            EXISTS (SELECT 1 FROM payments p
                     WHERE p.order_id = o.id AND p.status = 'rejected' AND p.proof_url IS NOT NULL) AS proof_rejected,
            (SELECT p.reject_reason FROM payments p
              WHERE p.order_id = o.id AND p.status = 'rejected' AND p.reject_reason IS NOT NULL
              ORDER BY p.created_at DESC LIMIT 1) AS reject_reason
       FROM orders o
       JOIN preorder_batches pb ON pb.id = o.batch_id
       JOIN product_types pt ON pt.id = o.product_type_id
       JOIN size_options so ON so.id = o.size_option_id
      WHERE o.customer_id = $1
      ORDER BY o.created_at DESC`,
    [customerId]
  );
  return rows.map((r) => ({
    code: r.order_code,
    status: r.status,
    paymentMethod: r.payment_method,
    totalPrice: r.total_price,
    beadCount: r.bead_count,
    createdAt: new Date(r.created_at).toISOString(),
    productName: r.product_name,
    sizeLabel: r.size_label,
    batchName: r.batch_name,
    proofRejected: r.proof_rejected,
    rejectReason: r.reject_reason,
  }));
}

export async function getPaymentSettings(): Promise<PaymentSettings> {
  const { rows } = await pool.query(
    `SELECT merchant_name, qris_image_url, instructions FROM payment_settings LIMIT 1`
  );
  const r = rows[0];
  return {
    merchantName: r?.merchant_name ?? "Studio Craft",
    qrisImageUrl: r?.qris_image_url ?? "",
    instructions: r?.instructions ?? null,
  };
}
