"use client";

import Link from "next/link";
import { use, useActionState } from "react";
import { requestPasswordResetAction } from "@/app/auth-actions";
import type { FormState } from "@/lib/types";

export default function LupaPasswordForm({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  const { ok } = use(searchParams);
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    requestPasswordResetAction,
    null
  );
  const field = "border border-foreground px-3 py-2";

  return (
    <>
      <h1 className="mb-4 text-3xl font-bold">Lupa Password</h1>

      {ok ? (
        <>
          <p role="status" className="border border-foreground p-4 text-sm">
            Jika email kamu terdaftar, tautan penggantian password sudah kami
            kirim ke email tersebut. Tautan berlaku 30 menit dan hanya bisa
            dipakai sekali. Cek folder spam jika tidak ditemukan.
          </p>
          <p className="mt-4 text-sm">
            <Link href="/masuk" className="underline">
              Kembali ke halaman masuk
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="mb-4 text-sm">
            Masukkan email kamu. Tautan penggantian password akan dikirim ke
            email tersebut.
          </p>
          <form action={formAction} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              Email
              <input name="email" type="email" required autoComplete="email" className={field} />
            </label>
            {state?.error && (
              <p role="alert" className="border border-foreground p-2 text-sm">
                {state.error}
              </p>
            )}
            <button type="submit" disabled={pending} className="bg-foreground px-6 py-3 text-background disabled:opacity-40">
              {pending ? "Memproses..." : "Kirim Permintaan"}
            </button>
          </form>
          <p className="mt-4 text-sm">
            Sudah teringat passwordnya?{" "}
            <Link href="/masuk" className="underline">
              Masuk
            </Link>
          </p>
        </>
      )}
    </>
  );
}
