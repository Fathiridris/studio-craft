
import { pool, requireAdmin } from "../lib";
import Link from "next/link";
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

export default async function AdminKatalogPage() {
  await requireAdmin();

  const [categoryResult, beadResult] = await Promise.all([
    pool.query(
      `SELECT id, name
       FROM bead_categories
       ORDER BY sort_order, name`
    ),
    pool.query(
      `SELECT b.id, b.category_id, c.name AS category_name,
              b.name, b.label_char, b.color_hex,
              b.price, b.width_mm, b.stock_qty, b.is_active
       FROM beads b
       JOIN bead_categories c ON c.id = b.category_id
       ORDER BY c.sort_order, c.name, b.name`
    ),
  ]);

  const categories = categoryResult.rows as Category[];
  const beads = beadResult.rows as Bead[];

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
  <div>
    <h1 className="text-2xl font-semibold">
      Manajemen Katalog Manik
    </h1>
    <p className="mt-1 text-sm text-gray-500">
      Tambah, edit, dan kelola katalog manik Studio Craft.
    </p>
  </div>

  <Link
    href="/admin"
    className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50">
    ← Dashboard Admin
    </Link>
      </header>

      <section className="space-y-4 rounded-xl border p-5">
        <h2 className="text-lg font-semibold">Tambah Manik Baru</h2>

        {categories.length === 0 ? (
          <p className="text-sm text-red-600">
            Belum ada kategori. Tambahkan kategori terlebih dahulu.
          </p>
        ) : (
          <form action={createBead} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm">Nama Manik</label>
              <input
                name="name"
                required
                maxLength={100}
                placeholder="Contoh: Pearl White"
                className="w-full rounded-lg border px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm">Kategori</label>
              <select
                name="categoryId"
                required
                className="w-full rounded-lg border px-3 py-2"
                defaultValue=""
              >
                <option value="" disabled>Pilih kategori</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm">
                Karakter / Huruf (opsional)
              </label>
              <input
                name="labelChar"
                maxLength={10}
                placeholder="Contoh: A"
                className="w-full rounded-lg border px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm">Kode Warna</label>
              <input
                type="color"
                name="colorHex"
                defaultValue="#FFFFFF"
                className="h-10 w-full rounded-lg border p-1"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm">Harga (Rp)</label>
              <input
                type="number"
                name="price"
                min="0"
                step="1"
                required
                placeholder="1000"
                className="w-full rounded-lg border px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm">Ukuran (mm)</label>
              <input
                type="number"
                name="widthMm"
                min="0.1"
                max="1000"
                step="0.1"
                required
                placeholder="8"
                className="w-full rounded-lg border px-3 py-2"
              />
            </div>

            <div className="sm:col-span-2">
              <button className="rounded-lg bg-black px-5 py-2.5 text-white hover:bg-gray-800">
                + Tambahkan Manik
              </button>
              <p className="mt-2 text-xs text-gray-500">
                Stok awal otomatis 0 pcs. Atur stok melalui halaman Manajemen Stok.
              </p>
            </div>
          </form>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Daftar Manik</h2>
          <p className="text-sm text-gray-500">
            Total {beads.length} manik dalam katalog.
          </p>
        </div>

        <div className="space-y-4">
          {beads.map((bead) => (
            <article
              key={bead.id}
              className="space-y-4 rounded-xl border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="h-9 w-9 rounded-full border"
                    style={{ backgroundColor: bead.color_hex }}
                  />
                  <div>
                    <h3 className="font-semibold">{bead.name}</h3>
                    <p className="text-xs text-gray-500">
                      {bead.category_name} · Stok {bead.stock_qty} pcs
                    </p>
                  </div>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    bead.is_active
                      ? "bg-green-100 text-green-700"
                      : "bg-gray-100 text-gray-600"
                  }`}
                >
                  {bead.is_active ? "Aktif" : "Nonaktif"}
                </span>
              </div>

              <form
                action={updateBead}
                className="grid gap-3 border-t pt-4 sm:grid-cols-2 lg:grid-cols-3"
              >
                <input type="hidden" name="beadId" value={bead.id} />

                <div>
                  <label className="mb-1 block text-xs">Nama</label>
                  <input
                    name="name"
                    required
                    maxLength={100}
                    defaultValue={bead.name}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs">Kategori</label>
                  <select
                    name="categoryId"
                    required
                    defaultValue={bead.category_id}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                  >
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs">Karakter</label>
                  <input
                    name="labelChar"
                    maxLength={10}
                    defaultValue={bead.label_char ?? ""}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs">Warna</label>
                  <input
                    type="color"
                    name="colorHex"
                    defaultValue={bead.color_hex}
                    className="h-10 w-full rounded-lg border p-1"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs">Harga (Rp)</label>
                  <input
                    type="number"
                    name="price"
                    min="0"
                    step="1"
                    required
                    defaultValue={bead.price}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs">Ukuran (mm)</label>
                  <input
                    type="number"
                    name="widthMm"
                    min="0.1"
                    max="1000"
                    step="0.1"
                    required
                    defaultValue={Number(bead.width_mm)}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
                  <button className="rounded-lg bg-black px-4 py-2 text-sm text-white hover:bg-gray-800">
                    Simpan Perubahan
                  </button>
                </div>
              </form>

              <form action={toggleBeadStatus} className="border-t pt-3">
                <input type="hidden" name="beadId" value={bead.id} />
                <input
                  type="hidden"
                  name="isActive"
                  value={String(!bead.is_active)}
                />
                <button
                  className={`rounded-lg border px-4 py-2 text-sm ${
                    bead.is_active
                      ? "border-red-200 text-red-600 hover:bg-red-50"
                      : "border-green-200 text-green-700 hover:bg-green-50"
                  }`}
                >
                  {bead.is_active ? "Nonaktifkan Manik" : "Aktifkan Manik"}
                </button>
              </form>
            </article>
          ))}

          {beads.length === 0 && (
            <p className="rounded-xl border p-8 text-center text-sm text-gray-500">
              Belum ada manik dalam katalog.
            </p>
          )}
        </div>
      </section>
    </main>
  );
}