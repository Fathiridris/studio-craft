import { describe, expect, it } from "vitest";
import { buildResetRequestEmail, readSmtpConfig, type SmtpConfigResult } from "./email";

// Test hanya menyentuh fungsi murni (validasi config dan builder email).
// Pengiriman SMTP sungguhan tidak pernah dijalankan di test.

const completeEnv = {
  SMTP_HOST: "smtp.gmail.com",
  SMTP_PORT: "465",
  SMTP_USER: "adminstudiocraft@gmail.com",
  SMTP_PASS: "dummy-app-password",
  ADMIN_NOTIFY_EMAIL: "adminstudiocraft@gmail.com",
};

function expectInvalid(r: SmtpConfigResult): string {
  expect(r.ok).toBe(false);
  if (r.ok) throw new Error("expected not ok");
  return r.reason;
}

describe("readSmtpConfig", () => {
  it("menerima konfigurasi lengkap dan valid", () => {
    const r = readSmtpConfig(completeEnv);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.config.host).toBe("smtp.gmail.com");
      expect(r.config.port).toBe(465);
      // Password tidak ikut diekspos di luar field config.
      expect(Object.keys(r.config)).not.toContain("reason");
    }
  });

  it("menolak jika ada variabel yang kosong (not_configured)", () => {
    expect(expectInvalid(readSmtpConfig({ ...completeEnv, SMTP_PASS: undefined }))).toBe(
      "not_configured"
    );
    expect(expectInvalid(readSmtpConfig({}))).toBe("not_configured");
  });

  it("menolak port non-numerik atau di luar jangkauan (invalid)", () => {
    expect(expectInvalid(readSmtpConfig({ ...completeEnv, SMTP_PORT: "empat" }))).toBe("invalid");
    expect(expectInvalid(readSmtpConfig({ ...completeEnv, SMTP_PORT: "99999" }))).toBe("invalid");
    expect(expectInvalid(readSmtpConfig({ ...completeEnv, SMTP_PORT: "0" }))).toBe("invalid");
  });

  it("menolak alamat email yang tidak valid (invalid)", () => {
    expect(
      expectInvalid(readSmtpConfig({ ...completeEnv, ADMIN_NOTIFY_EMAIL: "bukan-email" }))
    ).toBe("invalid");
    expect(expectInvalid(readSmtpConfig({ ...completeEnv, SMTP_USER: "bukan-email" }))).toBe(
      "invalid"
    );
  });
});

describe("buildResetRequestEmail", () => {
  const at = new Date("2025-01-15T03:04:05Z");
  const email = buildResetRequestEmail("pelanggan@example.com", at);

  it("memuat email pelanggan dan waktu permintaan", () => {
    expect(email.subject).toContain("pelanggan@example.com");
    expect(email.text).toContain("pelanggan@example.com");
    expect(email.text).toContain(at.toISOString());
    expect(email.html).toContain("pelanggan@example.com");
  });

  it("berisi instruksi memproses lewat dashboard admin", () => {
    expect(email.text).toContain("dashboard admin");
    expect(email.text).toContain("Permintaan Reset Password");
  });

  it("tidak pernah memuat token, password, atau link reset", () => {
    const all = `${email.subject}\n${email.text}\n${email.html}`.toLowerCase();
    expect(all).not.toContain("token=");
    expect(all).not.toContain("http://");
    expect(all).not.toContain("https://");
    expect(all).not.toContain("password baru");
  });

  it("meng-escape karakter berbahaya di html", () => {
    const msg = buildResetRequestEmail("<script>alert(1)</script>@example.com", at);
    expect(msg.html).not.toContain("<script>");
    expect(msg.html).toContain("&lt;script&gt;");
  });
});
