import Link from "next/link";
import { pool, requireAdmin } from "../lib";
import {
  createMaterialCategory,
  createMaterial,
  createMaterialVariant,
  updateMaterialVariant,
  toggleMaterialVariant,
  uploadVariantImage,
} from "./action";
import ColorPickerField from "./ColorPickerField";
import CategoryToggle from "./CategoryToggle";

type CategoryRow = {
  id: string;
  name: string;
};

type MaterialRow = {
  id: string;
  name: string;
  inventory_mode: string;
  pricing_mode: string;
  is_active: boolean;
  category_ids: string[];
};

type VariantRow = {
  id: string;
  material_id: string;
  code: string;
  variant_name: string;
  color_name: string | null;
  color_hex: string | null;
  width_mm: number | string | null;
  price: number | string;
  price_configured: boolean;
  stock_qty: number;
  image_url: string | null;
  is_active: boolean;
  material_name: string;
  inventory_mode: string;
};

const fieldClass =
  "w-full min-w-0 rounded-lg border border-[#dedbd3] bg-white px-3 py-2.5 text-sm text-[#302d28] outline-none transition placeholder:text-[#a29c91] focus:border-[#987653]";

const buttonClass =
  "rounded-lg bg-[#302d28] px-4 py-2.5 text-sm font-medium text-[#fbfaf7] transition hover:bg-[#49443c]";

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
          mv.image_url,
          mv.is_active,
          m.name AS material_name,
          m.inventory_mode
        FROM material_variants mv
        JOIN materials m ON m.id = mv.material_id
        ORDER BY m.name, mv.variant_name
      `),
    ]);

  const categories = categoriesResult.rows as CategoryRow[];
  const materials = materialsResult.rows as MaterialRow[];
  const variants = variantsResult.rows as VariantRow[];

  return (
    <main className="mx-auto max-w-6xl space-y-8 p-5 md:p-8">
      <header className="space-y-3">
        <Link
          href="/admin"
          className="text-sm text-[#716c63] transition hover:text-[#302d28]"
        >
          ← Dashboard
        </Link>

        <div>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
            Inventory management
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#302d28]">
            Katalog material
          </h1>
          <p className="mt-1 text-sm text-[#716c63]">
            Kelola kategori, bahan, varian, harga, dan stok material
          </p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          { label: "Kategori", value: categories.length },
          { label: "Material", value: materials.length },
          { label: "Varian", value: variants.length },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-[#dedbd3] bg-[#fbfaf7] p-4"
          >
            <p className="text-sm text-[#716c63]">{item.label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-[#302d28]">
              {item.value}
            </p>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-[#dedbd3] bg-[#fbfaf7] p-5 md:p-6">
        <div className="mb-5">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
            Categories
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#302d28]">
            Tambah kategori
          </h2>
        </div>

        <form action={createMaterialCategory} className="flex flex-col gap-3 sm:flex-row">
          <input
            name="name"
            required
            maxLength={80}
            placeholder="Contoh: Earthtone"
            className={fieldClass}
          />

          <button className={buttonClass}>Tambah kategori</button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2">
          {categories.map((category) => (
            <span
              key={category.id}
              className="rounded-full border border-[#dedbd3] bg-[#f4f1eb] px-3 py-1.5 text-sm text-[#716c63]"
            >
              {category.name}
            </span>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-[#dedbd3] bg-[#fbfaf7] p-5 md:p-6">
        <div className="mb-5">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
            Material setup
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#302d28]">
            Tambah material
          </h2>
          <p className="mt-1 text-sm text-[#716c63]">
            Tentukan jenis stok, harga, dan kategori material.
          </p>
        </div>


        <form action={createMaterial} className="space-y-5">
          <input
            name="name"
            required
            maxLength={100}
            placeholder="Nama material"
            className={fieldClass}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-sm text-[#716c63]">
              <span>Mode stok</span>
              <select
                name="inventoryMode"
                className={fieldClass}
                defaultValue="piece"
              >
                <option value="piece">Per pcs</option>
                <option value="unit_length">Unit tali (panjang)</option>
              </select>
            </label>

            <label className="space-y-2 text-sm text-[#716c63]">
              <span>Mode harga</span>
              <select
                name="pricingMode"
                className={fieldClass}
                defaultValue="per_piece"
              >
                <option value="per_piece">Per pcs</option>
                <option value="per_cm">Per cm</option>
              </select>
            </label>
          </div>

          <div>
            <p className="mb-3 text-sm font-medium text-[#302d28]">
              Kategori material
            </p>
            <CategoryToggle categories={categories} />
          </div>

          <button className={buttonClass}>Simpan material</button>
        </form>
      </section>

      <section className="rounded-xl border border-[#dedbd3] bg-[#fbfaf7] p-5 md:p-6">
        <div className="mb-5">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
            Variant setup
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#302d28]">
            Tambah varian
          </h2>
          <p className="mt-1 text-sm text-[#716c63]">
            Tambahkan pilihan warna, ukuran, harga, dan stok.
          </p>
        </div>

        <form
          action={createMaterialVariant}
          className="grid gap-3 sm:grid-cols-2"
        >
          <label className="space-y-2 text-sm text-[#716c63] sm:col-span-2">
            <span>Material</span>
            <select
              name="materialId"
              required
              className={fieldClass}
            >
              <option value="">Pilih material</option>
              {materials.map((material) => (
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
            className={fieldClass}
          />

          <input
            name="variantName"
            required
            placeholder="Nama varian, contoh: Cream"
            className={fieldClass}
          />

          <input
            name="colorName"
            placeholder="Nama warna"
            className={fieldClass}
          />

          <ColorPickerField />

          <input
            name="widthMm"
            type="number"
            step="0.01"
            min="0.01"
            placeholder="Diameter / lebar (mm)"
            className={fieldClass}
          />

          <input
            name="price"
            type="number"
            min="0"
            step="1"
            placeholder="Harga"
            className={fieldClass}
          />

          <input
            name="stockQty"
            type="number"
            min="0"
            max="10000"
            required
            defaultValue="15"
            placeholder="Stok (pcs)"
            className={fieldClass}
          />

          <input
            name="initialLengthCm"
            type="number"
            min="0.01"
            step="0.01"
            placeholder="Panjang tiap unit tali (cm)"
            className={fieldClass}
          />

          <p className="text-xs leading-relaxed text-[#716c63] sm:col-span-2">
            Untuk material tali, isi panjang setiap unit fisik. Harga yang
            dikosongkan akan ditandai belum dikonfigurasi
          </p>

          <button className={`${buttonClass} sm:col-span-2`}>
            Simpan varian
          </button>
        </form>
      </section>

      <section className="space-y-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
            Material collection
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#302d28]">
            Daftar material
          </h2>
        </div>

        {materials.length === 0 && (
          <div className="rounded-xl border border-[#dedbd3] bg-[#fbfaf7] p-8 text-center">
            <p className="text-sm text-[#716c63]">
              Belum ada material.
            </p>
          </div>
        )}

        {materials.map((material) => {
          const materialVariants = variants.filter(
            (variant) => variant.material_id === material.id
          );

          return (
            <div
              key={material.id}
              className="overflow-hidden rounded-xl border border-[#dedbd3] bg-[#fbfaf7]"
            >
              <div className="border-b border-[#dedbd3] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-[#302d28]">
                      {material.name}
                    </h3>
                    <p className="mt-1 text-xs text-[#716c63]">
                      Stok: {material.inventory_mode} · Harga:{" "}
                      {material.pricing_mode}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs ${
                      material.is_active
                        ? "bg-[#edf2e9] text-[#526b50]"
                        : "bg-[#f1e8d9] text-[#80633f]"
                    }`}
                  >
                    {material.is_active ? "Aktif" : "Nonaktif"}
                  </span>
                </div>
              </div>

              <div className="space-y-3 p-4 md:p-5">
                {materialVariants.map((variant) => (
                  <div
                    key={variant.id}
                    className="rounded-lg border border-[#dedbd3] bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        {variant.color_hex && (
                          <span
                            className="h-8 w-8 shrink-0 rounded-full border border-[#dedbd3]"
                            style={{
                              backgroundColor: variant.color_hex,
                            }}
                          />
                        )}

                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#302d28]">
                            {variant.variant_name}
                          </p>
                          <p className="mt-0.5 text-xs text-[#716c63]">
                            {variant.code}
                            {variant.color_name
                              ? ` · ${variant.color_name}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="text-right text-sm">
                        <p className="font-medium tabular-nums text-[#302d28]">
                          {variant.stock_qty} pcs
                        </p>
                        <p className="mt-0.5 text-xs text-[#716c63]">
                          {variant.price_configured
                            ? `Rp${Number(variant.price).toLocaleString("id-ID")}`
                            : "Harga belum diatur"}
                        </p>
                      </div>
                    </div>

                    <details className="mt-4 border-t border-[#dedbd3] pt-3">
                      <summary className="cursor-pointer text-sm font-medium text-[#987653]">
                        Edit varian
                      </summary>

                      <form
                        action={updateMaterialVariant}
                        className="mt-4 grid gap-3 sm:grid-cols-2"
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
                          placeholder="Nama varian"
                          className={fieldClass}
                        />

                        <input
                          name="colorName"
                          defaultValue={variant.color_name ?? ""}
                          placeholder="Nama warna"
                          className={fieldClass}
                        />

                        <ColorPickerField defaultValue={variant.color_hex ?? ""} />

                        <input
                          name="widthMm"
                          type="number"
                          step="0.01"
                          min="0.01"
                          defaultValue={variant.width_mm ?? ""}
                          placeholder="Lebar (mm)"
                          className={fieldClass}
                        />

                        <input
                          name="price"
                          type="number"
                          min="0"
                          required
                          defaultValue={variant.price}
                          placeholder="Harga"
                          className={fieldClass}
                        />

                        <button className={`${buttonClass} sm:col-span-2`}>
                          Simpan perubahan
                        </button>
                      </form>
                    </details>

                    <form
                      action={uploadVariantImage}
                      className="mt-3 flex flex-wrap items-center gap-3"
                    >
                      <input type="hidden" name="variantId" value={variant.id} />

                      {variant.image_url && (
                        <img
                          src={variant.image_url}
                          alt={variant.variant_name}
                          className="h-12 w-12 rounded-lg border border-[#dedbd3] object-cover"
                        />
                      )}

                      <input
                        type="file"
                        name="image"
                        accept="image/jpeg,image/png,image/webp"
                        required
                        className="min-w-0 flex-1 text-xs text-[#716c63]"
                      />

                      <button className={buttonClass}>Upload gambar</button>

                      <p className="w-full text-xs text-[#716c63]">
                        JPG, PNG, atau WEBP, maksimal 3 MB
                      </p>
                    </form>

                    <form action={toggleMaterialVariant} className="mt-3">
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

                      <button
                        className={`text-xs underline ${
                          variant.is_active
                            ? "text-red-700"
                            : "text-[#526b50]"
                        }`}
                      >
                        {variant.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    </form>
                  </div>
                ))}

                {materialVariants.length === 0 && (
                  <p className="py-4 text-center text-sm text-[#716c63]">
                    Belum ada varian.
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
