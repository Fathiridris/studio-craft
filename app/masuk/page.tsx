
"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { loginAction } from "@/app/auth-actions";
import type { FormState } from "@/lib/types";

function MasukForm() {
  const searchParams = useSearchParams();
  const from = searchParams.get("from") || "/akun";
  const resetOk = searchParams.get("reset") === "1";
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    loginAction,
    null
  );

  const field =
    "w-full rounded-lg border border-[#dedbd3] bg-white px-4 py-3 text-sm text-[#302d28] outline-none transition focus:border-[#987653]";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f1eb] px-5 py-12 text-[#302d28]">
      <div className="w-full max-w-md">
        <header className="mb-8 text-center">
          <Link href="/" className="font-serif text-3xl">
            Studio Craft
          </Link>
          <p className="mt-2 text-xs uppercase tracking-[0.2em] text-[#987653]">
            Handmade accessories
          </p>
        </header>

        <section className="rounded-2xl border border-[#dedbd3] bg-[#fbfaf7] p-6 shadow-sm sm:p-9">
          <div className="mb-7">
            <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
              Welcome back
            </p>
            <h1 className="mt-2 font-serif text-3xl">
              Senang melihatmu lagi
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#716c63]">
              Masuk ke akunmu untuk melihat pesanan dan melanjutkan rangkaian
              yang sudah dibuat.
            </p>
          </div>

          {resetOk && (
            <p
              role="status"
              className="mb-5 rounded-lg border border-[#cbd8c5] bg-[#edf1e9] px-4 py-3 text-sm text-[#526b50]"
            >
              Password berhasil diganti. Silakan masuk dengan password baru.
            </p>
          )}

          <form action={formAction} className="space-y-5">
            <input type="hidden" name="redirectTo" value={from} />

            <label className="block space-y-2">
              <span className="text-sm font-medium">Email</span>
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="nama@email.com"
                className={field}
              />
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-medium">Password</span>
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="Masukkan password"
                className={field}
              />
            </label>

            {state?.error && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {state.error}
              </p>
            )}

            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-lg bg-[#302d28] px-5 py-3 text-sm font-medium text-[#fbfaf7] transition hover:bg-[#49443c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Memproses..." : "Masuk"}
            </button>
          </form>

          <div className="mt-5 text-right">
            <Link
              href="/lupa-password"
              className="text-sm text-[#716c63] underline underline-offset-4 transition hover:text-[#302d28]"
            >
              Lupa password?
            </Link>
          </div>

          <div className="mt-7 border-t border-[#dedbd3] pt-5 text-center">
            <p className="text-sm text-[#716c63]">
              Belum punya akun?{" "}
              <Link
                href="/daftar"
                className="font-medium text-[#987653] underline underline-offset-4 hover:text-[#302d28]"
              >
                Daftar sekarang
              </Link>
            </p>
          </div>
        </section>

        <p className="mt-6 text-center text-xs text-[#716c63]">
          Made with care, just for you.
        </p>
      </div>
    </main>
  );
}

export default function MasukPage() {
  return (
    <Suspense fallback={null}>
      <MasukForm />
    </Suspense>
  );
}
