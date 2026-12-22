
import Link from "next/link";
import { pool, requireAdmin } from "../../lib";
import { addPieceStock, addCordStock, updateCordLength } from "../stock-action";

export default async function MaterialStockPage() {
  await requireAdmin();

  const { rows: variants } = await pool.query(`
    SELECT v.id, v.variant_name, v.stock_qty, m.name AS material_name,
           m.inventory_mode
    FROM material_variants v
    JOIN materials m ON m.id = v.material_id
    WHERE v.is_active = true
    ORDER BY m.name, v.variant_name
  `);

  const { rows: units } = await pool.query(`
    SELECT u.id, u.initial_length_cm, u.remaining_length_cm,
           v.variant_name, m.name AS material_name
    FROM material_stock_units u
    JOIN material_variants v ON v.id = u.variant_id
    JOIN materials m ON m.id = v.material_id
    WHERE u.status = 'available'
    ORDER BY m.name, v.variant_name
  `);

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <Link href="/admin/material" className="text-sm underline">
        ← Kembali ke Material
      </Link>

      <h1 className="text-2xl font-bold">Manajemen Stok Bahan</h1>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Stok Varian</h2>

        {variants.map((v) => (
          <div key={v.id} className="rounded border p-4">
            <p className="font-medium">{v.material_name} — {v.variant_name}</p>

            {v.inventory_mode === "piece" ? (
              <>
                <p>Stok: {v.stock_qty} pcs</p>
                <form action={addPieceStock} className="mt-2 flex gap-2">
                  <input type="hidden" name="variantId" value={v.id} />
                  <input name="quantity" type="number" min="1" required
                    placeholder="Jumlah tambahan" className="rounded border p-2" />
                  <button className="rounded bg-black px-3 py-2 text-white">
                    Tambah
                  </button>
                </form>
              </>
            ) : (
              <form action={addCordStock} className="mt-2 flex flex-wrap gap-2">
                <input type="hidden" name="variantId" value={v.id} />
                <input name="quantity" type="number" min="1" required
                  placeholder="Jumlah unit" className="rounded border p-2" />
                <input name="lengthCm" type="number" min="1" required
                  placeholder="Panjang per unit (cm)" className="rounded border p-2" />
                <button className="rounded bg-black px-3 py-2 text-white">
                  Tambah Tali
                </button>
              </form>
            )}
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Sisa Panjang Tali</h2>

        {units.length === 0 && <p>Belum ada unit tali tersedia.</p>}

        {units.map((u) => (
          <form key={u.id} action={updateCordLength}
            className="flex flex-wrap items-center gap-2 rounded border p-3">
            <input type="hidden" name="stockUnitId" value={u.id} />
            <span className="min-w-48">
              {u.material_name} — {u.variant_name}
            </span>
            <span className="text-sm text-gray-500">
              Awal: {u.initial_length_cm} cm
            </span>
            <input name="remainingLengthCm" type="number" min="0"
              max={u.initial_length_cm} defaultValue={u.remaining_length_cm}
              required className="w-28 rounded border p-2" />
            <span>cm</span>
            <button className="rounded bg-black px-3 py-2 text-white">
              Simpan
            </button>
          </form>
        ))}
      </section>
    </main>
  );
}
