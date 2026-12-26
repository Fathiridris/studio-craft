
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  pool,
  verifyPassword,
  createSession,
  loginAllowed,
  recordLoginFailure,
  clearLoginFailures,
  DUMMY_HASH,
} from "../lib";

const fieldClass =
  "w-full rounded-lg border border-[#dedbd3] bg-white px-4 py-3 text-sm text-[#302d28] outline-none transition focus:border-[#987653]";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  async function login(formData: FormData) {
    "use server";

    const email = String(formData.get("email") ?? "")
      .trim()
      .toLowerCase();
    const password = String(formData.get("password") ?? "");

    if (!(await loginAllowed(email))) {
      redirect("/admin/login?error=rate");
    }

    let row: { id: string; password_hash: string } | undefined;

    try {
      const r = await pool.query(
        "SELECT id, password_hash FROM admins WHERE lower(email)=$1 AND is_active=true",
        [email]
      );
      row = r.rows[0];
    } catch {
      redirect("/admin/login?error=1");
    }

    const ok = verifyPassword(
      password,
      row ? row.password_hash : DUMMY_HASH
    );

    if (!row || !ok) {
      await recordLoginFailure(email);
      redirect("/admin/login?error=1");
    }

    await clearLoginFailures(email);
    await createSession(row.id);
    redirect("/admin");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f1eb] px-5 py-12 text-[#302d28]">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link href="/" className="font-serif text-3xl">
            Studio Craft
          </Link>
          <p className="mt-2 text-xs uppercase tracking-[0.2em] text-[#987653]">
            Admin workspace
          </p>
        </div>

        <section className="rounded-2xl border border-[#dedbd3] bg-[#fbfaf7] p-6 shadow-sm sm:p-9">
          <div className="mb-7">
            <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
              Welcome back
            </p>
            <h1 className="mt-2 font-serif text-3xl">
              Login Admin
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#716c63]">
              Masuk untuk mengelola pesanan, material, dan katalog Studio Craft.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error === "rate"
                ? "Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit."
                : "Email atau password salah."}
            </div>
          )}

          <form action={login} className="space-y-5">
            <label className="block space-y-2">
              <span className="text-sm font-medium">Email</span>
              <input
                name="email"
                type="email"
                placeholder="admin@example.com"
                autoComplete="username"
                required
                className={fieldClass}
              />
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-medium">Password</span>
              <input
                name="password"
                type="password"
                placeholder="Masukkan password"
                autoComplete="current-password"
                required
                className={fieldClass}
              />
            </label>

            <button className="w-full rounded-lg bg-[#302d28] px-5 py-3 text-sm font-medium text-[#fbfaf7] transition hover:bg-[#49443c]">
              Masuk ke Dashboard
            </button>
          </form>
        </section>

        <p className="mt-6 text-center text-xs text-[#716c63]">
          Studio Craft · Admin access
        </p>
      </div>
    </main>
  );
}