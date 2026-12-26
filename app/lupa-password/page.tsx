
import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requestPasswordResetAction } from "@/app/auth-actions";

const WA_URL =
  "https://wa.me/6287725863403?text=" +
  encodeURIComponent("Halo admin, saya ingin meminta link reset password akun Studio Craft.");

async function LupaPasswordView({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  await connection();
  const { sent } = await searchParams;

  const field =
    "w-full rounded-lg border border-[#dedbd3] bg-white px-4 py-3 text-sm text-[#302d28] outline-none transition focus:border-[#987653]";

  return (
    <div className="w-full max-w-md">
      <div className="mb-8 text-center">
        <p className="mb-3 text-sm font-medium tracking-[0.2em] text-[#987653]">
          STUDIO CRAFT
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">
          Lupa password?
        </h1>
        <p className="mt-2 text-sm text-[#716c63]">
          Kami bantu kamu mendapatkan akses akun kembali
        </p>
      </div>

      <div className="rounded-2xl border border-[#dedbd3] bg-[#fbfaf7] p-6 shadow-sm sm:p-8">
        {sent ? (
          <>
            <div
              role="status"
              className="rounded-lg border border-[#dedbd3] bg-white p-4 text-sm leading-relaxed text-[#526b50]"
            >
              Permintaan reset password telah diterima. Jika email kamu
              terdaftar, admin akan mengirimkan link reset ke email tersebut.
              Link berlaku 30 menit dan hanya bisa dipakai sekali.
            </div>

            <p className="mt-5 text-sm text-[#716c63]">
              Butuh bantuan lebih cepat?
            </p>
            <a
              href={WA_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 block rounded-lg border border-[#dedbd3] px-4 py-3 text-center text-sm font-medium transition hover:bg-white"
            >
              Hubungi Admin via WhatsApp
            </a>
          </>
        ) : (
          <>
            <p className="mb-6 text-sm leading-relaxed text-[#716c63]">
              Masukkan email akun kamu. Admin akan memproses permintaan dan
              mengirimkan link penggantian password ke email yang terdaftar.
            </p>

            <form
              action={requestPasswordResetAction}
              className="flex flex-col gap-5"
            >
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

              <button
                type="submit"
                className="rounded-lg bg-[#302d28] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#4a443c]"
              >
                Kirim Permintaan
              </button>
            </form>

            <p className="mt-6 text-sm text-[#716c63]">
              Butuh bantuan lebih cepat?{" "}
              <a
                href={WA_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#987653] underline underline-offset-4"
              >
                Hubungi Admin
              </a>
            </p>
          </>
        )}

        <div className="mt-6 border-t border-[#dedbd3] pt-5 text-center text-sm text-[#716c63]">
          <Link
            href="/masuk"
            className="font-medium text-[#987653] underline underline-offset-4"
          >
            Kembali ke halaman masuk
          </Link>
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-[#8b857b]">
        Made with care, just for you.
      </p>
    </div>
  );
}

export default function LupaPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f1eb] px-5 py-12 text-[#302d28]">
      <Suspense fallback={<p className="text-sm text-[#716c63]">Memuat...</p>}>
        <LupaPasswordView searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
