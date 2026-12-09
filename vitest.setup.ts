// Memuat .env.local sebelum test dijalankan supaya test yang menyentuh
// database (lib/db) mendapat DATABASE_URL. Vitest tidak memuat .env otomatis.
import { readFileSync } from "node:fs";

try {
  const raw = readFileSync(new URL("./.env.local", import.meta.url), "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
} catch {
  // .env.local tidak ada — test database akan dilewati/digagalkan oleh dirinya sendiri.
}
