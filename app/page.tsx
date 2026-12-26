
import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#f7f5f0] px-6 text-[#302d28]">
      <header className="mx-auto flex max-w-6xl items-center justify-between border-b border-[#dedbd3] py-6">
        <Link href="/" className="text-xl font-semibold tracking-tight">
          studio craft<span className="text-[#a47755]"></span>
        </Link>

        <nav className="flex items-center gap-5 text-sm">
          <Link href="/masuk" className="hover:text-[#a47755]">
            Masuk
          </Link>
          <Link href="/daftar" className="hover:text-[#a47755]">
            Daftar
          </Link>
        </nav>
      </header>

      <section className="mx-auto flex min-h-[75vh] max-w-6xl flex-col justify-center py-20">
        <p className="mb-6 text-xs font-medium uppercase tracking-[0.25em] text-[#987653]">
          handmade accessories · pre-order
        </p>

        <h1 className="max-w-3xl font-serif text-6xl leading-[1.08] tracking-tight sm:text-7xl md:text-8xl">
          Made by hand,
          <br />
          <span className="text-[#a47755]">made for you</span>
        </h1>

        <div className="mt-10 flex flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
          <p className="max-w-md text-base leading-7 text-[#716c63]">
            Rangkai gelang, strap phone, dan keychain sesuai pilihanmu.
            Setiap detail dimulai dari pilihanmu sendiri
          </p>

          <Link
            href="/builder"
            className="inline-flex w-fit items-center gap-8 border border-[#302d28] px-6 py-4 text-sm transition-colors hover:bg-[#302d28] hover:text-[#f7f5f0]"
          >
            Mulai Merangkai
            <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col gap-4 border-t border-[#dedbd3] py-6 text-sm text-[#716c63] sm:flex-row sm:items-center sm:justify-between">
        <p>Studio Craft - made with care</p>

        <nav className="flex flex-wrap gap-3">
          <Link
            href="/akun"
            className="border border-[#302d28] px-4 py-3 transition-colors hover:bg-[#302d28] hover:text-[#f7f5f0]"
          >
            Pesanan Saya
          </Link>

          <Link
            href="/pesanan"
            className="border border-[#302d28] px-4 py-3 transition-colors hover:bg-[#302d28] hover:text-[#f7f5f0]"
          >
            Cek Pesanan
          </Link>
        </nav>
      </footer>
    </main>
  );
}
