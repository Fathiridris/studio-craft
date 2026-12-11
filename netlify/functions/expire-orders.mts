import type { Config } from "@netlify/functions";
import { pool } from "../../lib/db";

// Netlify Scheduled Function — pengganti Windows Task Scheduler lokal.
// Hanya PEMANGGIL fungsi database expire_unpaid_orders() (schema.sql,
// diperbarui migration 003): fungsi tersebut sendiri yang menangani
// pemilihan pesanan, guard paid_at IS NULL, pengembalian stok, dan log
// status, memakai FOR UPDATE SKIP LOCKED sehingga aman terhadap
// invokasi yang tumpang tindih. Logika expiry tidak ditulis ulang di sini.
//
// Database diakses lewat Pool bersama lib/db.ts (DATABASE_URL dari
// environment Netlify). pg.Pool tidak membuka koneksi saat dibuat, jadi
// impor modul ini tidak menyentuh database — koneksi baru terjadi saat
// handler dijalankan oleh scheduler.
//
// Error database dibiarkan menyebar: invokasi ditandai gagal oleh Netlify
// dan pesannya terlihat di log fungsi. Connection string dan data customer
// tidak pernah dicetak ke log.

export default async function expireOrdersHandler() {
  const { rows } = await pool.query<{ expire_unpaid_orders: number }>(
    "SELECT expire_unpaid_orders()"
  );
  return new Response(
    JSON.stringify({ expired: Number(rows[0].expire_unpaid_orders) }),
    { headers: { "Content-Type": "application/json" } }
  );
};

export const config: Config = {
  // Setiap 10 menit. Scheduled Functions hanya berjalan otomatis pada
  // published deployment; di Deploy Preview gunakan "Run now" di dashboard.
  schedule: "*/10 * * * *",
};
