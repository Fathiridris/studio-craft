"use server";

import { redirect } from "next/navigation";
import { pool } from "@/lib/db";
import {
  createSession,
  destroySession,
  hashPassword,
  verifyPassword,
  consumePasswordResetToken,
  invalidateCustomerSessions,
  recordPasswordResetRequest,
} from "@/lib/customer-auth";
import { isSafeRedirect } from "@/lib/safe-redirect";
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
  const redirectTo = String(formData.get("redirectTo") ?? "/akun");

  const { rows } = await pool.query(
    "SELECT id, password_hash FROM customers WHERE lower(email) = $1",
    [email]
  );
  const row = rows[0];
  const ok = row ? await verifyPassword(password, row.password_hash) : false;
  if (!row || !ok) return { error: "Email atau password salah." };

  await createSession(row.id);
  const safePath = isSafeRedirect(redirectTo) ? redirectTo : "/akun";
  redirect(safePath);
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

// Pengajuan reset password dari halaman publik /lupa-password.
// Hanya MENCATAT permintaan — link reset dibuat admin lewat dashboard
// dan dikirim manual ke email customer. Respons selalu generik (redirect
// sama untuk semua kasus) agar keberadaan email tidak bisa ditebak.
export async function requestPasswordResetAction(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "");
  await recordPasswordResetRequest(email).catch(() => null);
  redirect("/lupa-password?sent=1");
}

// Pasang password baru memakai token dari tautan penjual.
export async function resetPasswordAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8 || password.length > 100) {
    return { error: "Password harus 8-100 karakter." };
  }
  if (password !== confirm) {
    return { error: "Konfirmasi password tidak sama." };
  }

  const customerId = await consumePasswordResetToken(token);
  if (!customerId) {
    return { error: "Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan baru ke penjual." };
  }

  // Sesi lama di perangkat mana pun dibatalkan sebelum password diganti.
  await invalidateCustomerSessions(customerId);

  await pool.query("UPDATE customers SET password_hash = $1 WHERE id = $2", [
    await hashPassword(password),
    customerId,
  ]);
  redirect("/masuk?reset=1");
}
