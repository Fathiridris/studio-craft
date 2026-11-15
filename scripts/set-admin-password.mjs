import pg from "pg";
import crypto from "crypto";

const [email, password, name] = process.argv.slice(2);
if (!email || !password) {
  console.log('Pakai: node --env-file=.env.local scripts/set-admin-password.mjs fathiridriskasyafani2gmail.com studiocrafthebat "Nizar"');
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