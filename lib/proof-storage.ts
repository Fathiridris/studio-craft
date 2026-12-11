import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getStore } from "@netlify/blobs";

// Nama store Netlify Blobs untuk bukti pembayaran. Store site-wide dan
// PRIVAT: tidak ada akses publik langsung — semua baca/tulis hanya lewat
// route aplikasi yang memeriksa autentikasi (customer/admin).
const BLOBS_STORE = "payment-proofs";

// Prefix yang tersimpan di kolom payments.proof_url: "payment-proofs/<file>".
// Dipertahankan identik agar referensi lama di database tetap kompatibel.
export const PROOF_PREFIX = "payment-proofs";

// Netlify Blobs dipakai hanya di runtime Netlify (siteID/token diinjeksi
// platform, kompatibel dengan adapter Next/OpenNext). Di luar itu — dev
// lokal — tetap memakai filesystem storage/payment-proofs/ supaya
// `next dev` berjalan tanpa Netlify CLI dan file bukti lokal yang ada
// tetap terbaca.
function isNetlifyRuntime(): boolean {
  return process.env.NETLIFY === "true" || Boolean(process.env.NETLIFY_BLOBS_CONTEXT);
}

function localPath(key: string): string {
  return path.join(process.cwd(), "storage", key);
}

// Simpan bukti bayar. key = "payment-proofs/<nama-file>".
export async function saveProof(key: string, buf: Buffer): Promise<void> {
  if (isNetlifyRuntime()) {
    await getStore(BLOBS_STORE).set(key, new Blob([new Uint8Array(buf)]));
    return;
  }
  const file = localPath(key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, buf);
}

// Baca bukti bayar. Mengembalikan null jika tidak ditemukan.
export async function readProof(key: string): Promise<Buffer | null> {
  if (isNetlifyRuntime()) {
    // Runtime mengembalikan null saat 404 meski overload tipe tidak menyatakannya.
    const ab = (await getStore(BLOBS_STORE).get(key, { type: "arrayBuffer" })) as ArrayBuffer | null;
    return ab === null ? null : Buffer.from(ab);
  }
  try {
    return await readFile(localPath(key));
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code === "ENOENT") return null;
    throw e;
  }
}
