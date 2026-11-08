"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/app/auth-actions";
import type { FormState } from "@/lib/types";

export default function MasukPage() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(loginAction, null);
  const field = "border border-foreground px-3 py-2";

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="mb-4 text-3xl font-bold">Masuk</h1>
      <form action={formAction} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          Email
          <input name="email" type="email" required autoComplete="email" className={field} />
        </label>
        <label className="flex flex-col gap-1">
          Password
          <input name="password" type="password" required autoComplete="current-password" className={field} />
        </label>
        {state?.error && (
          <p role="alert" className="border border-foreground p-2 text-sm">
            {state.error}
          </p>
        )}
        <button type="submit" disabled={pending} className="bg-foreground px-6 py-3 text-background disabled:opacity-40">
          {pending ? "Memproses..." : "Masuk"}
        </button>
      </form>
      <p className="mt-4 text-sm">
        Belum punya akun?{" "}
        <Link href="/daftar" className="underline">
          Daftar
        </Link>
      </p>
    </main>
  );
}
