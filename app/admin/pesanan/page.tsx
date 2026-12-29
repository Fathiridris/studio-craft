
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

async function OrderList({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin();

  const { status } = await searchParams;
  const active = FILTERS.some(([value]) => value !== "" && value === status)
    ? status as string
    : "";

  const { rows } = await pool.query(
    `SELECT o.order_code, o.status, o.customer_name, o.customer_phone, o.total_price,
            o.payment_method, o.created_at, pt.name AS product_name,
            (SELECT COALESCE(SUM(oi.quantity), 0)::int FROM order_items oi WHERE oi.order_id = o.id) AS bead_count,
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
    <div className="space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-[#987653]">
            Studio Craft / Orders
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Semua Pesanan
          </h1>
          <p className="mt-2 text-sm text-[#716c63]">
            Pantau dan kelola pesanan pelanggan.
          </p>
        </div>

        <Link
          href="/admin"
          className="border border-[#dedbd3] bg-[#fbfaf7] px-4 py-2.5 text-sm transition hover:bg-[#eeebe4]"
        >
          ← Dashboard Admin
        </Link>
      </header>

      <section className="space-y-3">
        <h2 className="text-sm font-medium">Filter Status</h2>
        <div className="flex gap-2 overflow-x-auto pb-2">
          {FILTERS.map(([value, label]) => (
            <Link
              key={value || "all"}
              href={value ? `/admin/pesanan?status=${value}` : "/admin/pesanan"}
              className={`shrink-0 border px-3 py-2 text-sm transition ${
                value === active
                  ? "border-[#302d28] bg-[#302d28] text-white"
                  : "border-[#dedbd3] bg-[#fbfaf7] hover:bg-[#eeebe4]"
              }`}
            >
              {label}
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Daftar Pesanan</h2>
          <span className="text-xs text-[#716c63]">
            {rows.length} pesanan ditampilkan
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="border border-[#dedbd3] bg-[#fbfaf7] px-5 py-12 text-center">
            <p className="text-sm text-[#716c63]">
              Tidak ada pesanan untuk status ini.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((o) => (
              <Link
                key={o.order_code}
                href={`/admin/pesanan/${o.order_code}`}
                className="block border border-[#dedbd3] bg-[#fbfaf7] p-4 transition hover:bg-[#f0ede6] sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold tracking-wider">
                      {o.order_code}
                    </p>
                    <p className="mt-1 text-sm text-[#716c63]">
                      {o.customer_name} · {o.customer_phone}
                    </p>
                  </div>

                  <span className="border border-[#dedbd3] px-3 py-1 text-xs">
                    {statusLabel(o.status, o.proof_rejected)}
                  </span>
                </div>

                <div className="mt-4 grid gap-2 border-t border-[#dedbd3] pt-3 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-[#716c63]">Produk</p>
                    <p className="mt-1">{o.product_name}</p>
                  </div>

                  <div>
                    <p className="text-xs text-[#716c63]">Jumlah manik</p>
                    <p className="mt-1">{o.bead_count} manik</p>
                  </div>

                  <div>
                    <p className="text-xs text-[#716c63]">Total pembayaran</p>
                    <p className="mt-1 font-medium">{rupiah(o.total_price)}</p>
                  </div>

                  <div>
                    <p className="text-xs text-[#716c63]">Metode pembayaran</p>
                    <p className="mt-1">
                      {o.payment_method === "qris" ? "QRIS" : "Tunai"}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#dedbd3] pt-3 text-xs text-[#716c63]">
                  <span>
                    {formatDateTime(new Date(o.created_at).toISOString())}
                  </span>
                  <span className="font-medium text-[#987653]">
                    Lihat detail →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  return (
    <main className="min-h-screen bg-[#f4f1eb] px-4 py-6 text-[#302d28] md:px-8 md:py-10">
      <div className="mx-auto max-w-6xl">
        <Suspense
          fallback={
            <p className="text-sm text-[#716c63]">Memuat pesanan...</p>
          }
        >
          <OrderList searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
