
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { pool, requireAdmin, setVerification } from "../../lib";
import {
  changeOrderStatus,
  confirmCashPayment,
} from "../../order-actions";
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
      <button className={`w-full px-4 py-3 text-sm font-medium text-white transition ${className}`}>
        {label}
      </button>
    </form>
  );
}

function CancelForm({
  code,
  warning,
}: {
  code: string;
  warning?: string;
}) {
  return (
    <form action={changeOrderStatus} className="space-y-3">
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="to" value="cancelled" />

      {warning && <p className="text-sm text-[#716c63]">{warning}</p>}

      <input
        name="reason"
        placeholder="Alasan pembatalan (opsional)"
        className="w-full border border-[#dedbd3] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#987653]"
      />

      <button className="w-full border border-red-200 px-4 py-3 text-sm font-medium text-red-700 transition hover:bg-red-50">
        Batalkan pesanan
      </button>
    </form>
  );
}

const panel = "border border-[#dedbd3] bg-[#fbfaf7] p-5";
const muted = "text-[#716c63]";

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
    `SELECT
       o.*,
       pt.name AS product_name,
       so.label AS size_label,
       pb.name AS batch_name,
       p.amount AS pay_amount,
       p.method,
       p.proof_url,
       p.status AS pay_status,
       p.reject_reason
     FROM orders o
     JOIN product_types pt ON pt.id = o.product_type_id
     JOIN size_options so ON so.id = o.size_option_id
     JOIN preorder_batches pb ON pb.id = o.batch_id
     LEFT JOIN LATERAL (
       SELECT *
       FROM payments
       WHERE order_id = o.id
       ORDER BY created_at DESC
       LIMIT 1
     ) p ON true
     WHERE o.order_code = $1`,
    [code]
  );

  const o = r.rows[0];
  if (!o) notFound();

  const [items, groups, logs, rej] = await Promise.all([
    pool.query(
      `SELECT
         oi.position,
         COALESCE(oi.snapshot_name, mv.variant_name) AS name,
         COALESCE(oi.snapshot_material, m.name) AS material_name,
         COALESCE(oi.snapshot_variant, mv.variant_name) AS variant_name,
         COALESCE(oi.snapshot_color_hex, mv.color_hex) AS color_hex,
         COALESCE(oi.snapshot_image_url, mv.image_url) AS image_url,
         oi.quantity,
         oi.length_cm,
         oi.is_automatic,
         oi.custom_upload_id
       FROM order_items oi
       LEFT JOIN material_variants mv
         ON mv.id = oi.material_variant_id
       LEFT JOIN materials m
         ON m.id = mv.material_id
       WHERE oi.order_id = $1
       ORDER BY oi.position`,
      [o.id]
    ),
    pool.query(
      `SELECT
         COALESCE(oi.snapshot_material, m.name, oi.snapshot_name, 'Custom upload') AS material_name,
         COALESCE(oi.snapshot_variant, mv.variant_name, 'Custom') AS variant_name,
         SUM(oi.quantity * $2)::integer AS quantity_needed,
         SUM(COALESCE(oi.length_cm, 0) * oi.quantity * $2) AS length_needed
       FROM order_items oi
       LEFT JOIN material_variants mv
         ON mv.id = oi.material_variant_id
       LEFT JOIN materials m
         ON m.id = mv.material_id
       WHERE oi.order_id = $1
       GROUP BY
         COALESCE(oi.snapshot_material, m.name, oi.snapshot_name, 'Custom upload'),
         COALESCE(oi.snapshot_variant, mv.variant_name, 'Custom')
       ORDER BY material_name, variant_name`,
      [o.id, o.product_quantity]
    ),
    pool.query(
      `SELECT
         l.from_status,
         l.to_status,
         l.created_at,
         a.full_name
       FROM order_status_logs l
       LEFT JOIN admins a ON a.id = l.changed_by
       WHERE l.order_id = $1
       ORDER BY l.created_at`,
      [o.id]
    ),
    pool.query(
      `SELECT 1
       FROM payments
       WHERE order_id = $1
         AND status = 'rejected'
         AND proof_url IS NOT NULL
       LIMIT 1`,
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
    const reason =
      String(formData.get("reason") ?? "").trim() ||
      "Bukti bayar tidak sesuai";

    await setVerification(code, a.id, false, reason);
    redirect("/admin");
  }

  const s: string = o.status;

  return (
    <div className="space-y-7">
      <header>
        <Link
          href="/admin/pesanan"
          className={`text-sm ${muted} transition hover:text-[#302d28]`}
        >
          ← Semua pesanan
        </Link>

        <p className="mb-2 mt-5 text-xs font-medium uppercase tracking-[0.18em] text-[#987653]">
          Studio Craft / Order Detail
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">
            {o.order_code}
          </h1>

          <span className="border border-[#dedbd3] bg-[#fbfaf7] px-3 py-1.5 text-sm">
            {statusLabel(s, proofRejected)}
          </span>
        </div>
      </header>

      {err && (
        <p
          role="alert"
          className="border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {err}
        </p>
      )}

      <section className={panel}>
        <h2 className="mb-4 font-medium">Informasi Pesanan</h2>

        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className={`text-xs ${muted}`}>Nama pelanggan</p>
            <p className="mt-1 font-medium">{o.customer_name}</p>
          </div>

          <div>
            <p className={`text-xs ${muted}`}>Nomor HP</p>
            <p className="mt-1 font-medium">{o.customer_phone}</p>
          </div>

          <div>
            <p className={`text-xs ${muted}`}>Produk</p>
            <p className="mt-1 font-medium">{o.product_name}</p>
          </div>

          <div>
            <p className={`text-xs ${muted}`}>Ukuran</p>
            <p className="mt-1 font-medium">{o.size_label}</p>
          </div>

          <div>
            <p className={`text-xs ${muted}`}>Jumlah produk</p>
            <p className="mt-1 font-medium">{o.product_quantity} produk</p>
          </div>

          <div>
            <p className={`text-xs ${muted}`}>Metode pembayaran</p>
            <p className="mt-1 font-medium">
              {o.payment_method === "qris" ? "QRIS" : "Tunai / COD"}
            </p>
          </div>

          <div>
            <p className={`text-xs ${muted}`}>Total pembayaran</p>
            <p className="mt-1 text-lg font-semibold">
              {rupiah(o.total_price)}
            </p>
          </div>

          {o.pay_amount != null && (
            <div>
              <p className={`text-xs ${muted}`}>Nominal pembayaran</p>
              <p className="mt-1 font-medium">{rupiah(o.pay_amount)}</p>
            </div>
          )}
        </div>

        {o.customer_note && (
          <div className="mt-5 border-t border-[#dedbd3] pt-4">
            <p className={`text-xs ${muted}`}>Catatan pelanggan</p>
            <p className="mt-1 text-sm">{o.customer_note}</p>
          </div>
        )}

        <div className="mt-5 space-y-2 border-t border-[#dedbd3] pt-4 text-sm">
          {o.expires_at && s === "pending_payment" && !o.paid_at && (
            <p>
              <span className={muted}>Batas pembayaran: </span>
              {formatDateTime(new Date(o.expires_at).toISOString())}
            </p>
          )}

          {o.paid_at && (
            <p>
              <span className={muted}>Dibayar: </span>
              {formatDateTime(new Date(o.paid_at).toISOString())}
            </p>
          )}

          {o.reject_reason && s === "cancelled" && (
            <p className="text-red-700">
              Alasan pembatalan: {o.reject_reason}
            </p>
          )}
        </div>
      </section>

      <section className={panel}>
        <h2 className="font-medium">Komposisi Produk</h2>
        <p className={`mt-1 text-xs ${muted}`}>
          Material dan varian yang dipilih untuk setiap produk.
        </p>

        <div className="mt-5 space-y-3">
          {items.rows.map((item) => (
            <div
              key={item.position}
              className="flex items-center gap-3 border border-[#dedbd3] p-3"
            >
              {item.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.image_url}
                  alt={item.name ?? "Material"}
                  className="h-12 w-12 shrink-0 border border-[#dedbd3] object-cover"
                />
              ) : (
                <span
                  className="h-10 w-10 shrink-0 rounded-full border border-[#dedbd3]"
                  style={{ backgroundColor: item.color_hex ?? "#ffffff" }}
                />
              )}

              <div className="min-w-0 text-sm">
                <p className="font-medium">{item.name ?? "Material"}</p>
                {item.material_name && (
                  <p className={muted}>{item.material_name}</p>
                )}
                {item.variant_name && (
                  <p className={muted}>Varian: {item.variant_name}</p>
                )}
                <p className={muted}>
                  {item.length_cm !== null
                    ? `${item.length_cm} cm per produk`
                    : `${item.quantity} pcs per produk`}
                </p>
                {item.is_automatic && (
                  <p className="text-xs text-[#987653]">Komponen otomatis</p>
                )}
                {item.custom_upload_id && (
                  <p className="text-xs text-[#987653]">Custom upload</p>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 border-t border-[#dedbd3] pt-4">
          <p className={`mb-2 text-xs ${muted}`}>
            Total bahan yang perlu disiapkan untuk {o.product_quantity} produk
          </p>
          <div className="space-y-2 text-sm">
            {groups.rows.map((group) => (
              <div key={`${group.material_name}-${group.variant_name}`}>
                <p className="font-medium">{group.material_name}</p>
                <p className={muted}>
                  {group.variant_name} ·{" "}
                  {Number(group.length_needed) > 0
                    ? `${Number(group.length_needed)} cm`
                    : `${group.quantity_needed} pcs`}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {o.payment_method === "cash" &&
        o.pay_status === "pending" &&
        !["cancelled", "expired"].includes(s) && (
          <section className={`${panel} border-[#cbd8c7]`}>
            <h2 className="font-medium">Pembayaran COD</h2>
            <p className={`mt-2 text-sm ${muted}`}>
              Konfirmasi setelah pembeli memberikan uang tunai dan admin
              memastikan pembayaran sudah diterima.
            </p>

            <form action={confirmCashPayment} className="mt-4">
              <input type="hidden" name="code" value={o.order_code} />
              <button className="w-full bg-[#526b50] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#40563e]">
                Konfirmasi pembayaran diterima
              </button>
            </form>
          </section>
        )}

      {o.proof_url && (
        <section className={panel}>
          <h2 className="font-medium">Bukti Pembayaran</h2>
          <p className={`mt-1 text-xs ${muted}`}>
            Bukti pembayaran yang dikirim pelanggan.
          </p>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/admin/bukti/${o.order_code}`}
            alt={`Bukti pembayaran ${o.order_code}`}
            className="mt-4 max-h-[500px] max-w-full border border-[#dedbd3] object-contain"
          />
        </section>
      )}

      {s === "awaiting_verification" && (
        <section className={panel}>
          <h2 className="font-medium">Verifikasi Pembayaran</h2>
          <p className={`mt-1 text-sm ${muted}`}>
            Periksa bukti pembayaran sebelum menyetujui atau menolak pesanan.
          </p>

          <div className="mt-5 space-y-4">
            <form action={approve}>
              <button className="w-full bg-[#526b50] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#40563e]">
                Setujui pembayaran
              </button>
            </form>

            <form action={reject} className="space-y-3">
              <input
                name="reason"
                placeholder="Alasan penolakan (opsional)"
                className="w-full border border-[#dedbd3] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#987653]"
              />

              <button className="w-full border border-red-200 px-4 py-3 text-sm font-medium text-red-700 transition hover:bg-red-50">
                Tolak bukti bayar
              </button>
            </form>
          </div>
        </section>
      )}

      {s === "pending_payment" && (
        <section className={panel}>
          <h2 className="font-medium">Tindakan Pesanan</h2>

          <div className="mt-4 space-y-4">
            {o.payment_method === "cash" ? (
              <>
                <p className={`text-sm ${muted}`}>
                  Pesanan menggunakan COD. Pembayaran dilakukan ketika barang
                  diterima pembeli.
                </p>

                <StatusButton
                  code={o.order_code}
                  to="confirmed"
                  label="Konfirmasi pesanan COD"
                  className="bg-[#526b50] hover:bg-[#40563e]"
                />
              </>
            ) : (
              <>
                <p className={`text-sm ${muted}`}>
                  Kalau dana QRIS sudah masuk tetapi pembeli belum mengunggah
                  bukti, kamu bisa menandai lunas secara manual.
                </p>

                <StatusButton
                  code={o.order_code}
                  to="confirmed"
                  label="Tandai lunas"
                  className="bg-[#526b50] hover:bg-[#40563e]"
                />
              </>
            )}

            <div className="border-t border-[#dedbd3] pt-4">
              <CancelForm code={o.order_code} />
            </div>
          </div>
        </section>
      )}

      {s === "confirmed" && (
        <section className={panel}>
          <h2 className="font-medium">Tindakan Pesanan</h2>

          <div className="mt-4 space-y-4">
            <StatusButton
              code={o.order_code}
              to="in_production"
              label="Mulai produksi"
              className="bg-[#302d28] hover:bg-[#51483e]"
            />

            <div className="border-t border-[#dedbd3] pt-4">
              <CancelForm
                code={o.order_code}
                warning={
                  o.payment_method === "cash"
                    ? "Pesanan COD ini belum dibayar. Pastikan pembatalan sudah dikonfirmasi kepada pembeli."
                    : "Pesanan ini sudah dibayar. Pastikan uangnya dikembalikan kepada pembeli jika dibatalkan."
                }
              />
            </div>
          </div>
        </section>
      )}

      {s === "in_production" && (
        <section className={panel}>
          <h2 className="font-medium">Produksi</h2>
          <p className={`mt-1 text-sm ${muted}`}>
            Setelah produk selesai dibuat, tandai pesanan siap diambil.
          </p>

          <div className="mt-4">
            <StatusButton
              code={o.order_code}
              to="ready"
              label="Tandai siap diambil"
              className="bg-[#302d28] hover:bg-[#51483e]"
            />
          </div>
        </section>
      )}

      {s === "ready" && (
        <section className={panel}>
          <h2 className="font-medium">Penyelesaian Pesanan</h2>

          {o.payment_method === "cash" && (
            <p className={`mt-2 text-sm ${muted}`}>
              Pastikan uang tunai sudah diterima dari pembeli sebelum
              menyelesaikan pesanan.
            </p>
          )}

          <div className="mt-4">
            <StatusButton
              code={o.order_code}
              to="completed"
              label="Tandai selesai"
              className="bg-[#526b50] hover:bg-[#40563e]"
            />
          </div>
        </section>
      )}

      <section className={panel}>
        <h2 className="font-medium">Riwayat Status</h2>
        <div className="mt-4 space-y-4">
          {logs.rows.map((log, i) => (
            <div key={i} className="border-l-2 border-[#dedbd3] pl-4">
              <p className="text-xs text-[#987653]">
                {formatDateTime(new Date(log.created_at).toISOString())}
              </p>

              <p className="mt-1 text-sm font-medium">
                {log.from_status
                  ? `${statusLabel(log.from_status)} → `
                  : ""}
                {statusLabel(log.to_status)}
              </p>

              <p className={`mt-1 text-xs ${muted}`}>
                {log.full_name ?? "Sistem / pembeli"}
              </p>
            </div>
          ))}
        </div>
      </section>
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
    <main className="min-h-screen bg-[#f4f1eb] px-4 py-6 text-[#302d28] md:px-8 md:py-10">
      <div className="mx-auto max-w-4xl">
        <Suspense
          fallback={
            <p className="text-sm text-[#716c63]">Memuat detail pesanan...</p>
          }
        >
          <OrderDetailView params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
