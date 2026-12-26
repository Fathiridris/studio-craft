import Link from "next/link";
import { redirect } from "next/navigation";
import { pool, requireAdmin } from "../lib";
import { createPasswordResetToken } from "@/lib/customer-auth";
import { appBaseUrlErrorText, resolveAppBaseUrl } from "@/lib/app-url";
import CopyLinkButton from "./CopyLinkButton";

export default async function PelangganPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; link?: string; email?: string }>;
}) {
  await requireAdmin();

  const { err, link, email } = await searchParams;
  const appUrl = resolveAppBaseUrl(process.env.APP_URL, process.env.NODE_ENV);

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
      redirect(
        `/admin/pelanggan?err=${req.reason}&email=${encodeURIComponent(email)}`
      );
    }

    redirect(
      `/admin/pelanggan?link=${encodeURIComponent(`/reset-password?token=${req.token}`)}&email=${encodeURIComponent(email)}`
    );
  }

  const errText =
    err === "email"
      ? "Isi email customer terlebih dahulu."
      : err === "notfound" || err === "not_found"
        ? "Email customer tidak ditemukan."
        : err === "rate_limited"
          ? "Batas permintaan reset tercapai untuk email ini (maksimal 3 per jam). Coba lagi nanti."
          : null;

  const fullLink = appUrl.ok && link ? `${appUrl.baseUrl}${link}` : null;
  const appUrlErrorText = !appUrl.ok
    ? appBaseUrlErrorText(appUrl.reason)
    : null;

  return (
    <main className="mx-auto max-w-5xl space-y-8 p-5 md:p-8">
      <header className="space-y-3">
        <Link
          href="/admin"
          className="text-sm text-[#716c63] transition hover:text-[#302d28]"
        >
          ← Dashboard
        </Link>

        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#302d28]">
            Pelanggan
          </h1>
          <p className="mt-1 text-sm text-[#716c63]">
            Kelola akun customer dan bantuan reset password.
          </p>
        </div>
      </header>

      {errText && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {errText}
        </p>
      )}

      <section className="rounded-xl border border-[#dedbd3] bg-[#fbfaf7] p-5 md:p-6">
        <div className="mb-5">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
            Account support
          </p>
          <h2 className="mt-2 text-lg font-semibold text-[#302d28]">
            Buat tautan reset password
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[#716c63]">
            Tautan berlaku 30 menit dan hanya bisa digunakan sekali. Kirim
            tautan tersebut kepada customer melalui email.
          </p>
        </div>

        <form action={generateResetLink} className="flex flex-col gap-3 sm:flex-row">
          <input
            name="email"
            type="email"
            required
            placeholder="Email customer"
            defaultValue={email ?? ""}
            className="min-w-0 flex-1 rounded-lg border border-[#dedbd3] bg-white px-4 py-3 text-sm text-[#302d28] outline-none transition placeholder:text-[#a29c91] focus:border-[#987653]"
          />

          <button className="rounded-lg bg-[#302d28] px-5 py-3 text-sm font-medium text-[#fbfaf7] transition hover:bg-[#49443c]">
            Buat tautan
          </button>
        </form>

        {appUrlErrorText && (
          <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {appUrlErrorText}
          </p>
        )}

        {fullLink && (
          <div className="mt-5 rounded-lg border border-[#dedbd3] bg-[#f4f1eb] p-4">
            <p className="mb-3 text-sm font-medium text-[#302d28]">
              Tautan untuk {email}
            </p>

            <code className="block break-all rounded-lg border border-[#dedbd3] bg-white p-3 text-xs leading-relaxed text-[#716c63]">
              {fullLink}
            </code>

            <div className="mt-3">
              <CopyLinkButton link={fullLink} />
            </div>

            <p className="mt-3 text-xs text-[#716c63]">
              Tautan hanya ditampilkan sekali. Jangan simpan atau bagikan
              kepada orang lain.
            </p>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
              Customer database
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#302d28]">
              Daftar customer
            </h2>
          </div>

          <span className="rounded-full border border-[#dedbd3] bg-[#fbfaf7] px-3 py-1 text-sm text-[#716c63]">
            {customers.length} akun
          </span>
        </div>

        {customers.length === 0 ? (
          <div className="rounded-xl border border-[#dedbd3] bg-[#fbfaf7] px-5 py-10 text-center">
            <p className="text-sm text-[#716c63]">
              Belum ada customer terdaftar.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#dedbd3] overflow-hidden rounded-xl border border-[#dedbd3] bg-[#fbfaf7]">
            {customers.map((c) => (
              <li
                key={c.id}
                className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between md:p-5"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#302d28]">{c.full_name}</p>
                  <p className="mt-1 break-all text-sm text-[#716c63]">
                    {c.email}
                  </p>

                  {c.phone && (
                    <p className="mt-1 text-xs text-[#716c63]">
                      WhatsApp: {c.phone}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 sm:flex-col sm:items-end sm:gap-2">
                  {c.has_pending_reset && (
                    <span className="rounded-full bg-[#f1e8d9] px-3 py-1 text-xs font-medium text-[#80633f]">
                      Reset menunggu
                    </span>
                  )}

                  <p className="text-xs text-[#716c63]">
                    Terdaftar{" "}
                    {new Date(c.created_at).toLocaleDateString("id-ID")}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
