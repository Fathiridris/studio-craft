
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
    `SELECT b.id, b.name,
            COALESCE(c.name, 'Tanpa kategori') AS category_name,
            b.stock_qty
     FROM beads b
     LEFT JOIN bead_categories c ON c.id = b.category_id
     ORDER BY c.name, b.name`
  );

  const beads = rows as BeadStock[];

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
  <div>
    <h1 className="text-2xl font-semibold">Manajemen Stok</h1>
    <p className="text-sm text-gray-500">
      Kelola persediaan manik-manik Studio Craft.
    </p>
  </div>

  <a
    href="/admin"
    className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50">
    ← Dashboard Admin
    </a>
      </header>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr>
              <th className="p-3">Manik</th>
              <th className="p-3">Kategori</th>
              <th className="p-3">Stok</th>
              <th className="p-3">Tambah / Kurangi</th>
              <th className="p-3">Atur langsung</th>
            </tr>
          </thead>

          <tbody className="divide-y">
            {beads.map((bead) => (
              <tr key={bead.id}>
                <td className="p-3 font-medium">{bead.name}</td>
                <td className="p-3">{bead.category_name}</td>

                <td className="p-3">
                  <span
                    className={
                      bead.stock_qty === 0
                        ? "font-semibold text-red-600"
                        : bead.stock_qty <= 5
                        ? "font-semibold text-amber-600"
                        : "font-semibold text-green-600"
                    }
                  >
                    {bead.stock_qty} pcs
                  </span>
                </td>

                <td className="p-3">
                  <div className="flex flex-wrap gap-2">
                    <form action={updateBeadStock} className="flex gap-1">
                      <input type="hidden" name="beadId" value={bead.id} />
                      <input type="hidden" name="mode" value="add" />
                      <input
                        type="number"
                        name="qty"
                        min="1"
                        defaultValue="1"
                        required
                        className="w-16 rounded border px-2 py-1"
                      />
                      <button className="rounded bg-green-600 px-3 py-1 text-white">
                        +
                      </button>
                    </form>

                    <form action={updateBeadStock} className="flex gap-1">
                      <input type="hidden" name="beadId" value={bead.id} />
                      <input type="hidden" name="mode" value="subtract" />
                      <input
                        type="number"
                        name="qty"
                        min="1"
                        defaultValue="1"
                        required
                        className="w-16 rounded border px-2 py-1"
                      />
                      <button className="rounded bg-red-600 px-3 py-1 text-white">
                        -
                      </button>
                    </form>
                  </div>
                </td>

                <td className="p-3">
                  <form
                    action={updateBeadStock}
                    className="flex items-center gap-2"
                  >
                    <input type="hidden" name="beadId" value={bead.id} />
                    <input type="hidden" name="mode" value="set" />
                    <input
                      type="number"
                      name="qty"
                      min="0"
                      defaultValue={bead.stock_qty}
                      required
                      className="w-20 rounded border px-2 py-1"
                    />
                    <button className="rounded border px-3 py-1 hover:bg-gray-100">
                      Simpan
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {beads.length === 0 && (
          <p className="p-6 text-center text-gray-500">
            Belum ada data manik-manik.
          </p>
        )}
      </div>
    </main>
  );
}
