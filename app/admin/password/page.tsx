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

    if (next.length < 8 || next.length > 100) redirect("/admin/password?err=len");
    if (next !== confirm) redirect("/admin/password?err=match");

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
    <main className="mx-auto max-w-md p-6">
      <h1 className="mb-4 text-xl font-semibold">Ganti Password Admin</h1>

      {ok && <p className="mb-4 rounded border border-green-300 bg-green-50 p-3 text-sm text-green-700">Password berhasil diganti.</p>}
      {errText && <p className="mb-4 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-600">{errText}</p>}

      <form action={changePassword} className="space-y-4 rounded-xl border p-6">
        <input
          name="current"
          type="password"
          placeholder="Password saat ini"
          required
          autoComplete="current-password"
          className="w-full rounded border p-2"
        />
        <input
          name="next"
          type="password"
          placeholder="Password baru (minimal 8 karakter)"
          required
          minLength={8}
          maxLength={100}
          autoComplete="new-password"
          className="w-full rounded border p-2"
        />
        <input
          name="confirm"
          type="password"
          placeholder="Ulangi password baru"
          required
          minLength={8}
          maxLength={100}
          autoComplete="new-password"
          className="w-full rounded border p-2"
        />
        <button className="w-full rounded bg-black p-2 text-white">Simpan Password</button>
      </form>

      <p className="mt-4 text-sm text-gray-500">
        Setelah password diganti, sesi di perangkat lain tetap berlaku sampai
        kedaluwarsa (maksimal 12 jam). Keluar dan masuk kembali di perangkat ini
        setelah mengganti password.
      </p>
    </main>
  );
}
