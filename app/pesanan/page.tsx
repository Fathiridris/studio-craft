"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";

export default function CekPesananPage() {
  const router = useRouter();
  const [code, setCode] = useState("");

 return (
  <main className="min-h-screen bg-[#f7f5f0] text-[#302d28]">
    <div className="mx-auto max-w-md p-5 md:p-10">
    <div className="mb-6">
      <Link
        href="/"
        className="inline-block border border-[#302d28] px-4 py-2 text-sm transition-colors hover:bg-[#302d28] hover:text-[#f7f5f0]"
      >
        ← Dashboard Utama
      </Link>
    </div>

    <p className="mb-2 text-xs font-medium uppercase tracking-[0.2em] text-[#987653]">Studio Craft</p>
    <h1 className="mb-6 font-serif text-4xl tracking-tight">Cek Pesanan</h1>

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
        className="min-w-0 flex-1 border border-[#dedbd3] bg-white px-3 py-3 outline-none focus:border-[#987653]"
      />

      <button
        type="submit"
        className="bg-[#302d28] px-4 py-2 text-[#f7f5f0] transition-colors hover:bg-[#49443c] px-6"
      >
        Cari
      </button>
    </form>
    </div>
  </main>
);
}