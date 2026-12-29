import Link from "next/link";
import { requireAdmin } from "../lib";
import { getPaymentSettings } from "@/lib/queries";
import { savePaymentSettings } from "./action";

const fieldClass =
  "w-full rounded-lg border border-[#dedbd3] bg-white px-4 py-3 text-sm text-[#302d28] outline-none transition focus:border-[#987653]";

export default async function QrisPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string; ok?: string }>;
}) {
  await requireAdmin();
  const { err, ok } = await searchParams;
  const settings = await getPaymentSettings();

  return (
    <main className="mx-auto max-w-xl space-y-6 p-5 md:p-8">
      <header className="space-y-3">
        <Link href="/admin" className="text-sm text-[#716c63] transition hover:text-[#302d28]">
          ← Dashboard
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-[#302d28]">
          Pembayaran QRIS
        </h1>
      </header>

      {ok && (
        <p role="status" className="rounded-lg border border-[#cbd8c5] bg-[#edf2e9] p-3 text-sm text-[#526b50]">
          Pengaturan tersimpan.
        </p>
      )}

      {err && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {err === "image"
            ? "Gambar harus JPG, PNG, atau WEBP, maksimal 3 MB."
            : "Periksa nama merchant dan instruksi."}
        </p>
      )}

      <form
        action={savePaymentSettings}
        className="space-y-5 rounded-xl border border-[#dedbd3] bg-[#fbfaf7] p-5 md:p-6"
      >
        {settings.qrisImageUrl && (
          <img
            src={settings.qrisImageUrl}
            alt={`QRIS ${settings.merchantName}`}
            className="mx-auto w-64 max-w-full rounded-lg border border-[#dedbd3]"
          />
        )}

        <label className="block space-y-2 text-sm font-medium text-[#302d28]">
          Gambar QRIS (JPG, PNG, WEBP, maks. 3 MB)
          <input type="file" name="image" accept="image/jpeg,image/png,image/webp" className={fieldClass} />
        </label>

        <label className="block space-y-2 text-sm font-medium text-[#302d28]">
          Nama merchant
          <input name="merchantName" required maxLength={100} defaultValue={settings.merchantName} className={fieldClass} />
        </label>

        <label className="block space-y-2 text-sm font-medium text-[#302d28]">
          Instruksi pembayaran
          <textarea name="instructions" rows={3} maxLength={500} defaultValue={settings.instructions ?? ""} className={fieldClass} />
        </label>

        <button className="w-full rounded-lg bg-[#302d28] px-5 py-3 text-sm font-medium text-[#fbfaf7] transition hover:bg-[#49443c]">
          Simpan
        </button>
      </form>
    </main>
  );
}
