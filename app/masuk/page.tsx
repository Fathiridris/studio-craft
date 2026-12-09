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
  const [state, formAction, pending] = useActionState<FormState, FormData>(loginAction, null);
  const field = "border border-foreground px-3 py-2";

  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="mb-4 text-3xl font-bold">Masuk</h1>
      {resetOk && (
        <p role="status" className="mb-4 border border-foreground p-2 text-sm">
          Password berhasil diganti. Silakan masuk dengan password baru.
        </p>
      )}
      <form action={formAction} className="flex flex-col gap-3">
        <input type="hidden" name="redirectTo" value={from} />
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
        <Link href="/lupa-password" className="underline">
          Lupa password?
        </Link>
      </p>
      <p className="mt-4 text-sm">
        Belum punya akun?{" "}
        <Link href="/daftar" className="underline">
          Daftar
        </Link>
      </p>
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
