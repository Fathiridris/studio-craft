"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ProofForm({ code }: { code: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(`/pesanan/${code}/bukti`, { method: "POST", body: formData });
      const json = await res.json();
      if (!res.ok) setMessage(json.message ?? "Gagal mengupload bukti bayar.");
      else router.refresh();
    } catch {
      setMessage("Koneksi bermasalah. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <label className="flex flex-col gap-1">
        Upload bukti bayar (JPG/PNG/WEBP, maks. 3 MB)
        <input type="file" name="proof" accept="image/jpeg,image/png,image/webp" required className="border border-[#dedbd3] bg-white p-2" />
      </label>
      {message && (
        <p role="alert" className="border border-[#dedbd3] bg-[#f4f1eb] p-3 text-sm">
          {message}
        </p>
      )}
      <button type="submit" disabled={busy} className="bg-[#302d28] px-4 py-2 text-[#f7f5f0] transition-colors hover:bg-[#49443c] disabled:opacity-40">
        {busy ? "Mengupload..." : "Kirim Bukti Bayar"}
      </button>
    </form>
  );
}