// Varian netral dari scripts/set-admin-password.mjs.
// Perbedaan perilaku:
// - Hanya mengubah kolom password_hash pada tabel admins.
// - Tidak menyentuh email, full_name, role, maupun is_active.
// - UPDATE dijalankan dalam transaksi eksplisit: BEGIN sebelum UPDATE,
//   COMMIT hanya jika hasilnya tepat satu baris, selain itu ROLLBACK.
//   Error apa pun saat transaksi terbuka juga memicu ROLLBACK, dan
//   pesan "tidak ada perubahan" hanya dicetak setelah ROLLBACK sukses.
// - Password diminta tersembunyi lewat scripts/prompt-password.mjs,
//   tidak pernah lewat argumen CLI, dan tidak pernah dicetak ke
//   terminal maupun log (hash-nya juga tidak).
// - Proses berhenti dengan aman jika akun tidak ditemukan atau hasil
//   UPDATE bukan tepat satu baris.
import pg from "pg";
import crypto from "crypto";
import { readHiddenPassword } from "./prompt-password.mjs";

const email = process.argv[2];
if (!email) {
  console.log("Pakai: node --env-file=<file-env> scripts/set-admin-password-neutral.mjs <email-admin>");
  console.log("Contoh file-env: .env.local (lokal) atau .env.prod-temp (production).");
  console.log("Password akan diminta tersembunyi setelah target database diperiksa.");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL belum di-set. Jalankan dengan --env-file=<file-env>.");
  process.exit(1);
}

// Pra-pemeriksaan target: tampilkan host, port, dan nama database saja
// (bukan kredensial) supaya operator bisa memastikan arah koneksi sebelum
// mengetik password.
const u = new URL(process.env.DATABASE_URL);
console.log("Target DB :", `${u.hostname}${u.port ? ":" + u.port : ""}${u.pathname}`);
console.log("SSL       :", u.searchParams.get("sslmode") ?? "tidak disebutkan");

// Format hash identik dengan app/admin/lib.ts (hashPassword) dan
// scripts/create-admin.mjs: "scrypt$<salt hex>$<hash hex>".
// verifyPassword memakai salt sebagai string hex secara langsung,
// jadi jangan ubah format.
function hashNewPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

async function main() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  // Penanda transaksi: hanya true setelah BEGIN dan false kembali setelah
  // COMMIT/ROLLBACK. Dipakai untuk memastikan ROLLBACK selalu dicoba saat
  // error terjadi di tengah transaksi.
  let txOpen = false;
  try {
    const found = await client.query(
      "SELECT email FROM admins WHERE lower(email) = $1",
      [email.toLowerCase()]
    );
    if (found.rowCount !== 1) {
      console.error(
        "Email tidak ditemukan atau tidak unik di tabel admins. Proses dihentikan (belum ada transaksi, tidak ada perubahan)."
      );
      return 1;
    }

    const password = await readHiddenPassword("Password baru (tidak terlihat saat diketik): ");
    if (password.length < 8) {
      console.error("Password minimal 8 karakter. Tidak ada perubahan.");
      return 1;
    }

    await client.query("BEGIN");
    txOpen = true;

    const r = await client.query(
      `UPDATE admins
          SET password_hash = $1
        WHERE lower(email) = $2
        RETURNING email`,
      [hashNewPassword(password), email.toLowerCase()]
    );
    if (r.rowCount !== 1) {
      await client.query("ROLLBACK");
      txOpen = false;
      console.error(
        "UPDATE tidak menyentuh tepat satu baris. Transaksi di-rollback, tidak ada perubahan tersimpan."
      );
      return 1;
    }

    await client.query("COMMIT");
    txOpen = false;
    console.log("Password diperbarui untuk:", r.rows[0].email);
    return 0;
  } catch (e) {
    if (txOpen) {
      try {
        await client.query("ROLLBACK");
        txOpen = false;
        console.error("Terjadi error, transaksi di-rollback.");
      } catch (rbErr) {
        // Jangan menimpa error asli; cukup laporkan bahwa ROLLBACK gagal.
        console.error("ROLLBACK gagal:", rbErr.code ?? rbErr.message);
      }
    }
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

try {
  process.exitCode = await main();
} catch (e) {
  console.error("Gagal:", e.code ?? e.message);
  process.exitCode = 1;
}
