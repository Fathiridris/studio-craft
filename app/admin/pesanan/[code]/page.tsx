import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { pool, requireAdmin, setVerification } from "../../lib"; 
import {
  changeOrderStatus,
  confirmCashPayment,} from "../../order-actions";
import { statusLabel } from "@/lib/status";
import { formatDateTime, rupiah } from "@/lib/format";

function StatusButton({
  code,
  to,
  label,
  className,
}: {
  code: string;
  to: string;
  label: string;
  className: string;
}) {
  return (
    <form action={changeOrderStatus}>
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="to" value={to} />
      <button className={`w-full rounded p-3 font-medium text-white ${className}`}>{label}</button>
    </form>
  );
}

function CancelForm({ code, warning }: { code: string; warning?: string }) {
  return (
    <form action={changeOrderStatus} className="space-y-2">
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="to" value="cancelled" />
      {warning && <p className="text-sm text-gray-600">{warning}</p>}
      <input name="reason" placeholder="Alasan pembatalan (opsional)" className="w-full rounded border p-2" />
      <button className="w-full rounded bg-red-600 p-3 font-medium text-white">Batalkan pesanan</button>
    </form>
  );
}

async function OrderDetailView({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ err?: string }>;
}) {
  await requireAdmin();
  const { code } = await params;
  const { err } = await searchParams;
  if (!/^SC-[A-Z2-9]{6}$/.test(code)) notFound();

  const r = await pool.query(
    `SELECT o.*, pt.name AS product_name, so.label AS size_label, pb.name AS batch_name,
            p.amount AS pay_amount, p.method, p.proof_url, p.status AS pay_status, p.reject_reason
       FROM orders o
       JOIN product_types pt ON pt.id = o.product_type_id
       JOIN size_options so ON so.id = o.size_option_id
       JOIN preorder_batches pb ON pb.id = o.batch_id
       LEFT JOIN LATERAL (
         SELECT * FROM payments WHERE order_id = o.id ORDER BY created_at DESC LIMIT 1
       ) p ON true
      WHERE o.order_code = $1`,
    [code]
  );
  const o = r.rows[0];
  if (!o) notFound();

  const [items, groups, logs, rej] = await Promise.all([
    pool.query(
      `SELECT oi.position, b.name, b.label_char, b.color_hex
         FROM order_items oi LEFT JOIN beads b ON b.id = oi.bead_id
        WHERE oi.order_id = $1 ORDER BY oi.position`,
      [o.id]
    ),
    pool.query(
      `SELECT b.name, count(*)::int AS qty
         FROM order_items oi JOIN beads b ON b.id = oi.bead_id
        WHERE oi.order_id = $1 GROUP BY b.name ORDER BY b.name`,
      [o.id]
    ),
    pool.query(
      `SELECT l.from_status, l.to_status, l.created_at, a.full_name
         FROM order_status_logs l LEFT JOIN admins a ON a.id = l.changed_by
        WHERE l.order_id = $1 ORDER BY l.created_at`,
      [o.id]
    ),
    pool.query(
      `SELECT 1 FROM payments WHERE order_id = $1 AND status = 'rejected' AND proof_url IS NOT NULL LIMIT 1`,
      [o.id]
    ),
  ]);

  const proofRejected = rej.rows.length > 0;

  async function approve() {
    "use server";
    const a = await requireAdmin();
    await setVerification(code, a.id, true);
    redirect("/admin");
  }
  async function reject(formData: FormData) {
    "use server";
    const a = await requireAdmin();
    const reason = String(formData.get("reason") ?? "").trim() || "Bukti bayar tidak sesuai";
    await setVerification(code, a.id, false, reason);
    redirect("/admin");
  }

  const s: string = o.status;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/pesanan" className="text-sm text-gray-500">← Semua pesanan</Link>
        <h1 className="text-2xl font-semibold">{o.order_code}</h1>
        <span className="mt-1 inline-block rounded border px-3 py-1 text-sm">
          {statusLabel(s, proofRejected)}
        </span>
      </div>

      {err && <p role="alert" className="rounded border border-red-600 p-3 text-sm text-red-600">{err}</p>}

      <div className="space-y-1 rounded-xl border p-4 text-sm">
        <div>Nama & Kelas: <b>{o.customer_name}</b></div>
        <div>HP: <b>{o.customer_phone}</b></div>
        {o.customer_note && <div>Catatan: {o.customer_note}</div>}
        <div>Produk: <b>{o.product_name}</b> - {o.size_label} - {o.bead_count} manik</div>
        <div>Batch: {o.batch_name}</div>
        <div>
          Total: <b>{rupiah(o.total_price)}</b> ({o.payment_method === "qris" ? "QRIS" : "Tunai"})
        </div>
        {o.expires_at && s === "pending_payment" && (
          <div>Batas bayar: {formatDateTime(new Date(o.expires_at).toISOString())}</div>
        )}
        {o.paid_at && <div>Dibayar: {formatDateTime(new Date(o.paid_at).toISOString())}</div>}
        {o.reject_reason && s === "cancelled" && (
          <div className="text-red-600">Alasan: {o.reject_reason}</div>
        )}
      </div>

      <div className="space-y-2 rounded-xl border p-4">
        <h2 className="font-semibold">Rangkaian manik</h2>
        <ol className="flex flex-wrap gap-2">
          {items.rows.map((i) => (
            <li
              key={i.position}
              title={i.name ?? ""}
              className="flex h-9 min-w-9 items-center justify-center rounded-full border px-2 text-sm"
              style={{ backgroundColor: i.color_hex ?? "#ffffff" }}
            >
              {i.label_char ?? ""}
            </li>
          ))}
        </ol>
        <p className="text-sm text-gray-600">
          Yang perlu disiapkan: {groups.rows.map((g) => `${g.name} x${g.qty}`).join(", ")}
        </p>
      </div>

      {o.payment_method === "cash" &&
  o.pay_status === "pending" &&
  !["cancelled", "expired"].includes(s) && (
    <div className="space-y-3 rounded-xl border border-green-200 p-4">
      <div>
        <h2 className="font-semibold">Pembayaran COD</h2>
        <p className="mt-1 text-sm text-gray-600">
          Konfirmasi setelah pembeli memberikan uang tunai
          dan admin memastikan pembayaran sudah diterima.
        </p>
      </div>

      <form action={confirmCashPayment}>
        <input
          type="hidden"
          name="code"
          value={o.order_code}
        />
        <button className="w-full rounded-lg bg-green-600 p-3 font-medium text-white hover:bg-green-700">
          Konfirmasi pembayaran diterima
        </button>
      </form>
    </div>
  )}

      {o.proof_url && (
        <div className="space-y-2 rounded-xl border p-4">
          <h2 className="font-semibold">Bukti pembayaran</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/admin/bukti/${o.order_code}`}
            alt={`Bukti pembayaran ${o.order_code}`}
            className="max-w-full rounded border"
          />
        </div>
      )}

      {s === "awaiting_verification" && (
        <div className="space-y-4">
          <form action={approve}>
            <button className="w-full rounded bg-green-600 p-3 font-medium text-white">Setujui pembayaran</button>
          </form>
          <form action={reject} className="space-y-2">
            <input name="reason" placeholder="Alasan penolakan (opsional)" className="w-full rounded border p-2" />
            <button className="w-full rounded bg-red-600 p-3 font-medium text-white">
              Tolak bukti bayar (pesanan dibatalkan)
            </button>
          </form>
        </div>
      )}

      {s === "pending_payment" && (
  <div className="space-y-4">
    {o.payment_method === "cash" ? (
      <>
        <p className="text-sm text-gray-600">
          Pesanan menggunakan COD. Pembayaran dilakukan ketika barang diterima pembeli.
        </p>
        <StatusButton
          code={o.order_code}
          to="confirmed"
          label="Konfirmasi pesanan COD"
          className="bg-green-600"
        />
      </>
    ) : (
      <>
        <p className="text-sm text-gray-600">
          Kalau dana QRIS sudah masuk tapi pembeli belum upload bukti,
          kamu bisa menandai lunas manual.
        </p>
        <StatusButton
          code={o.order_code}
          to="confirmed"
          label="Tandai lunas"
          className="bg-green-600"
                />
              </>
        )}

        <CancelForm code={o.order_code} />
        </div>
      )}

      {s === "confirmed" && (
  <div className="space-y-4">
    <StatusButton
      code={o.order_code}
      to="in_production"
      label="Mulai produksi"
      className="bg-black"
    />

    <CancelForm
      code={o.order_code}
      warning={
        o.payment_method === "cash"
          ? "Pesanan COD ini belum dibayar. Pastikan pembatalan sudah dikonfirmasi kepada pembeli."
          : "Pesanan ini sudah dibayar. Pastikan uangnya dikembalikan ke pembeli jika dibatalkan."
      }
    />
  </div>
)}

      {s === "in_production" && (
        <StatusButton code={o.order_code} to="ready" label="Tandai siap diambil" className="bg-black" />
      )}

      {s === "ready" && (
  <div className="space-y-3">
    {o.payment_method === "cash" && (
      <p className="text-sm text-gray-600">
        Pastikan uang tunai sudah diterima dari pembeli sebelum menyelesaikan pesanan.
      </p>
    )}

    <StatusButton
        code={o.order_code}
        to="completed"
        label="Tandai selesai"
        className="bg-green-600"
    />
  </div>
)}

      <div className="space-y-1 rounded-xl border p-4 text-sm">
        <h2 className="font-semibold">Riwayat status</h2>
        {logs.rows.map((l, i) => (
          <div key={i}>
            {formatDateTime(new Date(l.created_at).toISOString())}:{" "}
            {l.from_status ? `${statusLabel(l.from_status)} → ` : ""}
            {statusLabel(l.to_status)} ({l.full_name ?? "sistem / pembeli"})
          </div>
        ))}
      </div>
    </div>
  );
}

export default function OrderDetail({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ err?: string }>;
}) {
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <Suspense fallback={<p>Memuat...</p>}>
        <OrderDetailView params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
