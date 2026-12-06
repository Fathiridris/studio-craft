import pg from "pg";
import crypto from "crypto";
import { readHiddenPassword } from "./prompt-password.mjs";

const [email, name = "Admin"] = process.argv.slice(2);
if (!email) {
  console.log('Pakai: node --env-file=.env.local scripts/create-admin.mjs email "Nama"');
  console.log("Password akan diminta tersembunyi setelah perintah dijalankan (tidak lewat argumen).");
  process.exit(1);
}
const password = await readHiddenPassword("Password admin (tidak terlihat saat diketik): ");
if (password.length < 8) {
  console.error("Password minimal 8 karakter.");
  process.exit(1);
}
const salt = crypto.randomBytes(16).toString("hex");
const hash = crypto.scryptSync(password, salt, 64).toString("hex");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
await pool.query(
  "INSERT INTO admins (id, email, full_name, password_hash, role, is_active) VALUES (gen_random_uuid(), $1, $2, $3, 'admin', true)",
  [email.toLowerCase(), name, `scrypt$${salt}$${hash}`]
);
console.log("Admin dibuat:", email);
await pool.end();
