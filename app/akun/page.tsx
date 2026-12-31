import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { logoutAction } from "@/app/auth-actions";
import { getCustomer } from "@/lib/customer-auth";
import { getOrdersForCustomer } from "@/lib/queries";
import { statusLabel } from "@/lib/status";
import { formatDateTime, rupiah } from "@/lib/format";

async function AccountView() {
  const customer = await getCustomer();
  if (!customer) redirect("/masuk");
  const orders = await getOrdersForCustomer(customer.id);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
  <div>
    <h1 className="font-serif text-4xl tracking-tight">Studio Craft</h1>
    <p className="text-[#716c63]">Halo, {customer.fullName}</p>
  </div>

  <div className="flex flex-wrap gap-2">
    <Link
      href="/"
      className="border border-[#302d28] px-4 py-2 text-sm transition-colors hover:bg-[#302d28] hover:text-[#f7f5f0]"
    >
      ← Dashboard Utama
    </Link>

    <form action={logoutAction}>
      <button
        type="submit"
        className="border border-[#302d28] px-4 py-2 text-sm transition-colors hover:bg-[#302d28] hover:text-[#f7f5f0]"
      >
        Keluar
      </button>
    </form>
  </div>
</header>

      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-2xl">Pesanan Saya ({orders.length})</h2>
        {orders.length === 0 && (
          <p className="text-[#716c63]">
            Belum ada pesanan.{" "}
            <Link href="/builder" className="underline">
              Mulai merangkai
            </Link>
          </p>
        )}
        {orders.map((o) => (
          <Link
            key={o.code}
            href={`/pesanan/${o.code}`}
            className="flex flex-col gap-1 border border-[#dedbd3] bg-[#fbfaf7] p-5 transition-colors hover:border-[#987653]"
          >
            <div className="flex items-center justify-between gap-2">
              <strong className="tracking-wider">{o.code}</strong>
              <span className="border border-[#dedbd3] bg-[#f4f1eb] px-3 py-1 text-xs text-[#987653]">
                {statusLabel(o.status, o.proofRejected)}
              </span>
            </div>
            <p>
              {o.productName} - {o.sizeLabel} - {o.productQuantity} produk
            </p>
            <p>
              {rupiah(o.totalPrice)} ({o.paymentMethod === "qris" ? "QRIS" : "Tunai"}) - {formatDateTime(o.createdAt)}
            </p>
            {o.status === "cancelled" && o.rejectReason && <p className="text-sm">Alasan: {o.rejectReason}</p>}
          </Link>
        ))}
      </section>
    </div>
  );
}

export default function AkunPage() {
  return (
    <main className="min-h-screen bg-[#f7f5f0] text-[#302d28]">
      <div className="mx-auto max-w-2xl p-5 md:p-10">
      <Suspense fallback={<p>Memuat...</p>}>
        <AccountView />
      </Suspense>
      </div>
    </main>
  );
}
