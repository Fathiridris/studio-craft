import Link from "next/link";
import { Suspense } from "react";
import { pool, requireAdmin } from "../lib";
import { statusLabel } from "@/lib/status";
import { formatDateTime, rupiah } from "@/lib/format";

const FILTERS: [string, string][] = [
  ["", "Semua"],
  ["pending_payment", "Menunggu Pembayaran"],
  ["awaiting_verification", "Menunggu Verifikasi"],
  ["confirmed", "Terkonfirmasi"],
  ["in_production", "Diproduksi"],
  ["ready", "Siap Diambil"],
  ["completed", "Selesai"],
  ["cancelled", "Dibatalkan"],
  ["expired", "Kedaluwarsa"],
];

async function OrderList({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const { status } = await searchParams;
  const active = FILTERS.some(([v]) => v !== "" && v === status) ? (status as string) : "";

  const { rows } = await pool.query(
    `SELECT o.order_code, o.status, o.customer_name, o.customer_phone, o.total_price,
            o.payment_method, o.bead_count, o.created_at, pt.name AS product_name,
            EXISTS (SELECT 1 FROM payments p
                     WHERE p.order_id = o.id AND p.status = 'rejected' AND p.proof_url IS NOT NULL) AS proof_rejected
       FROM orders o
       JOIN product_types pt ON pt.id = o.product_type_id
      ${active ? "WHERE o.status = $1" : ""}
      ORDER BY o.created_at DESC
      LIMIT 200`,
    active ? [active] : []
  );

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin" className="text-sm text-gray-500">← Dashboard</Link>
        <h1 className="text-2xl font-semibold">Semua Pesanan</h1>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <Link
            key={value || "all"}
            href={value ? `/admin/pesanan?status=${value}` : "/admin/pesanan"}
            className={`rounded border px-3 py-1 text-sm ${value === active ? "bg-black text-white" : ""}`}
          >
            {label}
          </Link>
        ))}
      </div>

      {rows.length === 0 && <p className="text-gray-500">Tidak ada pesanan.</p>}

      <div className="space-y-2">
        {rows.map((o) => (
          <Link
            key={o.order_code}
            href={`/admin/pesanan/${o.order_code}`}
            className="block space-y-1 rounded-xl border p-4 hover:bg-gray-50"
          >
            <div className="flex items-center justify-between gap-2">
              <b className="tracking-wider">{o.order_code}</b>
              <span className="rounded border px-2 py-0.5 text-sm">
                {statusLabel(o.status, o.proof_rejected)}
              </span>
            </div>
            <div className="text-sm">
              {o.customer_name} - {o.customer_phone}
            </div>
            <div className="text-sm text-gray-600">
              {o.product_name} - {o.bead_count} manik - {rupiah(o.total_price)} (
              {o.payment_method === "qris" ? "QRIS" : "Tunai"}) -{" "}
              {formatDateTime(new Date(o.created_at).toISOString())}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <Suspense fallback={<p>Memuat...</p>}>
        <OrderList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
