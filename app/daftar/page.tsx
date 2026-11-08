"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerAction } from "@/app/auth-actions";
import type { FormState } from "@/lib/types";

export default function DaftarPage() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(registerAction, null);
  const field = "border border-foreground px-3 py-2";

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="mb-4 text-3xl font-bold">Daftar</h1>
      <form action={formAction} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          Nama
          <input name="name" required minLength={2} maxLength={60} autoComplete="name" className={field} />
        </label>
        <label className="flex flex-col gap-1">
          Email
          <input name="email" type="email" required autoComplete="email" className={field} />
        </label>
        <label className="flex flex-col gap-1">
          Nomor WhatsApp (opsional)
          <input name="phone" inputMode="tel" placeholder="081234567890" autoComplete="tel" className={field} />
        </label>
        <label className="flex flex-col gap-1">
          Password (minimal 8 karakter)
          <input name="password" type="password" required minLength={8} autoComplete="new-password" className={field} />
        </label>
        {state?.error && (
          <p role="alert" className="border border-foreground p-2 text-sm">
            {state.error}
          </p>
        )}
        <button type="submit" disabled={pending} className="bg-foreground px-6 py-3 text-background disabled:opacity-40">
          {pending ? "Memproses..." : "Daftar"}
        </button>
      </form>
      <p className="mt-4 text-sm">
        Sudah punya akun?{" "}
        <Link href="/masuk" className="underline">
          Masuk
        </Link>
      </p>
    </main>
  );
}
