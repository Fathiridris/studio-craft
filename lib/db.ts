import { Pool } from "pg";

// Satu Pool PostgreSQL bersama untuk seluruh aplikasi (customer + admin).
// Di-cache di globalThis supaya hot-reload dev dan invokasi serverless yang
// hangat tidak membuat Pool berulang. Cocok untuk Netlify + Neon: gunakan
// connection string pooled (host -pooler) di DATABASE_URL.
const globalForPg = globalThis as unknown as { pgPool?: Pool };

export const pool =
  globalForPg.pgPool ?? (globalForPg.pgPool = new Pool({ connectionString: process.env.DATABASE_URL }));