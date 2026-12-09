import Link from "next/link";
import { redirect } from "next/navigation";
import { pool, requireAdmin, destroySession } from "./lib";
import { createPasswordResetToken } from "@/lib/customer-auth";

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

  const cashOrders = (
  await pool.query(
    `SELECT
       o.order_code,
       o.customer_name,
       o.customer_phone,
       o.total_price,
       o.status,
       p.status AS pay_status
     FROM orders o
     LEFT JOIN LATERAL (
       SELECT status
       FROM payments
       WHERE order_id = o.id
       ORDER BY created_at DESC
       LIMIT 1
     ) p ON true
     WHERE o.payment_method = 'cash'
       AND p.status = 'pending'
       AND o.status NOT IN ('cancelled', 'expired')
     ORDER BY o.created_at DESC`
  )
).rows;

const paidOrders = (
  await pool.query(
    `SELECT
       o.order_code,
       o.customer_name,
       o.customer_phone,
       p.method,
       p.amount,
       p.verified_at
     FROM orders o
     JOIN LATERAL (
       SELECT method, amount, verified_at
       FROM payments
       WHERE order_id = o.id
         AND status = 'verified'
       ORDER BY verified_at DESC NULLS LAST, created_at DESC
       LIMIT 1
     ) p ON true
     ORDER BY p.verified_at DESC NULLS LAST
     LIMIT 20`
  )
).rows;

  const resetRequests = (
    await pool.query(
      `SELECT id, email, created_at, processed_at
         FROM password_reset_requests
        ORDER BY processed_at NULLS FIRST, created_at DESC
        LIMIT 20`
    )
  ).rows as { id: string; email: string; created_at: string; processed_at: string | null }[];

  // Proses permintaan reset: buat token reset (mekanisme yang sama dengan
  // halaman pelanggan), tandai permintaan diproses, lalu tampilkan link
  // di /admin/pelanggan untuk disalin dan dikirim manual ke email customer.
  async function processResetRequest(formData: FormData) {
    "use server";
    await requireAdmin();
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const req = await createPasswordResetToken(email);
    if (!req.ok) {
      redirect(`/admin/pelanggan?err=${req.reason}&email=${encodeURIComponent(email)}`);
    }
    await pool.query(
      "UPDATE password_reset_requests SET processed_at = now() WHERE email = $1 AND processed_at IS NULL",
      [email]
    );
    redirect(`/admin/pelanggan?link=${encodeURIComponent(`/reset-password?token=${req.token}`)}&email=${encodeURIComponent(email)}`);
  }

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

      <div className="flex flex-wrap gap-3">
  <Link
    href="/admin/stok"
    className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50">
    Kelola Stok
  </Link>

  <Link
    href="/admin/katalog"
    className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
  >
    Kelola Katalog
  </Link>

  <Link
    href="/admin/pelanggan"
    className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
  >
    Pelanggan
  </Link>

  <Link
    href="/admin/password"
    className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50"
  >
    Ganti Password
  </Link>
</div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {counts.map((c) => (
          <div key={c.status} className="rounded-xl border p-4">
            <div className="text-2xl font-semibold">{c.n}</div>
            <div className="text-xs text-gray-500">{c.status}</div>
          </div>
        ))}
      </section>
      
      <section>
        <h2 className="mb-3 text-lg font-semibold">
          Permintaan Reset Password ({resetRequests.filter((r) => !r.processed_at).length} menunggu)
        </h2>
        {resetRequests.length === 0 ? (
          <p className="text-gray-500">Belum ada permintaan reset password.</p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {resetRequests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <div className="font-medium">{r.email}</div>
                  <div className="text-xs text-gray-500">
                    Diminta: {new Date(r.created_at).toLocaleString("id-ID")}
                    {r.processed_at && ` · Diproses: ${new Date(r.processed_at).toLocaleString("id-ID")}`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {r.processed_at ? (
                    <span className="rounded-full bg-green-100 px-2 py-1 text-xs text-green-700">
                      Sudah diproses
                    </span>
                  ) : (
                    <form action={processResetRequest}>
                      <input type="hidden" name="email" value={r.email} />
                      <button className="rounded border px-3 py-1 text-sm hover:bg-gray-50">
                        Buat Link Reset
                      </button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">
          Pesanan COD — Menunggu Pembayaran ({cashOrders.length})
        </h2>

  {cashOrders.length === 0 ? (
    <p className="text-gray-500">
      Tidak ada pembayaran COD yang menunggu konfirmasi.
    </p>
  ) : (
    <ul className="divide-y rounded-xl border">
      {cashOrders.map((w) => (
        <li key={w.order_code}>
          <Link
            href={`/admin/pesanan/${w.order_code}`}
            className="flex items-center justify-between gap-4 p-4 hover:bg-gray-50"
          >
            <div>
              <div className="font-medium">{w.order_code}</div>
              <div className="text-sm text-gray-500">
                {w.customer_name} · {w.customer_phone}
              </div>
              <div className="mt-1 text-xs text-gray-500">
                Status pesanan: {w.status}
              </div>
            </div>

            <div className="text-right">
              <div className="font-medium">
                Rp {Number(w.total_price).toLocaleString("id-ID")}
              </div>
              <div className="text-xs text-green-600">
                COD · Belum dibayar
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )}
</section>


<section>
  <h2 className="mb-3 text-lg font-semibold">
    Riwayat Pembayaran ({paidOrders.length})
  </h2>

  {paidOrders.length === 0 ? (
    <p className="text-gray-500">
      Belum ada pembayaran yang dikonfirmasi.
    </p>
  ) : (
    <ul className="divide-y rounded-xl border">
      {paidOrders.map((p) => (
        <li key={p.order_code} className="p-4">
          <Link
            href={`/admin/pesanan/${p.order_code}`}
            className="flex flex-wrap items-center justify-between gap-3 hover:opacity-70"
          >
            <div>
              <div className="font-medium">{p.order_code}</div>
              <div className="text-sm text-gray-500">
                {p.customer_name} · {p.customer_phone}
              </div>
              <div className="mt-1 text-xs text-gray-500">
                {p.method === "qris" ? "QRIS" : "Tunai / COD"}
                {p.verified_at &&
                  ` · ${new Date(p.verified_at).toLocaleString("id-ID")}`}
              </div>
            </div>

            <div className="text-right">
              <div className="font-medium">
                Rp {Number(p.amount).toLocaleString("id-ID")}
              </div>
              <div className="text-xs text-green-600">
                Lunas / Terverifikasi
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )}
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