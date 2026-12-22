
import Link from "next/link";
import { pool, requireAdmin } from "../lib";
import {
  createMaterialCategory,
  createMaterial,
  createMaterialVariant,
  updateMaterialVariant,
  toggleMaterialVariant,
} from "./action";

export default async function MaterialPage() {
  await requireAdmin();

  const [categoriesResult, materialsResult, variantsResult] =
    await Promise.all([
      pool.query(`
        SELECT id, name
        FROM material_categories
        WHERE is_active = true
        ORDER BY sort_order, name
      `),

      pool.query(`
        SELECT
          m.id,
          m.name,
          m.inventory_mode,
          m.pricing_mode,
          m.is_active,
          COALESCE(
            array_agg(mcm.category_id)
            FILTER (WHERE mcm.category_id IS NOT NULL),
            '{}'
          ) AS category_ids
        FROM materials m
        LEFT JOIN material_category_map mcm
          ON mcm.material_id = m.id
        GROUP BY m.id
        ORDER BY m.name
      `),

      pool.query(`
        SELECT
          mv.id,
          mv.material_id,
          mv.code,
          mv.variant_name,
          mv.color_name,
          mv.color_hex,
          mv.width_mm,
          mv.price,
          mv.price_configured,
          mv.stock_qty,
          mv.is_active,
          m.name AS material_name,
          m.inventory_mode
        FROM material_variants mv
        JOIN materials m ON m.id = mv.material_id
        ORDER BY m.name, mv.variant_name
      `),
    ]);

  const categories = categoriesResult.rows;
  const materials = materialsResult.rows;
  const variants = variantsResult.rows;

  return (
    <main className="space-y-8 p-6">
      <div>
        <Link
          href="/admin"
          className="text-sm text-gray-500 hover:underline"
        >
          ← Kembali ke Admin
        </Link>

        <h1 className="mt-3 text-2xl font-bold">
          Katalog Material
        </h1>

        <p className="text-sm text-gray-500">
          Kelola kategori, bahan, varian, harga, dan stok
        </p>
      </div>

      {/* KATEGORI */}
      <section className="rounded-xl border p-5">
        <h2 className="mb-4 text-lg font-semibold">
          Tambah Kategori
        </h2>

        <form action={createMaterialCategory} className="flex gap-3">
          <input
            name="name"
            required
            maxLength={80}
            placeholder="Contoh: Earthtone"
            className="min-w-0 flex-1 rounded-lg border px-3 py-2"
          />

          <button className="rounded-lg bg-black px-4 py-2 text-white">
            Tambah
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2">
          {categories.map((category: any) => (
            <span
              key={category.id}
              className="rounded-full bg-gray-100 px-3 py-1 text-sm"
            >
              {category.name}
            </span>
          ))}
        </div>
      </section>


      <section className="rounded-xl border p-5">
        <h2 className="mb-4 text-lg font-semibold">
          Tambah Material
        </h2>

        <form action={createMaterial} className="space-y-4">
          <input
            name="name"
            required
            maxLength={100}
            placeholder="Nama material"
            className="w-full rounded-lg border px-3 py-2"
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span>Mode stok</span>
              <select
                name="inventoryMode"
                className="w-full rounded-lg border px-3 py-2"
                defaultValue="piece"
              >
                <option value="piece">Per pcs</option>
                <option value="unit_length">Unit tali (panjang)</option>
              </select>
            </label>

            <label className="space-y-1 text-sm">
              <span>Mode harga</span>
              <select
                name="pricingMode"
                className="w-full rounded-lg border px-3 py-2"
                defaultValue="per_piece"
              >
                <option value="per_piece">Per pcs</option>
                <option value="per_cm">Per cm</option>
              </select>
            </label>
          </div>

          <div>
            <p className="mb-2 text-sm font-medium">
              Kategori material
            </p>

            <div className="flex flex-wrap gap-3">
              {categories.map((category: any) => (
                <label
                  key={category.id}
                  className="flex items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    name="categoryIds"
                    value={category.id}
                  />
                  {category.name}
                </label>
              ))}
            </div>
          </div>

          <button className="rounded-lg bg-black px-4 py-2 text-white">
            Simpan Material
          </button>
        </form>
      </section>

      {/* VARIAN BARU */}
      <section className="rounded-xl border p-5">
        <h2 className="mb-4 text-lg font-semibold">
          Tambah Varian
        </h2>

        <form action={createMaterialVariant} className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm sm:col-span-2">
            <span>Material</span>
            <select
              name="materialId"
              required
              className="w-full rounded-lg border px-3 py-2"
            >
              <option value="">Pilih material</option>
              {materials.map((material: any) => (
                <option key={material.id} value={material.id}>
                  {material.name}
                </option>
              ))}
            </select>
          </label>

          <input
            name="code"
            required
            placeholder="Kode unik, contoh: EARTH-CREAM"
            className="rounded-lg border px-3 py-2"
          />

          <input
            name="variantName"
            required
            placeholder="Nama varian, contoh: Cream"
            className="rounded-lg border px-3 py-2"
          />

          <input
            name="colorName"
            placeholder="Nama warna (opsional)"
            className="rounded-lg border px-3 py-2"
          />

          <input
            name="colorHex"
            placeholder="HEX warna, contoh: #E8D5B7"
            className="rounded-lg border px-3 py-2"
          />

          <input
            name="widthMm"
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Diameter / lebar (mm)"
            className="rounded-lg border px-3 py-2"
          />

          <input
            name="price"
            type="number"
            min="0"
            step="1"
            placeholder="Harga"
            className="rounded-lg border px-3 py-2"
          />

          <input
            name="stockQty"
            type="number"
            min="0"
            max="10000"
            required
            defaultValue="15"
            placeholder="Stok (pcs)"
            className="rounded-lg border px-3 py-2"
          />

          <input
            name="initialLengthCm"
            type="number"
            min="0.01"
            step="0.01"
            placeholder="Panjang tiap unit tali (cm)"
            className="rounded-lg border px-3 py-2"
          />

          <p className="text-xs text-gray-500 sm:col-span-2">
            Untuk material tali, isi panjang setiap unit fisik
            Harga yang dikosongkan akan ditandai belum dikonfigurasi
          </p>

          <button className="rounded-lg bg-black px-4 py-2 text-white sm:col-span-2">
            Simpan Varian
          </button>
        </form>
      </section>


      <section className="space-y-4">
        <h2 className="text-lg font-semibold">
          Daftar Material
        </h2>

        {materials.map((material: any) => {
          const materialVariants = variants.filter(
            (variant: any) => variant.material_id === material.id
          );

          return (
            <div
              key={material.id}
              className="rounded-xl border p-5"
            >
              <h3 className="font-semibold">
                {material.name}
              </h3>

              <p className="mt-1 text-xs text-gray-500">
                Stok: {material.inventory_mode} Harga: {material.pricing_mode}
              </p>

              <div className="mt-4 space-y-3">
                {materialVariants.map((variant: any) => (
                  <div
                    key={variant.id}
                    className="rounded-lg bg-gray-50 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {variant.color_hex && (
                          <span
                            className="h-5 w-5 rounded-full border"
                            style={{ backgroundColor: variant.color_hex }}
                          />
                        )}

                        <div>
                          <p className="text-sm font-medium">
                            {variant.variant_name}
                          </p>
                          <p className="text-xs text-gray-500">
                            {variant.code}
                          </p>
                        </div>
                      </div>

                      <div className="text-right text-sm">
                        <p>
                          Stok: {variant.stock_qty} pcs
                        </p>
                        <p>
                          {variant.price_configured
                            ? `Rp${Number(variant.price).toLocaleString("id-ID")}`
                            : "Harga belum diatur"}
                        </p>
                      </div>
                    </div>

                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm text-blue-700">
                        Edit varian
                      </summary>

                      <form
                        action={updateMaterialVariant}
                        className="mt-3 grid gap-2 sm:grid-cols-2"
                      >
                        <input
                          type="hidden"
                          name="variantId"
                          value={variant.id}
                        />

                        <input
                          name="variantName"
                          required
                          defaultValue={variant.variant_name}
                          className="rounded-lg border px-3 py-2"
                        />

                        <input
                          name="colorName"
                          defaultValue={variant.color_name ?? ""}
                          placeholder="Nama warna"
                          className="rounded-lg border px-3 py-2"
                        />

                        <input
                          name="colorHex"
                          defaultValue={variant.color_hex ?? ""}
                          placeholder="#FFFFFF"
                          className="rounded-lg border px-3 py-2"
                        />

                        <input
                          name="widthMm"
                          type="number"
                          step="0.01"
                          min="0.01"
                          defaultValue={variant.width_mm ?? ""}
                          placeholder="Lebar (mm)"
                          className="rounded-lg border px-3 py-2"
                        />

                        <input
                          name="price"
                          type="number"
                          min="0"
                          required
                          defaultValue={variant.price}
                          className="rounded-lg border px-3 py-2"
                        />

                        <button className="rounded-lg bg-blue-700 px-3 py-2 text-white">
                          Simpan Perubahan
                        </button>
                      </form>
                    </details>

                    <form action={toggleMaterialVariant} className="mt-2">
                      <input
                        type="hidden"
                        name="variantId"
                        value={variant.id}
                      />
                      <input
                        type="hidden"
                        name="active"
                        value={String(!variant.is_active)}
                      />

                      <button className="text-xs text-red-700 underline">
                        {variant.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    </form>
                  </div>
                ))}

                {materialVariants.length === 0 && (
                  <p className="text-sm text-gray-500">
                    Belum ada varian
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </main>
  );
}
