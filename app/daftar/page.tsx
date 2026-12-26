
"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerAction } from "@/app/auth-actions";
import type { FormState } from "@/lib/types";

export default function DaftarPage() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(registerAction, null);

  const field =
    "w-full rounded-lg border border-[#dedbd3] bg-white px-4 py-3 text-sm text-[#302d28] outline-none transition focus:border-[#987653]";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f1eb] px-5 py-12 text-[#302d28]">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <p className="mb-3 text-sm font-medium tracking-[0.2em] text-[#987653]">
            STUDIO CRAFT
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Buat akun baru
          </h1>
          <p className="mt-2 text-sm text-[#716c63]">
            Mulai pesan kreasi handmade favoritmu
          </p>
        </div>

        <div className="rounded-2xl border border-[#dedbd3] bg-[#fbfaf7] p-6 shadow-sm sm:p-8">
          <form action={formAction} className="flex flex-col gap-5">
            <label className="flex flex-col gap-2 text-sm font-medium">
              Nama
              <input
                name="name"
                required
                minLength={2}
                maxLength={60}
                autoComplete="name"
                placeholder="Nama lengkap"
                className={field}
              />
            </label>

            <label className="flex flex-col gap-2 text-sm font-medium">
              Email
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="nama@email.com"
                className={field}
              />
            </label>

            <label className="flex flex-col gap-2 text-sm font-medium">
              Nomor WhatsApp
              <span className="font-normal text-[#716c63]">
                Opsional
              </span>
              <input
                name="phone"
                inputMode="tel"
                placeholder="081234567890"
                autoComplete="tel"
                className={field}
              />
            </label>

            <label className="flex flex-col gap-2 text-sm font-medium">
              Password
              <span className="font-normal text-[#716c63]">
                Minimal 8 karakter
              </span>
              <input
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Buat password"
                className={field}
              />
            </label>

            {state?.error && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                {state.error}
              </p>
            )}

            <button
              type="submit"
              disabled={pending}
              className="mt-1 rounded-lg bg-[#302d28] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#4a443c] disabled:opacity-40"
            >
              {pending ? "Memproses..." : "Daftar"}
            </button>
          </form>

          <div className="mt-6 border-t border-[#dedbd3] pt-5 text-center text-sm text-[#716c63]">
            Sudah punya akun?{" "}
            <Link
              href="/masuk"
              className="font-medium text-[#987653] underline underline-offset-4"
            >
              Masuk
            </Link>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-[#8b857b]">
          Made with care, just for you.
        </p>
      </div>
    </main>
  );
}
