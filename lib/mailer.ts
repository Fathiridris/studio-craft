// Pengiriman email untuk reset password self-service.
//
// Provider: Resend HTTP API (tanpa dependency baru — cukup fetch).
// Konfigurasi via environment variable:
//   RESEND_API_KEY — API key dari dashboard Resend
//   MAIL_FROM      — alamat pengirim terverifikasi, contoh "Studio Craft <no-reply@domainkamu.com>"
//
// Jika belum dikonfigurasi, sendPasswordResetEmail mengembalikan
// sent: false — pemanggil wajib menampilkan pesan yang jujur, bukan
// pura-pura berhasil. Token/link TIDAK PERNAH dicatat ke log.

export type MailResult = { sent: boolean; reason?: "not_configured" | "send_failed" };

export function isMailerConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

export async function sendPasswordResetEmail(to: string, resetUrl: string, expiresAt: Date): Promise<MailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!apiKey || !from) return { sent: false, reason: "not_configured" };

  const expiresLabel = expiresAt.toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to,
      subject: "Reset password Studio Craft",
      text: [
        "Kami menerima permintaan reset password untuk akun kamu.",
        "",
        `Buka tautan berikut untuk membuat password baru (berlaku 30 menit, sekali pakai):`,
        resetUrl,
        "",
        `Tautan kedaluwarsa pada: ${expiresLabel}.`,
        "Jika kamu tidak meminta reset ini, abaikan email ini — password kamu tidak berubah.",
      ].join("\n"),
    }),
  });

  if (!res.ok) return { sent: false, reason: "send_failed" };
  return { sent: true };
}
