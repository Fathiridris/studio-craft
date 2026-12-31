"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createMaterialOrderAction } from "@/app/actions";
import { rupiah } from "@/lib/format";
import { saveBuilderDraft } from "@/lib/builder-draft";
import type { Batch, ProductComponent } from "@/lib/types";

type SelectedItem = {
  componentId: string;
  variantId: string;
  lengthCm?: number | null;
};

type Props = {
  batch: Batch | null;
  productId: string;
  productName: string;
  sizeId: string;
  items: SelectedItem[];
  components: ProductComponent[];
  basePrice: number;
  sizeAdjustment: number;
  extraCount: number;
  totalPrice: number;
  isLoggedIn: boolean;
  incomplete: boolean;
};

export default function CheckoutPanel({
  batch,
  productId,
  productName,
  sizeId,
  items,
  components,
  basePrice,
  sizeAdjustment,
  extraCount,
  totalPrice,
  isLoggedIn,
  incomplete,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [showLoginWarning, setShowLoginWarning] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [method, setMethod] = useState<"cash" | "qris">("qris");
  const [error, setError] = useState("");
  const [draftSaved, setDraftSaved] = useState(false);
  const [prevItems, setPrevItems] = useState(JSON.stringify(items));
  const [pending, startTransition] = useTransition();

  const currentItems = JSON.stringify(items);

  if (prevItems !== currentItems) {
    setPrevItems(currentItems);
    setDraftSaved(false);
  }

  function saveDraft() {
    saveBuilderDraft({ productId, sizeId, items });
    setDraftSaved(true);
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const automaticItems = components
      .filter((component) => component.selection_mode === "automatic_fixed")
      .map((component) => {
        const rule = component.sizeRules.find(
          (item) => item.size_option_id === sizeId
        );

        const quantity =
          rule?.default_quantity ?? component.default_quantity;

        if (quantity <= 0) return null;

        const defaultOption = component.requires_stock
          ? component.options.find((option) => option.is_default)
          : null;

        if (component.requires_stock && !defaultOption) return null;

        return {
          componentId: component.id,
          variantId: defaultOption?.variant_id ?? null,
          quantity,
          lengthCm: null,
          isAutomatic: true,
        };
      });

    if (automaticItems.some((item) => item === null)) {
      setError("Komposisi otomatis belum dikonfigurasi dengan benar.");
      return;
    }

    const selectedItems = items.map((item) => {
      const component = components.find(
        (entry) => entry.id === item.componentId
      );

      return {
        ...item,
        quantity: 1,
        isAutomatic: component?.selection_mode !== "customer_choice",
      };
    });

    startTransition(async () => {
      const res = await createMaterialOrderAction({
        productId,
        sizeId,
        items: [
          ...selectedItems,
          ...automaticItems.filter((item) => item !== null),
        ],
        customerName: name,
        customerPhone: phone,
        customerNote: note,
        paymentMethod: method,
      });

      if (res) setError(res.message);
    });
  }

  function handleContinue() {
    if (!isLoggedIn) {
      setShowLoginWarning(true);
      return;
    }

    setOpen(true);
  }

  function handleLoginNow() {
    saveDraft();
    setShowLoginWarning(false);
    router.push("/masuk?from=/builder");
  }

  const field = "w-full border border-foreground px-3 py-2";

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {showLoginWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md border border-foreground bg-background p-6 text-center">
            <h2 className="mb-4 text-xl font-bold">
              Kamu harus login terlebih dahulu untuk melanjutkan pemesanan
            </h2>

            <div className="flex justify-center gap-4">
              <button
                type="button"
                onClick={() => setShowLoginWarning(false)}
                className="border border-foreground px-6 py-2"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={handleLoginNow}
                className="bg-foreground px-6 py-2 text-background"
              >
                Login Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {!open ? (
        <>
          <div className="border border-[#dedbd3] bg-[#fbfaf7] p-5 sm:p-6">
            <h2 className="font-serif text-xl">Rincian harga</h2>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-[#716c63]">
                  Harga dasar {productName}
                </span>
                <span className="shrink-0">{rupiah(basePrice)}</span>
              </div>

              {sizeAdjustment !== 0 && (
                <div className="flex justify-between gap-3">
                  <span className="text-[#716c63]">
                    Penyesuaian ukuran
                  </span>
                  <span className="shrink-0">
                    {rupiah(sizeAdjustment)}
                  </span>
                </div>
              )}

              <div className="flex justify-between gap-3">
                <span className="text-[#716c63]">
                  Item tambahan ({extraCount} × Rp700)
                </span>
                <span className="shrink-0">
                  {rupiah(extraCount * 700)}
                </span>
              </div>

              <div className="flex justify-between border-t border-[#dedbd3] pt-3 font-medium">
                <span>Total</span>
                <span>{rupiah(totalPrice)}</span>
              </div>
            </div>

            <p className="mt-3 text-xs leading-5 text-[#716c63]">
              Pilihan warna dan model material tidak mengubah harga dasar.
              Biaya tambahan hanya berlaku untuk item di luar komposisi bawaan.
            </p>
          </div>

          {!batch && (
            <p role="status" className="border border-foreground p-3 text-sm">
              Pre-order belum dibuka atau sudah ditutup. Kamu tetap bisa
              menyusun rancangan dan menyimpannya. Nantikan informasi
              pembukaan pre-order berikutnya.
            </p>
          )}

          <button
            type="button"
            disabled={!batch || items.length === 0 || incomplete}
            onClick={handleContinue}
            className="w-full bg-foreground px-6 py-3 text-background disabled:opacity-40"
          >
            Lanjut Pesan
          </button>

          {!batch && items.length > 0 && (
            <button
              type="button"
              onClick={saveDraft}
              className="w-full border border-foreground px-6 py-3"
            >
              {draftSaved ? "Rancangan Tersimpan" : "Simpan Rancangan"}
            </button>
          )}
        </>
      ) : (
        <form
          onSubmit={submit}
          className="flex flex-col gap-3 border border-foreground p-4"
        >
          <h2 className="text-xl font-bold">Data Pemesan</h2>

          <label className="flex flex-col gap-1">
            Nama & Kelas
            <input
              className={field}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              maxLength={60}
            />
          </label>

          <label className="flex flex-col gap-1">
            Nomor WhatsApp
            <input
              className={field}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              inputMode="tel"
              placeholder="081234567890"
            />
          </label>

          <label className="flex flex-col gap-1">
            Catatan (opsional)
            <textarea
              className={field}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={300}
            />
          </label>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1">Cara bayar</legend>

            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="method"
                checked={method === "qris"}
                onChange={() => setMethod("qris")}
              />
              QRIS (scan QR di halaman berikutnya)
            </label>

            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="method"
                checked={method === "cash"}
                onChange={() => setMethod("cash")}
              />
              Tunai (bayar langsung ke penjual)
            </label>
          </fieldset>

          {error && (
            <p role="alert" className="border border-foreground p-2 text-sm">
              {error}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pending || incomplete}
              className="flex-1 bg-foreground px-6 py-3 text-background disabled:opacity-40"
            >
              {pending ? "memproses..." : `Buat Pesanan (${rupiah(totalPrice)})`}
            </button>

            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={pending}
              className="border border-foreground px-4 py-3"
            >
              Batal
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
