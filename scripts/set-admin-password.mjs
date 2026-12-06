import pg from "pg";
import crypto from "crypto";
import { readHiddenPassword } from "./prompt-password.mjs";

const [email, name] = process.argv.slice(2);
if (!email) {
  console.log("Pakai: node --env-file=.env.local scripts/set-admin-password.mjs email \"Nama\"");
  console.log("Password akan diminta tersembunyi setelah perintah dijalankan (tidak lewat argumen).");
  process.exit(1);
}
const password = await readHiddenPassword("Password baru (tidak terlihat saat diketik): ");
if (password.length < 8) {
  console.error("Password minimal 8 karakter.");
  process.exit(1);
}
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(password, salt, 64).toString("hex");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const r = await pool.query(
  `UPDATE admins
      SET password_hash = $1, is_active = true, full_name = COALESCE($2, full_name)
    WHERE lower(email) = $3
    RETURNING email`,
  [`scrypt$${salt}$${hash}`, name || null, email.toLowerCase()]
);
console.log(r.rowCount ? "Password diperbarui: " + r.rows[0].email : "Email tidak ditemukan di tabel admins");
await pool.end();
