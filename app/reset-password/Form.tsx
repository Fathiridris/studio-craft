"use client";

import { use, useActionState } from "react";
import { resetPasswordAction } from "@/app/auth-actions";
import type { FormState } from "@/lib/types";

export default function ResetPasswordForm({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token: rawToken } = use(searchParams);
  const token = rawToken ?? "";
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    resetPasswordAction,
    null
  );
  const field = "border border-foreground px-3 py-2";

  if (!token) {
    return (
      <p role="alert" className="border border-foreground p-4 text-sm">
        Tautan reset tidak lengkap. Minta tautan baru ke penjual melalui
        WhatsApp.
      </p>
    );
  }

  return (
    <>
      <h1 className="mb-4 text-3xl font-bold">Password Baru</h1>
      <form action={formAction} className="flex flex-col gap-3">
        <input type="hidden" name="token" value={token} />
        <label className="flex flex-col gap-1">
          Password baru (minimal 8 karakter)
          <input name="password" type="password" required minLength={8} maxLength={100} autoComplete="new-password" className={field} />
        </label>
        <label className="flex flex-col gap-1">
          Ulangi password baru
          <input name="confirm" type="password" required minLength={8} maxLength={100} autoComplete="new-password" className={field} />
        </label>
        {state?.error && (
          <p role="alert" className="border border-foreground p-2 text-sm">
            {state.error}
          </p>
        )}
        <button type="submit" disabled={pending} className="bg-foreground px-6 py-3 text-background disabled:opacity-40">
          {pending ? "Memproses..." : "Simpan Password"}
        </button>
      </form>
    </>
  );
}
