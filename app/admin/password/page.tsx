import Link from "next/link";
import { redirect } from "next/navigation";
import { pool, requireAdmin, verifyPassword, hashPassword } from "../lib";

export default async function PasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; ok?: string }>;
}) {
  await requireAdmin();
  const { err, ok } = await searchParams;

  async function changePassword(formData: FormData) {
    "use server";

    const admin = await requireAdmin();
    const current = String(formData.get("current") ?? "");
    const next = String(formData.get("next") ?? "");
    const confirm = String(formData.get("confirm") ?? "");

    if (next.length < 8 || next.length > 100) {
      redirect("/admin/password?err=len");
    }

    if (next !== confirm) {
      redirect("/admin/password?err=match");
    }

    const r = await pool.query(
      "SELECT password_hash FROM admins WHERE id = $1 AND is_active = true",
      [admin.id]
    );

    const row = r.rows[0];

    if (!row || !verifyPassword(current, row.password_hash)) {
      redirect("/admin/password?err=current");
    }

    await pool.query("UPDATE admins SET password_hash = $1 WHERE id = $2", [
      hashPassword(next),
      admin.id,
    ]);

    redirect("/admin/password?ok=1");
  }

  const errText =
    err === "len"
      ? "Password baru harus 8-100 karakter."
      : err === "match"
        ? "Konfirmasi password tidak sama."
        : err === "current"
          ? "Password saat ini salah."
          : null;

  return (
    <main className="mx-auto max-w-xl space-y-6 p-5 md:p-8">
      <header className="space-y-3">
        <Link
          href="/admin"
          className="text-sm text-[#716c63] transition hover:text-[#302d28]"
        >
          ← Dashboard
        </Link>

        <div>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
            Account security
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#302d28]">
            Ganti password
          </h1>
          <p className="mt-1 text-sm text-[#716c63]">
            Perbarui password untuk menjaga keamanan akun admin.
          </p>
        </div>
      </header>

      {ok && (
        <p
          role="status"
          className="rounded-lg border border-[#cbd8c5] bg-[#edf2e9] p-3 text-sm text-[#526b50]"
        >
          Password berhasil diganti.
        </p>
      )}

      {errText && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {errText}
        </p>
      )}

      <form
        action={changePassword}
        className="space-y-5 rounded-xl border border-[#dedbd3] bg-[#fbfaf7] p-5 md:p-6"
      >
        <div className="space-y-2">
          <label
            htmlFor="current"
            className="block text-sm font-medium text-[#302d28]"
          >
            Password saat ini
          </label>
          <input
            id="current"
            name="current"
            type="password"
            placeholder="Masukkan password saat ini"
            required
            autoComplete="current-password"
            className="w-full rounded-lg border border-[#dedbd3] bg-white px-4 py-3 text-sm text-[#302d28] outline-none transition placeholder:text-[#a29c91] focus:border-[#987653]"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="next"
            className="block text-sm font-medium text-[#302d28]"
          >
            Password baru
          </label>
          <input
            id="next"
            name="next"
            type="password"
            placeholder="Minimal 8 karakter"
            required
            minLength={8}
            maxLength={100}
            autoComplete="new-password"
            className="w-full rounded-lg border border-[#dedbd3] bg-white px-4 py-3 text-sm text-[#302d28] outline-none transition placeholder:text-[#a29c91] focus:border-[#987653]"
          />
          <p className="text-xs text-[#716c63]">
            Gunakan password sepanjang 8-100 karakter.
          </p>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="confirm"
            className="block text-sm font-medium text-[#302d28]"
          >
            Konfirmasi password baru
          </label>
          <input
            id="confirm"
            name="confirm"
            type="password"
            placeholder="Ulangi password baru"
            required
            minLength={8}
            maxLength={100}
            autoComplete="new-password"
            className="w-full rounded-lg border border-[#dedbd3] bg-white px-4 py-3 text-sm text-[#302d28] outline-none transition placeholder:text-[#a29c91] focus:border-[#987653]"
          />
        </div>

        <button className="w-full rounded-lg bg-[#302d28] px-5 py-3 text-sm font-medium text-[#fbfaf7] transition hover:bg-[#49443c]">
          Simpan password
        </button>
      </form>

      <div className="rounded-lg border border-[#dedbd3] bg-[#f4f1eb] p-4">
        <p className="text-sm font-medium text-[#302d28]">
          Informasi sesi
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#716c63]">
          Setelah password diganti, sesi di perangkat lain tetap berlaku
          sampai kedaluwarsa (maksimal 12 jam). Keluar dan masuk kembali
          di perangkat ini setelah mengganti password.
        </p>
      </div>
    </main>
  );
}
