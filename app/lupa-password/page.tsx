import { Suspense } from "react";
import { connection } from "next/server";
import { requestPasswordResetAction } from "@/app/auth-actions";

// Halaman bantuan reset password: customer mengajukan permintaan,
// admin memprosesnya lewat dashboard (/admin/pelanggan) dan mengirim
// link reset manual ke email customer. Tidak ada self-service reset.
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

  return (
    <>
      <h1 className="mb-4 text-3xl font-bold">Lupa Password</h1>

      {sent ? (
        <>
          <p role="status" className="border border-foreground p-4 text-sm">
            Permintaan reset password telah diterima. Jika email kamu
            terdaftar, admin akan mengirimkan link reset ke email tersebut.
            Link berlaku 30 menit dan hanya bisa dipakai sekali.
          </p>
          <p className="mt-4 text-sm">
            Butuh bantuan cepat?{" "}
            <a
              href={WA_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              Hubungi Admin via WhatsApp
            </a>
          </p>
        </>
      ) : (
        <>
          <p className="mb-4 text-sm">
            Masukkan email kamu untuk mengajukan reset password. Admin akan
            mengirimkan link penggantian password ke email yang terdaftar.
          </p>
          <form action={requestPasswordResetAction} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              Email
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                className="border border-foreground px-3 py-2"
              />
            </label>
            <button
              type="submit"
              className="bg-foreground px-6 py-3 text-background disabled:opacity-40"
            >
              Kirim Permintaan
            </button>
          </form>
          <p className="mt-4 text-sm">
            Butuh bantuan cepat?{" "}
            <a
              href={WA_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              Hubungi Admin via WhatsApp
            </a>
          </p>
          <p className="mt-4 text-sm">
            Sudah teringat passwordnya?{" "}
            <a href="/masuk" className="underline">
              Masuk
            </a>
          </p>
        </>
      )}
    </>
  );
}

export default function LupaPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  return (
    <main className="mx-auto max-w-md p-8">
      <Suspense fallback={<p>Memuat...</p>}>
        <LupaPasswordView searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
