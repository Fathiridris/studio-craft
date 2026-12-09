import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { pool, requireAdmin } from "../lib";
import { createPasswordResetToken } from "@/lib/customer-auth";
import CopyLinkButton from "./CopyLinkButton";

async function buildOrigin() {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function PelangganPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; link?: string; email?: string }>;
}) {
  await requireAdmin();
  const { err, link, email } = await searchParams;
  const origin = await buildOrigin();

  const customers = (
    await pool.query(
      `SELECT c.id, c.email, c.full_name, c.phone, c.created_at,
              EXISTS (
                SELECT 1 FROM customer_password_resets r
                 WHERE r.customer_id = c.id
                   AND r.used_at IS NULL AND r.expires_at > now()
              ) AS has_pending_reset
         FROM customers c
        ORDER BY c.created_at DESC`
    )
  ).rows as {
    id: string;
    email: string;
    full_name: string;
    phone: string | null;
    created_at: string;
    has_pending_reset: boolean;
  }[];

  async function generateResetLink(formData: FormData) {
    "use server";
    await requireAdmin();
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    if (!email) redirect("/admin/pelanggan?err=email");
    const req = await createPasswordResetToken(email);
    if (!req.ok) {
      redirect(`/admin/pelanggan?err=${req.reason}&email=${encodeURIComponent(email)}`);
    }
    redirect(`/admin/pelanggan?link=${encodeURIComponent(`/reset-password?token=${req.token}`)}&email=${encodeURIComponent(email)}`);
  }

  const errText =
    err === "email"
      ? "Isi email customer terlebih dahulu."
      : err === "notfound" || err === "not_found"
        ? "Email customer tidak ditemukan."
        : err === "rate_limited"
          ? "Batas permintaan reset tercapai untuk email ini (maksimal 3 per jam). Coba lagi nanti."
          : null;

  const fullLink = link ? `${origin}${link}` : null;

  return (
    <main className="mx-auto max-w-4xl space-y-8 p-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Pelanggan</h1>
          <p className="text-sm text-gray-500">Daftar akun customer dan reset password</p>
        </div>
        <Link href="/admin" className="rounded border px-3 py-1 text-sm">
          Kembali
        </Link>
      </header>

      {errText && (
        <p className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-600">{errText}</p>
      )}

      <section>
        <h2 className="mb-2 text-lg font-semibold">Buat Tautan Reset Password</h2>
        <p className="mb-3 text-sm text-gray-500">
          Tautan berlaku 30 menit dan hanya bisa dipakai sekali. Kirim lewat
          Email Customer
        </p>
        <form action={generateResetLink} className="flex flex-wrap gap-2">
          <input
            name="email"
            type="email"
            required
            placeholder="email customer"
            defaultValue={email ?? ""}
            className="min-w-0 flex-1 rounded border p-2"
          />
          <button className="rounded bg-black p-2 text-white">Buat Tautan</button>
        </form>
        {fullLink && (
          <div className="mt-3 rounded border border-green-300 bg-green-50 p-3 text-sm">
            <p className="mb-1 font-medium text-green-700">
              Tautan untuk {email} (tampilkan sekali, jangan simpan):
            </p>
            <code className="block break-all rounded bg-white p-2 text-xs">{fullLink}</code>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <CopyLinkButton link={fullLink} />
              <a
                href={`mailto:${email}?subject=${encodeURIComponent("Reset Password Studio Craft")}&body=${encodeURIComponent(`Halo,\n\nBerikut tautan reset password akun Studio Craft Anda (berlaku 30 menit, sekali pakai):\n\n${fullLink}\n\nJika Anda tidak meminta reset ini, abaikan email ini — password Anda tidak berubah.`)}`}
                className="rounded border px-3 py-1 text-sm"
              >
                Buka Draft Email
              </a>
            </div>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Daftar Customer ({customers.length})</h2>
        {customers.length === 0 ? (
          <p className="text-gray-500">Belum ada customer terdaftar</p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {customers.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                <div>
                  <div className="font-medium">{c.full_name}</div>
                  <div className="text-sm text-gray-500">{c.email}</div>
                  {c.phone && <div className="text-xs text-gray-500">WA: {c.phone}</div>}
                </div>
                <div className="text-right text-xs">
                  {c.has_pending_reset && (
                    <span className="rounded-full bg-amber-100 px-2 py-1 text-amber-700">
                      Reset menunggu dipakai
                    </span>
                  )}
                  <div className="text-gray-500">
                    Daftar: {new Date(c.created_at).toLocaleDateString("id-ID")}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
