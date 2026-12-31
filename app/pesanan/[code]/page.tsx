
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getOrderByCode, getPaymentSettings } from "@/lib/queries";
import { formatDate, formatDateTime, rupiah } from "@/lib/format";
import { statusLabel } from "@/lib/status";
import ProofForm from "./ProofForm";

async function OrderView({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = await params;
  const code = decodeURIComponent(rawCode).toUpperCase();
  if (!/^SC-[A-Z2-9]{6}$/.test(code)) notFound();

  await connection();
  const order = await getOrderByCode(code);
  if (!order) notFound();

  const waitingQris =
    order.paymentMethod === "qris" && order.status === "pending_payment";
  const waitingCash =
    order.paymentMethod === "cash" &&
    order.status === "pending_payment" &&
    !order.paidAt;
  const inactive = order.status === "expired" || order.status === "cancelled";
  const settings = waitingQris ? await getPaymentSettings() : null;

  const maxProductionAt = new Date(
    new Date(order.createdAt).getTime() + 7 * 24 * 60 * 60 * 1000
  ).toISOString();

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#987653]">Kode pesanan</p>
        <h1 className="font-serif text-4xl tracking-wider">{order.code}</h1>
        <p className="mt-3 inline-block border border-[#dedbd3] bg-[#fbfaf7] px-3 py-1 text-sm text-[#987653]">
          {statusLabel(order.status, order.proofRejected)}
        </p>
      </header>

      {waitingQris && settings && (
        <section className="flex flex-col gap-3 border border-[#dedbd3] bg-[#fbfaf7] p-5">
          <h2 className="font-serif text-2xl">Bayar dengan QRIS</h2>
          <p>
            Total yang dibayar: <strong>{rupiah(order.totalPrice)}</strong>
          </p>
          {settings.qrisImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.qrisImageUrl}
              alt={`QRIS ${settings.merchantName}`}
              className="w-64 max-w-full self-center border border-[#dedbd3]"
            />
          ) : (
            <p className="border border-dashed border-[#dedbd3] p-6 text-center text-sm">
              QRIS belum dipasang oleh penjual. Hubungi penjual untuk pembayaran.
            </p>
          )}
          {settings.instructions && <p className="text-sm">{settings.instructions}</p>}
          {order.expiresAt && (
            <p className="text-sm">
              Bayar sebelum {formatDateTime(order.expiresAt)}.
            </p>
          )}
          {order.lastRejectReason && (
            <p className="border border-[#dedbd3] bg-[#f4f1eb] p-3 text-sm">
              Bukti bayar sebelumnya ditolak: {order.lastRejectReason}
            </p>
          )}
          <ProofForm code={order.code} />
        </section>
      )}

      {waitingCash && (
        <section className="flex flex-col gap-2 border border-[#dedbd3] bg-[#fbfaf7] p-5">
          <h2 className="font-serif text-2xl">Bayar Tunai</h2>
          <p>
            Tunjukkan kode <strong>{order.code}</strong> ke penjual dan bayar{" "}
            <strong>{rupiah(order.totalPrice)}</strong> langsung.
          </p>
          {order.expiresAt && (
            <p className="text-sm">
              Pesanan dibatalkan otomatis jika belum dibayar sebelum{" "}
              {formatDateTime(order.expiresAt)}.
            </p>
          )}
        </section>
      )}

      {order.status === "pending_payment" && order.paidAt && (
        <p className="border border-[#dedbd3] bg-[#fbfaf7] p-5">
          Pembayaran tunai sudah diterima. Penjual akan memproses pesananmu.
        </p>
      )}

      {order.status === "awaiting_verification" && (
        <p className="border border-[#dedbd3] bg-[#fbfaf7] p-5">
          Bukti bayar sudah diterima. Penjual akan memverifikasinya
        </p>
      )}

      {(order.status === "expired" || order.status === "cancelled") && (
        <p className="border border-[#dedbd3] bg-[#fbfaf7] p-5">
          {order.status === "cancelled" && order.proofRejected
            ? "Bukti bayar ditolak penjual, jadi pesanan dibatalkan."
            : "Pesanan ini sudah tidak berlaku."}
          {order.lastRejectReason && <> Alasan: {order.lastRejectReason}.</>}{" "}
          Silakan buat pesanan baru jika masih ingin memesan.
        </p>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-serif text-2xl">Rincian</h2>
        <p>
          {order.productName} - {order.sizeLabel} - {order.productQuantity} produk
        </p>
        {!inactive && (
          <p className="border border-[#dedbd3] bg-[#f4f1eb] p-3 text-sm">
            Produk membutuhkan waktu maksimal 7 hari untuk dibuat.
            <br />
            Batas waktu pembuatan (dibuat + 7 hari): {formatDate(maxProductionAt)}.
          </p>
        )}
        <p>
          Total: <strong>{rupiah(order.totalPrice)}</strong> (
          {order.paymentMethod === "qris" ? "QRIS" : "Tunai"})
        </p>

        <ol className="mt-2 flex flex-col gap-2">
          {order.items.map((item) => (
            <li
              key={item.position}
              className="flex items-center gap-3 border border-[#dedbd3] bg-[#fbfaf7] p-3 text-sm"
            >
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.imageUrl}
                  alt={item.name ?? "Material"}
                  className="h-12 w-12 rounded border border-[#dedbd3] object-cover"
                />
              ) : (
                <span
                  className="h-10 w-10 shrink-0 rounded-full border border-[#dedbd3]"
                  style={{ backgroundColor: item.colorHex ?? "#ffffff" }}
                />
              )}

              <span className="min-w-0">
                <strong>{item.name ?? "Material"}</strong>
                {item.materialName && (
                  <>
                    <br />
                    {item.materialName}
                  </>
                )}
                {item.variantName && item.variantName !== item.name && (
                  <>
                    <br />
                    Varian: {item.variantName}
                  </>
                )}
                <br />
                {item.lengthCm !== null
                  ? `${item.lengthCm} cm`
                  : `Jumlah per produk: ${item.quantity}`}
                {item.isAutomatic && " · Otomatis"}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <Link href="/" className="underline">
        Kembali ke beranda
      </Link>
    </div>
  );
}

export default function OrderPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <main className="min-h-screen bg-[#f7f5f0] text-[#302d28]">
      <div className="mx-auto max-w-2xl p-5 md:p-10">
      <Suspense fallback={<p>Memuat...</p>}>
        <OrderView params={params} />
      </Suspense>
      </div>
    </main>
  );
}
