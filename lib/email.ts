// ---------------------------------------------------------------------
// Abstraksi pengiriman email (Gmail SMTP via Nodemailer).
//
// Saat ini hanya dipakai untuk notifikasi permintaan reset password
// customer ke admin. Aturan keamanan modul ini:
// - Email notifikasi TIDAK PERNAH memuat token, password, atau link
//   reset. Link reset hanya dibuat admin lewat dashboard dan dikirim
//   manual ke customer.
// - Email dikirim HANYA ke ADMIN_NOTIFY_EMAIL (tujuan tunggal).
// - Nilai environment variables tidak pernah dicetak ke log; error
//   hanya dilaporkan lewat kode error / pesan singkat.
// - Kegagalan pengiriman tidak pernah melempar exception ke pemanggil:
//   database tetap sumber kebenaran, permintaan tetap tampil di
//   dashboard admin walau email gagal.
// ---------------------------------------------------------------------
import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SmtpConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
  notifyEmail: string;
};

export type SmtpConfigResult =
  | { ok: true; config: SmtpConfig }
  | { ok: false; reason: "not_configured" | "invalid" };

// Validasi konfigurasi SMTP dari environment. Dipanggil per pengiriman
// (bukan saat modul diimpor) supaya build/test tidak menuntut env ada.
// Nilai env tidak pernah dimasukkan ke hasil log — hanya alasan tingkat
// tinggi ("not_configured" / "invalid").
export function readSmtpConfig(
  env: Record<string, string | undefined> = process.env
): SmtpConfigResult {
  const host = env.SMTP_HOST?.trim() ?? "";
  const portRaw = env.SMTP_PORT?.trim() ?? "";
  const user = env.SMTP_USER?.trim() ?? "";
  const pass = env.SMTP_PASS ?? "";
  const notifyEmail = env.ADMIN_NOTIFY_EMAIL?.trim() ?? "";

  if (!host || !portRaw || !user || !pass || !notifyEmail) {
    return { ok: false, reason: "not_configured" };
  }

  const port = Number(portRaw);
  if (!/^\d+$/.test(portRaw) || !Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, reason: "invalid" };
  }
  if (!EMAIL_RE.test(user) || !EMAIL_RE.test(notifyEmail)) {
    return { ok: false, reason: "invalid" };
  }

  return { ok: true, config: { host, port, user, pass, notifyEmail } };
}

// Transporter di-cache per proses. Kunci memakai host:port:user (bukan
// password) agar perubahan password env tetap terbaca saat proses baru.
let cached: { key: string; transporter: Transporter } | null = null;

function getTransporter(config: SmtpConfig): Transporter {
  const key = `${config.host}:${config.port}:${config.user}`;
  if (cached?.key === key) return cached.transporter;

  // Batas waktu ketat supaya pengiriman tidak menggantung: koneksi,
  // greeting, dan socket masing-masing maksimal 8 detik. Port 465
  // (SMTPS) memakai secure TLS sejak awal; port lain pakai STARTTLS.
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 8000,
  });
  cached = { key, transporter };
  return transporter;
}

export type ResetRequestEmail = { subject: string; text: string; html: string };

// Isi notifikasi: email pelanggan, waktu permintaan, dan instruksi
// pemrosesan lewat dashboard admin. Sengaja TIDAK ada token, password,
// link reset, maupun URL eksternal.
export function buildResetRequestEmail(
  customerEmail: string,
  requestedAt: Date
): ResetRequestEmail {
  const local = requestedAt.toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
  const iso = requestedAt.toISOString();

  const subject = `Permintaan reset password akun pelanggan (${customerEmail})`;
  const text = [
    "Ada permintaan reset password akun pelanggan baru.",
    "",
    `Email pelanggan : ${customerEmail}`,
    `Waktu permintaan: ${local} (WIB) / ${iso}`,
    "",
    "Cara memproses:",
    "1. Masuk ke dashboard admin.",
    "2. Buka bagian \u201cPermintaan Reset Password\u201d.",
    "3. Klik \u201cBuat Link Reset\u201d untuk email tersebut.",
    "4. Kirimkan link reset ke email pelanggan (link berlaku 30 menit).",
    "",
    "Email ini tidak memuat token atau link reset — link hanya dibuat",
    "lewat dashboard admin saat Anda memproses permintaan.",
  ].join("\n");

  const html = [
    "<p>Ada permintaan reset password akun pelanggan baru.</p>",
    `<p><b>Email pelanggan:</b> ${escapeHtml(customerEmail)}<br>`,
    `<b>Waktu permintaan:</b> ${escapeHtml(local)} (WIB) / ${escapeHtml(iso)}</p>`,
    "<p>Cara memproses:</p>",
    "<ol>",
    "<li>Masuk ke dashboard admin.</li>",
    "<li>Buka bagian \u201cPermintaan Reset Password\u201d.</li>",
    "<li>Klik \u201cBuat Link Reset\u201d untuk email tersebut.</li>",
    "<li>Kirimkan link reset ke email pelanggan (link berlaku 30 menit).</li>",
    "</ol>",
    "<p><small>Email ini tidak memuat token atau link reset — link hanya",
    "dibuat lewat dashboard admin saat Anda memproses permintaan.</small></p>",
  ].join("");

  return { subject, text, html };
}

function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export type SendResult = { sent: true } | { sent: false; reason: string };

// Kirim notifikasi permintaan reset ke ADMIN_NOTIFY_EMAIL. Tidak pernah
// melempar exception; kegagalan dicatat ke log tanpa nilai rahasia.
export async function sendAdminPasswordResetNotification(
  customerEmail: string,
  requestedAt: Date = new Date()
): Promise<SendResult> {
  // Test tidak pernah mengirim email sungguhan: vitest menjalankan
  // NODE_ENV=test dan vitest.setup.ts memuat .env.local, jadi tanpa
  // guard ini test alur reset akan mencoba koneksi SMTP nyata.
  if (process.env.NODE_ENV === "test") {
    return { sent: false, reason: "disabled_in_test" };
  }

  const cfg = readSmtpConfig();
  if (!cfg.ok) {
    // Tanpa mencetak nilai env apa pun.
    console.warn(
      `[email] notifikasi reset password dilewati: konfigurasi SMTP ${cfg.reason}`
    );
    return { sent: false, reason: cfg.reason };
  }

  try {
    const transporter = getTransporter(cfg.config);
    const message = buildResetRequestEmail(customerEmail, requestedAt);
    await transporter.sendMail({
      from: cfg.config.user,
      to: cfg.config.notifyEmail,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    return { sent: true };
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    // Hanya kode error / pesan singkat; nilai kredensial tidak pernah
    // masuk log.
    console.error(
      "[email] gagal mengirim notifikasi reset password:",
      err.code ?? err.message
    );
    return { sent: false, reason: "send_failed" };
  }
}
