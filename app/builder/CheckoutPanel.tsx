"use client";

import { useState, useTransition } from "react";
import { createOrderAction } from "@/app/actions";
import { formatDate, formatDateTime, rupiah } from "@/lib/format";
import type { Batch } from "@/lib/types";

type Props = {
  batch: Batch | null;
  productId: string;
  sizeId: string;
  beadIds: string[];
  totalPrice: number;
};

export default function CheckoutPanel({ batch, productId, sizeId, beadIds, totalPrice }: Props) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [method, setMethod] = useState<"cash" | "qris">("qris");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    startTransition(async () => {
      const res = await createOrderAction({
        productId,
        sizeId,
        beadIds,
        customerName: name,
        customerPhone: phone,
        customerNote: note,
        paymentMethod: method,
      });
      if (res) setError(res.message);
    });
  }

  const field = "w-full border border-foreground px-3 py-2";

  return (
    <div className="flex flex-col gap-3">
      <p className="border border-foreground/40 p-3 text-sm">
        {batch ? (
          <>
            Batch pre-order: <strong>{batch.name}</strong>. Ditutup {formatDateTime(batch.closeAt)}.
            {batch.estimatedReadyAt && <> Estimasi selesai {formatDate(batch.estimatedReadyAt)}.</>}
          </>
        ) : (
          "Pre-order belum dibuka. Kamu tetap bisa mencoba merangkai."
        )}
      </p>

      {!open ? (
        <button
          type="button"
          disabled={!batch || beadIds.length === 0}
          onClick={() => setOpen(true)}
          className="bg-foreground px-6 py-3 text-background disabled:opacity-40"
        >
          Lanjut Pesan
        </button>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3 border border-foreground p-4">
          <h2 className="text-xl font-bold">Data Pemesan</h2>

          <label className="flex flex-col gap-1">
            Nama
            <input className={field} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={60} />
          </label>

          <label className="flex flex-col gap-1">
            Nomor WhatsApp
            <input className={field} value={phone} onChange={(e) => setPhone(e.target.value)} required inputMode="tel" placeholder="081234567890" />
          </label>

          <label className="flex flex-col gap-1">
            Catatan (opsional)
            <textarea className={field} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} />
          </label>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1">Cara bayar</legend>
            <label className="flex items-center gap-2">
              <input type="radio" name="method" checked={method === "qris"} onChange={() => setMethod("qris")} />
              QRIS (scan QR di halaman berikutnya)
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="method" checked={method === "cash"} onChange={() => setMethod("cash")} />
              Tunai (bayar langsung ke penjual)
            </label>
          </fieldset>

          {error && (
            <p role="alert" className="border border-foreground p-2 text-sm">
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="flex-1 bg-foreground px-6 py-3 text-background disabled:opacity-40">
              {pending ? "Memproses..." : `Buat Pesanan (${rupiah(totalPrice)})`}
            </button>
            <button type="button" onClick={() => setOpen(false)} disabled={pending} className="border border-foreground px-4 py-3">
              Batal
            </button>
          </div>
        </form>
      )}
    </div>
  );
}