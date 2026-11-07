import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-5xl font-bold tracking-tight">Studio Craft</h1>
      <p className="text-lg text-muted">
        Rangkai gelang, strap phone, dan keychain-mu sendiri. Pre-order dibuka per batch.
      </p>
      <Link
        href="/builder"
        className="border border-foreground bg-foreground px-8 py-3 text-background transition hover:bg-background hover:text-foreground"
      >
        Mulai Merangkai
      </Link>
    </main>
  );
}