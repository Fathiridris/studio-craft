
import Link from "next/link";
import { pool, requireAdmin } from "../lib";
import {
  createBead,
  updateBead,
  toggleBeadStatus,
} from "./action";

type Category = {
  id: string;
  name: string;
};

type Bead = {
  id: string;
  category_id: string;
  category_name: string;
  name: string;
  label_char: string | null;
  color_hex: string;
  price: number;
  width_mm: number;
  stock_qty: number;
  is_active: boolean;
};

const field =
  "w-full border border-[#dedbd3] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#987653]";

export default async function AdminKatalogPage() {
  await requireAdmin();

  const [categoryResult, beadResult] = await Promise.all([
    pool.query(
      `SELECT id, name
       FROM material_categories
       WHERE is_active = true
       ORDER BY sort_order, name`
    ),
    pool.query(
      `SELECT
         m.id,
         COALESCE(category.category_id::text, '') AS category_id,
         COALESCE(category.category_name, 'Tanpa kategori') AS category_name,
         m.name,
         NULL::text AS label_char,
         mv.color_hex,
         mv.price,
         mv.width_mm,
         mv.stock_qty,
         m.is_active
       FROM materials m
       JOIN material_variants mv
         ON mv.material_id = m.id
        AND mv.variant_name = 'Default'
       LEFT JOIN LATERAL (
         SELECT mc.id AS category_id, mc.name AS category_name
         FROM material_category_map mcm
         JOIN material_categories mc ON mc.id = mcm.category_id
         WHERE mcm.material_id = m.id
         ORDER BY mc.sort_order, mc.name
         LIMIT 1
       ) category ON true
       ORDER BY category.category_name, m.name`
    ),
  ]);

  const categories = categoryResult.rows as Category[];
  const beads = beadResult.rows as Bead[];

  return (
    <main className="min-h-screen bg-[#f4f1eb] px-4 py-6 text-[#302d28] md:px-8 md:py-10">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-[#987653]">
              Studio Craft / Catalog
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">
              Katalog Manik
            </h1>
            <p className="mt-2 text-sm text-[#716c63]">
              Kelola pilihan manik yang tersedia untuk pelanggan.
            </p>
          </div>

          <Link
            href="/admin"
            className="border border-[#dedbd3] bg-[#fbfaf7] px-4 py-2.5 text-sm transition hover:bg-[#eeebe4]"
          >
            ← Dashboard Admin
          </Link>
        </header>

        <section className="border border-[#dedbd3] bg-[#fbfaf7]">
          <div className="border-b border-[#dedbd3] px-5 py-4">
            <h2 className="font-medium">Tambah Manik Baru</h2>
            <p className="mt-1 text-xs text-[#716c63]">
              Masukkan detail manik untuk menambahkannya ke katalog.
            </p>
          </div>

          <div className="p-5">
            {categories.length === 0 ? (
              <p className="text-sm text-red-700">
                Belum ada kategori. Tambahkan kategori terlebih dahulu.
              </p>
            ) : (
              <form action={createBead} className="grid gap-5 sm:grid-cols-2">
                <label className="space-y-1.5">
                  <span className="text-sm">Nama Manik</span>
                  <input
                    name="name"
                    required
                    maxLength={100}
                    placeholder="Contoh: Pearl White"
                    className={field}
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="text-sm">Kategori</span>
                  <select
                    name="categoryId"
                    required
                    defaultValue=""
                    className={field}
                  >
                    <option value="" disabled>
                      Pilih kategori
                    </option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="text-sm">Karakter / Huruf</span>
                  <input
                    name="labelChar"
                    maxLength={10}
                    placeholder="Opsional"
                    className={field}
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="text-sm">Kode Warna</span>
                  <input
                    type="color"
                    name="colorHex"
                    defaultValue="#FFFFFF"
                    className="h-11 w-full cursor-pointer border border-[#dedbd3] bg-white p-1"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="text-sm">Harga (Rp)</span>
                  <input
                    type="number"
                    name="price"
                    min="0"
                    step="1"
                    required
                    placeholder="1000"
                    className={field}
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="text-sm">Ukuran (mm)</span>
                  <input
                    type="number"
                    name="widthMm"
                    min="0.1"
                    max="1000"
                    step="0.1"
                    required
                    placeholder="8"
                    className={field}
                  />
                </label>

                <div className="sm:col-span-2">
                  <button className="bg-[#302d28] px-5 py-3 text-sm text-white transition hover:bg-[#51483e]">
                    + Tambahkan Manik
                  </button>
                  <p className="mt-2 text-xs text-[#716c63]">
                    Stok awal otomatis 0 pcs. Atur stok melalui Manajemen Stok.
                  </p>
                </div>
              </form>
            )}
          </div>
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-semibold">Daftar Manik</h2>
            <p className="mt-1 text-sm text-[#716c63]">
              {beads.length} manik terdaftar dalam katalog.
            </p>
          </div>

          {beads.length === 0 ? (
            <div className="border border-[#dedbd3] bg-[#fbfaf7] p-10 text-center text-sm text-[#716c63]">
              Belum ada manik dalam katalog.
            </div>
          ) : (
            <div className="space-y-4">
              {beads.map((bead) => (
                <article
                  key={bead.id}
                  className="border border-[#dedbd3] bg-[#fbfaf7] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span
                        className="h-11 w-11 shrink-0 border border-[#dedbd3]"
                        style={{ backgroundColor: bead.color_hex }}
                      />
                      <div>
                        <h3 className="font-medium">{bead.name}</h3>
                        <p className="mt-1 text-xs text-[#716c63]">
                          {bead.category_name} · {bead.stock_qty} pcs
                        </p>
                      </div>
                    </div>

                    <span
                      className={`border px-3 py-1 text-xs ${
                        bead.is_active
                          ? "border-[#cbd8c7] bg-[#edf2ea] text-[#526b50]"
                          : "border-[#dedbd3] bg-[#eeebe4] text-[#716c63]"
                      }`}
                    >
                      {bead.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>

                  <form
                    action={updateBead}
                    className="mt-5 grid gap-4 border-t border-[#dedbd3] pt-5 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    <input type="hidden" name="beadId" value={bead.id} />

                    <label className="space-y-1.5">
                      <span className="text-xs text-[#716c63]">Nama</span>
                      <input
                        name="name"
                        required
                        maxLength={100}
                        defaultValue={bead.name}
                        className={field}
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs text-[#716c63]">Kategori</span>
                      <select
                        name="categoryId"
                        required
                        defaultValue={bead.category_id}
                        className={field}
                      >
                        {categories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs text-[#716c63]">Karakter</span>
                      <input
                        name="labelChar"
                        maxLength={10}
                        defaultValue={bead.label_char ?? ""}
                        className={field}
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs text-[#716c63]">Warna</span>
                      <input
                        type="color"
                        name="colorHex"
                        defaultValue={bead.color_hex}
                        className="h-11 w-full cursor-pointer border border-[#dedbd3] bg-white p-1"
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs text-[#716c63]">Harga (Rp)</span>
                      <input
                        type="number"
                        name="price"
                        min="0"
                        step="1"
                        required
                        defaultValue={bead.price}
                        className={field}
                      />
                    </label>

                    <label className="space-y-1.5">
                      <span className="text-xs text-[#716c63]">Ukuran (mm)</span>
                      <input
                        type="number"
                        name="widthMm"
                        min="0.1"
                        max="1000"
                        step="0.1"
                        required
                        defaultValue={Number(bead.width_mm)}
                        className={field}
                      />
                    </label>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <button className="bg-[#302d28] px-4 py-2.5 text-sm text-white transition hover:bg-[#51483e]">
                        Simpan Perubahan
                      </button>
                    </div>
                  </form>

                  <form
                    action={toggleBeadStatus}
                    className="mt-4 border-t border-[#dedbd3] pt-4"
                  >
                    <input type="hidden" name="beadId" value={bead.id} />
                    <input
                      type="hidden"
                      name="isActive"
                      value={String(!bead.is_active)}
                    />
                    <button
                      className={`border px-4 py-2 text-sm transition ${
                        bead.is_active
                          ? "border-red-200 text-red-700 hover:bg-red-50"
                          : "border-[#cbd8c7] text-[#526b50] hover:bg-[#edf2ea]"
                      }`}
                    >
                      {bead.is_active ? "Nonaktifkan Manik" : "Aktifkan Manik"}
                    </button>
                  </form>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
