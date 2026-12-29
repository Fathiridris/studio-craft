
import Link from "next/link";
import { redirect } from "next/navigation";
import { pool, requireAdmin, destroySession } from "./lib";
import { createPasswordResetToken } from "@/lib/customer-auth";

const navItems = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/pesanan", label: "Pesanan" },
  { href: "/admin/stok", label: "Kelola Stok" },
  { href: "/admin/katalog", label: "Kelola Katalog" },
  { href: "/admin/material", label: "Material" },
  { href: "/admin/qris", label: "Pembayaran QRIS" },
  { href: "/admin/pelanggan", label: "Pelanggan" },
  { href: "/admin/password", label: "Ganti Password" },
];

const panel = "border border-[#dedbd3] bg-[#fbfaf7]";
const muted = "text-[#716c63]";

const rupiah = (value: number) =>
  `Rp ${Number(value).toLocaleString("id-ID")}`;

export default async function AdminDashboard() {
  const admin = await requireAdmin();

  const counts = (
    await pool.query(
      "SELECT status, count(*)::int AS n FROM orders GROUP BY status"
    )
  ).rows as { status: string; n: number }[];

  const waiting = (
    await pool.query(
      `SELECT o.order_code, o.customer_name, o.customer_phone, p.amount, p.created_at
       FROM orders o
       LEFT JOIN LATERAL (
         SELECT amount, created_at
         FROM payments
         WHERE order_id = o.id
         ORDER BY created_at DESC
         LIMIT 1
       ) p ON true
       WHERE o.status = 'awaiting_verification'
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
  ).rows as {
    id: string;
    email: string;
    created_at: string;
    processed_at: string | null;
  }[];

  async function processResetRequest(formData: FormData) {
    "use server";

    await requireAdmin();

    const email = String(formData.get("email") ?? "")
      .trim()
      .toLowerCase();

    const req = await createPasswordResetToken(email);

    if (!req.ok) {
      redirect(
        `/admin/pelanggan?err=${req.reason}&email=${encodeURIComponent(email)}`
      );
    }

    await pool.query(
      "UPDATE password_reset_requests SET processed_at = now() WHERE email = $1 AND processed_at IS NULL",
      [email]
    );

    redirect(
      `/admin/pelanggan?link=${encodeURIComponent(`/reset-password?token=${req.token}`)}&email=${encodeURIComponent(email)}`
    );
  }

  async function logout() {
    "use server";

    await destroySession();
    redirect("/admin/login");
  }

  const pendingReset = resetRequests.filter((r) => !r.processed_at).length;

  return (
    <main className="min-h-screen bg-[#f4f1eb] text-[#302d28]">
      <div className="mx-auto flex min-h-screen max-w-[1600px]">
        <aside className="hidden w-64 shrink-0 border-r border-[#dedbd3] bg-[#fbfaf7] p-6 lg:flex lg:flex-col">
          <Link href="/admin" className="font-serif text-2xl">
            Studio Craft
          </Link>
          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[#987653]">
            Admin workspace
          </p>

          <nav className="mt-12 space-y-1">
            {navItems.map((item) => {
              const active = item.href === "/admin";

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`block px-4 py-3 text-sm transition-colors ${
                    active
                      ? "bg-[#302d28] text-[#f7f5f0]"
                      : "text-[#716c63] hover:bg-[#f1eee7] hover:text-[#302d28]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto border-t border-[#dedbd3] pt-5">
            <p className="text-sm font-medium">{admin.full_name}</p>
            <p className="mt-1 text-xs text-[#716c63]">Administrator</p>
            <form action={logout} className="mt-4">
              <button className="w-full border border-[#d8d3c9] px-4 py-2 text-sm transition-colors hover:border-[#302d28]">
                Keluar
              </button>
            </form>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="border-b border-[#dedbd3] bg-[#fbfaf7] px-5 py-4 sm:px-8 lg:px-10">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-serif text-xl lg:hidden">Studio Craft</p>
                <p className="text-xs text-[#716c63]">
                  Admin workspace
                </p>
              </div>

              <form action={logout} className="lg:hidden">
                <button className="border border-[#d8d3c9] px-3 py-2 text-xs">
                  Keluar
                </button>
              </form>

              <p className="hidden text-sm text-[#716c63] lg:block">
                Halo, {admin.full_name}
              </p>
            </div>

            <nav className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`shrink-0 border px-3 py-2 text-xs ${
                    item.href === "/admin"
                      ? "border-[#302d28] bg-[#302d28] text-[#f7f5f0]"
                      : "border-[#dedbd3] text-[#716c63]"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </header>

          <div className="space-y-8 px-5 py-8 sm:px-8 lg:px-10">
            <section>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#987653]">
                Overview
              </p>
              <h1 className="mt-2 font-serif text-3xl sm:text-4xl">
                Dashboard Admin
              </h1>
              <p className={`mt-2 text-sm ${muted}`}>
                Ringkasan aktivitas dan pesanan Studio Craft
              </p>
            </section>

            <section>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-serif text-xl">Status Pesanan</h2>
                <Link
                  href="/admin/pesanan"
                  className="text-xs underline underline-offset-4"
                >
                  Lihat semua
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {counts.map((c) => (
                  <div key={c.status} className={`${panel} p-5`}>
                    <p className="font-serif text-3xl">{c.n}</p>
                    <p className={`mt-2 text-xs ${muted}`}>{c.status}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className={`${panel} p-5 sm:p-6`}>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-xl">
                    Permintaan Reset Password
                  </h2>
                  <p className={`mt-1 text-xs ${muted}`}>
                    {pendingReset} permintaan menunggu diproses
                  </p>
                </div>
                <span className="border border-[#dedbd3] px-3 py-1 text-xs">
                  {resetRequests.length} permintaan
                </span>
              </div>

              {resetRequests.length === 0 ? (
                <p className={`text-sm ${muted}`}>
                  Belum ada permintaan reset password
                </p>
              ) : (
                <ul className="divide-y divide-[#dedbd3]">
                  {resetRequests.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-4 py-4"
                    >
                      <div>
                        <p className="text-sm font-medium">{r.email}</p>
                        <p className={`mt-1 text-xs ${muted}`}>
                          Diminta: {new Date(r.created_at).toLocaleString("id-ID")}
                          {r.processed_at &&
                            ` · Diproses: ${new Date(r.processed_at).toLocaleString("id-ID")}`}
                        </p>
                      </div>

                      {r.processed_at ? (
                        <span className="bg-[#edf1e9] px-3 py-1 text-xs text-[#52634b]">
                          Sudah diproses
                        </span>
                      ) : (
                        <form action={processResetRequest}>
                          <input
                            type="hidden"
                            name="email"
                            value={r.email}
                          />
                          <button className="bg-[#302d28] px-4 py-2 text-xs text-[#f7f5f0] hover:bg-[#49443c]">
                            Buat Link Reset
                          </button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={`${panel} p-5 sm:p-6`}>
              <div className="mb-5">
                <h2 className="font-serif text-xl">
                  Pesanan COD
                </h2>
                <p className={`mt-1 text-xs ${muted}`}>
                  {cashOrders.length} pembayaran menunggu konfirmasi
                </p>
              </div>

              {cashOrders.length === 0 ? (
                <p className={`text-sm ${muted}`}>
                  Tidak ada pembayaran COD yang menunggu konfirmasi
                </p>
              ) : (
                <ul className="divide-y divide-[#dedbd3]">
                  {cashOrders.map((w) => (
                    <li key={w.order_code}>
                      <Link
                        href={`/admin/pesanan/${w.order_code}`}
                        className="flex flex-wrap items-center justify-between gap-4 py-4 hover:opacity-70"
                      >
                        <div>
                          <p className="text-sm font-medium">{w.order_code}</p>
                          <p className={`mt-1 text-xs ${muted}`}>
                            {w.customer_name} · {w.customer_phone}
                          </p>
                          <p className={`mt-1 text-xs ${muted}`}>
                            Status pesanan: {w.status}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-medium">
                            {rupiah(w.total_price)}
                          </p>
                          <p className="mt-1 text-xs text-[#987653]">
                            COD · Belum dibayar
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={`${panel} p-5 sm:p-6`}>
              <div className="mb-5">
                <h2 className="font-serif text-xl">
                  Menunggu Verifikasi
                </h2>
                <p className={`mt-1 text-xs ${muted}`}>
                  {waiting.length} bukti pembayaran perlu diperiksa
                </p>
              </div>

              {waiting.length === 0 ? (
                <p className={`text-sm ${muted}`}>
                  Tidak ada bukti bayar yang perlu dicek
                </p>
              ) : (
                <ul className="divide-y divide-[#dedbd3]">
                  {waiting.map((w) => (
                    <li key={w.order_code}>
                      <Link
                        href={`/admin/pesanan/${w.order_code}`}
                        className="flex flex-wrap items-center justify-between gap-4 py-4 hover:opacity-70"
                      >
                        <div>
                          <p className="text-sm font-medium">{w.order_code}</p>
                          <p className={`mt-1 text-xs ${muted}`}>
                            {w.customer_name} · {w.customer_phone}
                          </p>
                        </div>
                        <p className="text-sm font-medium">
                          {rupiah(w.amount ?? 0)}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={`${panel} p-5 sm:p-6`}>
              <div className="mb-5">
                <h2 className="font-serif text-xl">Riwayat Pembayaran</h2>
                <p className={`mt-1 text-xs ${muted}`}>
                  {paidOrders.length} pembayaran terverifikasi
                </p>
              </div>

              {paidOrders.length === 0 ? (
                <p className={`text-sm ${muted}`}>
                  Belum ada pembayaran yang dikonfirmasi.
                </p>
              ) : (
                <ul className="divide-y divide-[#dedbd3]">
                  {paidOrders.map((p) => (
                    <li key={p.order_code}>
                      <Link
                        href={`/admin/pesanan/${p.order_code}`}
                        className="flex flex-wrap items-center justify-between gap-4 py-4 hover:opacity-70"
                      >
                        <div>
                          <p className="text-sm font-medium">{p.order_code}</p>
                          <p className={`mt-1 text-xs ${muted}`}>
                            {p.customer_name} · {p.customer_phone}
                          </p>
                          <p className={`mt-1 text-xs ${muted}`}>
                            {p.method === "qris" ? "QRIS" : "Tunai / COD"}
                            {p.verified_at &&
                              ` · ${new Date(p.verified_at).toLocaleString("id-ID")}`}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-medium">
                            {rupiah(p.amount)}
                          </p>
                          <p className="mt-1 text-xs text-[#65775b]">
                            Lunas / Terverifikasi
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
