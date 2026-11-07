import Link from "next/link";
import { redirect } from "next/navigation";
import { pool, requireAdmin, destroySession } from "./lib";

export default async function AdminDashboard() {
  const admin = await requireAdmin();

  const counts = (await pool.query("SELECT status, count(*)::int AS n FROM orders GROUP BY status")).rows as { status: string; n: number }[];
  const waiting = (
    await pool.query(
      `SELECT o.order_code, o.customer_name, o.customer_phone, p.amount, p.created_at
       FROM orders o
       LEFT JOIN LATERAL (SELECT amount, created_at FROM payments WHERE order_id=o.id ORDER BY created_at DESC LIMIT 1) p ON true
       WHERE o.status='awaiting_verification'
       ORDER BY p.created_at ASC`
    )
  ).rows;

  async function logout() {
    "use server";
    await destroySession();
    redirect("/admin/login");
  }

  return (
    <main className="mx-auto max-w-4xl space-y-8 p-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard Admin</h1>
          <p className="text-sm text-gray-500">Halo, {admin.full_name}</p>
        </div>
        <form action={logout}><button className="rounded border px-3 py-1 text-sm">Keluar</button></form>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {counts.map((c) => (
          <div key={c.status} className="rounded-xl border p-4">
            <div className="text-2xl font-semibold">{c.n}</div>
            <div className="text-xs text-gray-500">{c.status}</div>
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Menunggu verifikasi ({waiting.length})</h2>
        {waiting.length === 0 ? (
          <p className="text-gray-500">Tidak ada bukti bayar yang perlu dicek.</p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {waiting.map((w) => (
              <li key={w.order_code}>
                <Link href={`/admin/pesanan/${w.order_code}`} className="flex items-center justify-between p-4 hover:bg-gray-50">
                  <div>
                    <div className="font-medium">{w.order_code}</div>
                    <div className="text-sm text-gray-500">{w.customer_name} · {w.customer_phone}</div>
                  </div>
                  <div className="text-right font-medium">Rp {Number(w.amount ?? 0).toLocaleString("id-ID")}</div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}