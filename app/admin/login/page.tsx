import { redirect } from "next/navigation";
import { pool, verifyPassword, createSession, loginAllowed, recordLoginFailure, clearLoginFailures, DUMMY_HASH } from "../lib";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;

  async function login(formData: FormData) {
    "use server";
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const password = String(formData.get("password") ?? "");
    if (!(await loginAllowed(email))) redirect("/admin/login?error=rate");

    let row: { id: string; password_hash: string } | undefined;
    try {
      const r = await pool.query("SELECT id, password_hash FROM admins WHERE lower(email)=$1 AND is_active=true", [email]);
      row = r.rows[0];
    } catch {
      // Kegagalan database tidak membocorkan detail; pesan sama dengan
      // kredensial salah agar percobaan tidak bisa dibedakan.
      redirect("/admin/login?error=1");
    }

    // Verifikasi selalu dijalankan (hash dummy saat email tidak ditemukan)
    // supaya waktu respons seragam dan keberadaan email tidak bisa
    // ditebak dari timing.
    const ok = verifyPassword(password, row ? row.password_hash : DUMMY_HASH);
    if (!row || !ok) {
      await recordLoginFailure(email);
      redirect("/admin/login?error=1");
    }
    await clearLoginFailures(email);
    await createSession(row.id);
    redirect("/admin");
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <form action={login} className="w-full max-w-sm space-y-4 rounded-xl border p-6">
        <h1 className="text-xl font-semibold">Login Admin</h1>
        {error && (
          <p className="text-sm text-red-600">
            {error === "rate"
              ? "Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit."
              : "Email atau password salah."}
          </p>
        )}
        <input name="email" type="email" placeholder="Email" required className="w-full rounded border p-2" />
        <input name="password" type="password" placeholder="Password" required className="w-full rounded border p-2" />
        <button className="w-full rounded bg-black p-2 text-white">Masuk</button>
      </form>
    </main>
  );
}