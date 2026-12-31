
import Link from "next/link";
import { pool, requireAdmin } from "../lib";
import { updateBeadStock } from "./stock-action";

type BeadStock = {
  id: string;
  name: string;
  category_name: string;
  stock_qty: number;
};

export default async function AdminStockPage() {
  await requireAdmin();

  const { rows } = await pool.query(
    `SELECT
       mv.id,
       CONCAT(m.name, ' - ', mv.variant_name) AS name,
       COALESCE(category.category_name, 'Tanpa kategori') AS category_name,
       mv.stock_qty
     FROM material_variants mv
     JOIN materials m ON m.id = mv.material_id
     LEFT JOIN LATERAL (
       SELECT mc.name AS category_name
       FROM material_category_map mcm
       JOIN material_categories mc ON mc.id = mcm.category_id
       WHERE mcm.material_id = m.id
       ORDER BY mc.sort_order, mc.name
       LIMIT 1
     ) category ON true
     WHERE m.inventory_mode = 'piece'
     ORDER BY category.category_name, m.name, mv.variant_name`
  );

  const beads = rows as BeadStock[];

  return (
    <main className="min-h-screen bg-[#f4f1eb] px-4 py-6 text-[#302d28] md:px-8 md:py-10">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-[#987653]">
              Studio Craft / Inventory
            </p>
            <h1 className="text-3xl font-semibold tracking-tight">
              Manajemen Stok
            </h1>
            <p className="mt-2 text-sm text-[#716c63]">
              Pantau dan sesuaikan persediaan manik-manik.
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
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dedbd3] px-5 py-4">
            <div>
              <h2 className="font-medium">Persediaan Manik</h2>
              <p className="mt-1 text-xs text-[#716c63]">
                {beads.length} jenis manik terdaftar
              </p>
            </div>
          </div>

          {beads.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-[#716c63]">
              Belum ada data manik-manik.
            </p>
          ) : (
            <div className="divide-y divide-[#dedbd3]">
              {beads.map((bead) => (
                <article
                  key={bead.id}
                  className="grid gap-5 px-5 py-5 lg:grid-cols-[1fr_auto]"
                >
                  <div className="space-y-2">
                    <div>
                      <h3 className="font-medium">{bead.name}</h3>
                      <p className="mt-1 text-sm text-[#716c63]">
                        {bead.category_name}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`text-lg font-semibold ${
                          bead.stock_qty === 0
                            ? "text-red-700"
                            : bead.stock_qty <= 5
                              ? "text-amber-700"
                              : "text-[#526b50]"
                        }`}
                      >
                        {bead.stock_qty}
                      </span>
                      <span className="text-sm text-[#716c63]">pcs tersedia</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-[#716c63]">
                        Tambah / Kurangi
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <form action={updateBeadStock} className="flex gap-1.5">
                          <input type="hidden" name="beadId" value={bead.id} />
                          <input type="hidden" name="mode" value="add" />
                          <input
                            type="number"
                            name="qty"
                            min="1"
                            defaultValue="1"
                            required
                            aria-label={`Jumlah penambahan stok ${bead.name}`}
                            className="w-16 border border-[#dedbd3] bg-white px-2 py-2 text-sm outline-none focus:border-[#987653]"
                          />
                          <button className="bg-[#526b50] px-4 py-2 text-sm text-white transition hover:bg-[#40563e]">
                            +
                          </button>
                        </form>

                        <form action={updateBeadStock} className="flex gap-1.5">
                          <input type="hidden" name="beadId" value={bead.id} />
                          <input type="hidden" name="mode" value="subtract" />
                          <input
                            type="number"
                            name="qty"
                            min="1"
                            max={bead.stock_qty}
                            defaultValue="1"
                            required
                            aria-label={`Jumlah pengurangan stok ${bead.name}`}
                            className="w-16 border border-[#dedbd3] bg-white px-2 py-2 text-sm outline-none focus:border-[#987653]"
                          />
                          <button className="border border-[#dedbd3] px-4 py-2 text-sm transition hover:bg-[#eeebe4]">
                            −
                          </button>
                        </form>
                      </div>
                    </div>

                    <form action={updateBeadStock} className="space-y-2">
                      <p className="text-xs font-medium text-[#716c63]">
                        Atur jumlah langsung
                      </p>
                      <div className="flex gap-1.5">
                        <input type="hidden" name="beadId" value={bead.id} />
                        <input type="hidden" name="mode" value="set" />
                        <input
                          type="number"
                          name="qty"
                          min="0"
                          defaultValue={bead.stock_qty}
                          required
                          aria-label={`Atur stok ${bead.name}`}
                          className="w-20 border border-[#dedbd3] bg-white px-2 py-2 text-sm outline-none focus:border-[#987653]"
                        />
                        <button className="border border-[#dedbd3] bg-[#eeebe4] px-3 py-2 text-sm transition hover:bg-[#e3ded4]">
                          Simpan
                        </button>
                      </div>
                    </form>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
