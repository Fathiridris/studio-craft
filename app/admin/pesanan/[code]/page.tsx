import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { pool, requireAdmin, setVerification } from "../../lib";

export default async function OrderDetail({ params }: { params: Promise<{ code: string }> }) {
  const admin = await requireAdmin();
  const { code } = await params;

  const r = await pool.query(
    `SELECT o.*, p.amount AS pay_amount, p.method, p.proof_url, p.status AS pay_status, p.reject_reason
     FROM orders o
     LEFT JOIN LATERAL (SELECT * FROM payments WHERE order_id=o.id ORDER BY created_at DESC LIMIT 1) p ON true
     WHERE o.order_code=$1`,
    [code]
  );
  const o = r.rows[0];
  if (!o) notFound();
  const canVerify = o.status === "awaiting_verification";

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

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <Link href="/admin" className="text-sm text-gray-500">← Kembali</Link>
      <h1 className="text-2xl font-semibold">{o.order_code}</h1>

      <div className="space-y-1 rounded-xl border p-4 text-sm">
        <div>Nama: <b>{o.customer_name}</b></div>
        <div>HP: <b>{o.customer_phone}</b></div>
        {o.customer_note && <div>Catatan: {o.customer_note}</div>}
        <div>Status pesanan: <b>{o.status}</b></div>
        <div>Nominal bayar: <b>Rp {Number(o.pay_amount ?? 0).toLocaleString("id-ID")}</b> ({o.method ?? "-"})</div>
        {o.reject_reason && <div className="text-red-600">Alasan tolak sebelumnya: {o.reject_reason}</div>}
      </div>

      {o.proof_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/admin/bukti/${code}`} alt="Bukti bayar" className="max-h-[70vh] rounded-xl border" />
      ) : (
        <p className="text-gray-500">Belum ada bukti bayar.</p>
      )}

      {canVerify && (
        <div className="space-y-4">
          <form action={approve}>
            <button className="w-full rounded bg-green-600 p-3 font-medium text-white">Setujui pembayaran</button>
          </form>
          <form action={reject} className="space-y-2">
            <input name="reason" placeholder="Alasan penolakan (opsional)" className="w-full rounded border p-2" />
            <button className="w-full rounded bg-red-600 p-3 font-medium text-white">Tolak bukti bayar</button>
          </form>
        </div>
      )}
    </main>
  );
}