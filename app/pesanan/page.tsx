"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";

export default function CekPesananPage() {
  const router = useRouter();
  const [code, setCode] = useState("");

 return (
  <main className="mx-auto max-w-md p-8">
    <div className="mb-6">
      <Link
        href="/"
        className="inline-block border border-foreground px-4 py-2 text-sm hover:bg-foreground hover:text-background"
      >
        ← Dashboard Utama
      </Link>
    </div>

    <h1 className="mb-4 text-3xl font-bold">Cek Pesanan</h1>

    <form
      onSubmit={(e) => {
        e.preventDefault();
        const c = code.trim().toUpperCase();
        if (c) router.push(`/pesanan/${encodeURIComponent(c)}`);
      }}
      className="flex gap-2"
    >
      <input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Contoh: SC-7K3Q9X"
        className="min-w-0 flex-1 border border-foreground px-3 py-2"
      />

      <button
        type="submit"
        className="bg-foreground px-4 py-2 text-background"
      >
        Cari
      </button>
    </form>
  </main>
);
}