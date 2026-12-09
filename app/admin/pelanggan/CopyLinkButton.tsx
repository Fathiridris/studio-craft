"use client";

import { useState } from "react";

// Tombol salin link reset ke clipboard. Link tidak pernah dikirim ke
// mana pun dari sini — admin yang menyalin dan mengirim manual.
export default function CopyLinkButton({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="mt-2 rounded border px-3 py-1 text-sm"
    >
      {copied ? "Tersalin!" : "Salin Link"}
    </button>
  );
}
