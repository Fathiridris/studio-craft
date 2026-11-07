import pg from "pg";
import crypto from "crypto";

const [email, password, name = "Admin"] = process.argv.slice(2);
if (!email || !password) {
  console.log('Pakai: node --env-file=.env.local scripts/create-admin.mjs email password "Nama"');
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