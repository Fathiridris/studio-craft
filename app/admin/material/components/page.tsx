import Link from "next/link";
import { pool, requireAdmin } from "../../lib";
import {
  createComponent,
  addComponentOption,
  toggleComponentOption,
} from "./action";

const fieldClass =
  "w-full min-w-0 rounded-lg border border-[#dedbd3] bg-white px-3 py-2.5 text-sm text-[#302d28] outline-none transition focus:border-[#987653]";

const buttonClass =
  "rounded-lg bg-[#302d28] px-4 py-2.5 text-sm font-medium text-[#fbfaf7] transition hover:bg-[#49443c]";

export default async function ComponentsPage() {
  await requireAdmin();

  const [products, components, variants] = await Promise.all([
    pool.query("SELECT id, name FROM product_types ORDER BY name"),
    pool.query(`
      SELECT c.*, p.name AS product_name
      FROM product_components c
      JOIN product_types p ON p.id = c.product_type_id
      ORDER BY p.name, c.name
    `),
    pool.query(`
      SELECT v.id, v.variant_name, m.name AS material_name
      FROM material_variants v
      JOIN materials m ON m.id = v.material_id
      WHERE v.is_active = true
      ORDER BY m.name, v.variant_name
    `),
  ]);

  const options = await pool.query(`
    SELECT o.id, o.component_id, o.is_active,
           v.variant_name, m.name AS material_name
    FROM component_options o
    JOIN material_variants v ON v.id = o.variant_id
    JOIN materials m ON m.id = v.material_id
  `);

  return (
    <main className="mx-auto max-w-5xl space-y-8 p-5 md:p-8">
      <header className="space-y-3">
        <Link
          href="/admin/material"
          className="text-sm text-[#716c63] transition hover:text-[#302d28]"
        >
          ← Kembali ke Material
        </Link>

        <div>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
            Product configuration
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#302d28]">
            Komposisi produk
          </h1>
          <p className="mt-1 text-sm text-[#716c63]">
            Atur komponen dan pilihan material untuk setiap produk.
          </p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          { label: "Produk", value: products.rows.length },
          { label: "Komponen", value: components.rows.length },
          { label: "Varian tersedia", value: variants.rows.length },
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
            New component
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#302d28]">
            Buat komponen
          </h2>
          <p className="mt-1 text-sm text-[#716c63]">
            Tentukan bahan yang digunakan dan bagaimana pelanggan memilihnya.
          </p>
        </div>

        <form action={createComponent} className="space-y-4">
          <label className="block space-y-2 text-sm text-[#716c63]">
            <span>Produk</span>
            <select name="productId" required className={fieldClass}>
              {products.rows.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              name="componentKey"
              required
              placeholder="Key: cord, charm, clasp"
              className={fieldClass}
            />

            <input
              name="name"
              required
              placeholder="Nama komponen"
              className={fieldClass}
            />
          </div>

          <label className="block space-y-2 text-sm text-[#716c63]">
            <span>Mode pemilihan</span>
            <select
              name="selectionMode"
              className={fieldClass}
              defaultValue="customer_choice"
            >
              <option value="customer_choice">Pilihan pelanggan</option>
              <option value="automatic_selectable">
                Otomatis, pilih varian
              </option>
              <option value="automatic_fixed">
                Otomatis, varian tetap
              </option>
            </select>
          </label>

          <div>
            <p className="mb-2 text-sm font-medium text-[#302d28]">
              Pengaturan jumlah
            </p>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 text-xs text-[#716c63]">
                <span>Minimal</span>
                <input
                  name="minSelected"
                  type="number"
                  min="0"
                  defaultValue="0"
                  className={fieldClass}
                />
              </label>

              <label className="space-y-1 text-xs text-[#716c63]">
                <span>Maksimal</span>
                <input
                  name="maxSelected"
                  type="number"
                  min="1"
                  defaultValue="1"
                  className={fieldClass}
                />
              </label>

              <label className="space-y-1 text-xs text-[#716c63]">
                <span>Jumlah</span>
                <input
                  name="defaultQuantity"
                  type="number"
                  min="1"
                  defaultValue="1"
                  className={fieldClass}
                />
              </label>
            </div>
          </div>

          <button className={buttonClass}>Buat komponen</button>
        </form>
      </section>

      <section className="space-y-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#987653]">
            Product components
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#302d28]">
            Daftar komponen
          </h2>
        </div>

        {components.rows.length === 0 && (
          <div className="rounded-xl border border-[#dedbd3] bg-[#fbfaf7] p-8 text-center">
            <p className="text-sm text-[#716c63]">
              Belum ada komponen produk.
            </p>
          </div>
        )}

        {components.rows.map((c) => {
          const componentOptions = options.rows.filter(
            (o) => o.component_id === c.id
          );

          return (
            <section
              key={c.id}
              className="overflow-hidden rounded-xl border border-[#dedbd3] bg-[#fbfaf7]"
            >
              <div className="border-b border-[#dedbd3] p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-[#987653]">
                  {c.product_name}
                </p>
                <h3 className="mt-1 font-semibold text-[#302d28]">
                  {c.name}
                </h3>
                <p className="mt-1 text-xs text-[#716c63]">
                  {c.component_key} · {c.selection_mode}
                </p>
              </div>

              <div className="space-y-4 p-4 md:p-5">
                <form
                  action={addComponentOption}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="hidden"
                    name="componentId"
                    value={c.id}
                  />

                  <select
                    name="variantId"
                    required
                    className={fieldClass}
                  >
                    {variants.rows.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.material_name} — {v.variant_name}
                      </option>
                    ))}
                  </select>

                  <button className={buttonClass}>
                    Tambah varian
                  </button>
                </form>

                <div className="divide-y divide-[#dedbd3]">
                  {componentOptions.map((o) => (
                    <div
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#302d28]">
                          {o.material_name} — {o.variant_name}
                        </p>
                        <p className="mt-1 text-xs text-[#716c63]">
                          {o.is_active ? "Aktif" : "Nonaktif"}
                        </p>
                      </div>

                      <form action={toggleComponentOption}>
                        <input
                          type="hidden"
                          name="optionId"
                          value={o.id}
                        />
                        <button
                          className={`text-xs underline ${
                            o.is_active
                              ? "text-red-700"
                              : "text-[#526b50]"
                          }`}
                        >
                          {o.is_active ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </form>
                    </div>
                  ))}

                  {componentOptions.length === 0 && (
                    <p className="py-4 text-center text-sm text-[#716c63]">
                      Belum ada varian untuk komponen ini.
                    </p>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </section>
    </main>
  );
}
