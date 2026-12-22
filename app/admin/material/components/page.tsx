
import Link from "next/link";
import { pool, requireAdmin } from "../../lib";
import {
  createComponent,
  addComponentOption,
  toggleComponentOption,
} from "./action";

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
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <Link href="/admin/material" className="underline">
        ← Kembali ke Material
      </Link>

      <h1 className="text-2xl font-bold">Komposisi Produk</h1>

      <form action={createComponent} className="grid gap-3 rounded border p-4">
        <h2 className="font-semibold">Buat Komponen</h2>

        <select name="productId" required className="rounded border p-2">
          {products.rows.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>

        <input name="componentKey" required placeholder="Key: cord, charm, clasp"
          className="rounded border p-2" />
        <input name="name" required placeholder="Nama komponen"
          className="rounded border p-2" />

        <select name="selectionMode" className="rounded border p-2">
          <option value="customer_choice">Pilihan pelanggan</option>
          <option value="automatic_selectable">Otomatis, pilih varian</option>
          <option value="automatic_fixed">Otomatis, varian tetap</option>
        </select>

        <div className="grid grid-cols-3 gap-2">
          <input name="minSelected" type="number" min="0" defaultValue="0"
            placeholder="Minimal" className="rounded border p-2" />
          <input name="maxSelected" type="number" min="1" defaultValue="1"
            placeholder="Maksimal" className="rounded border p-2" />
          <input name="defaultQuantity" type="number" min="1" defaultValue="1"
            placeholder="Jumlah" className="rounded border p-2" />
        </div>

        <button className="rounded bg-black p-2 text-white">Buat Komponen</button>
      </form>

      {components.rows.map((c) => (
        <section key={c.id} className="space-y-3 rounded border p-4">
          <div>
            <h2 className="font-semibold">{c.product_name} — {c.name}</h2>
            <p className="text-sm text-gray-500">
              {c.component_key} · {c.selection_mode}
            </p>
          </div>

          <form action={addComponentOption} className="flex flex-wrap gap-2">
            <input type="hidden" name="componentId" value={c.id} />
            <select name="variantId" required className="min-w-48 rounded border p-2">
              {variants.rows.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.material_name} — {v.variant_name}
                </option>
              ))}
            </select>
            <button className="rounded bg-black px-3 py-2 text-white">
              Tambah Varian
            </button>
          </form>

          {options.rows.filter((o) => o.component_id === c.id).map((o) => (
            <div key={o.id} className="flex items-center justify-between border-t pt-2">
              <span>{o.material_name} — {o.variant_name}</span>
              <form action={toggleComponentOption}>
                <input type="hidden" name="optionId" value={o.id} />
                <button className="text-sm underline">
                  {o.is_active ? "Nonaktifkan" : "Aktifkan"}
                </button>
              </form>
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
