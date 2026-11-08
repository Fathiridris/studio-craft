"use server";

import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/customer-auth";
import type { FormState } from "@/lib/types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^(\+?62|0)8[1-9][0-9]{6,11}$/;

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").replace(/[\s-]/g, "");
  const password = String(formData.get("password") ?? "");

  if (name.length < 2 || name.length > 60) return { error: "Nama harus 2-60 karakter." };
  if (!EMAIL.test(email) || email.length > 120) return { error: "Email tidak valid." };
  if (phone && !PHONE.test(phone)) return { error: "Nomor WhatsApp tidak valid. Contoh: 081234567890." };
  if (password.length < 8 || password.length > 100) return { error: "Password minimal 8 karakter." };

  const hash = await hashPassword(password);
  const { rows } = await pool.query(
    `INSERT INTO customers (email, full_name, phone, password_hash)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [email, name, phone || null, hash]
  );
  if (!rows[0]) return { error: "Email ini sudah terdaftar. Silakan masuk." };

  await createSession(rows[0].id);
  redirect("/akun");
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  const { rows } = await pool.query(
    "SELECT id, password_hash FROM customers WHERE lower(email) = $1",
    [email]
  );
  const row = rows[0];
  const ok = row ? await verifyPassword(password, row.password_hash) : false;
  if (!row || !ok) return { error: "Email atau password salah." };

  await createSession(row.id);
  redirect("/akun");
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}
