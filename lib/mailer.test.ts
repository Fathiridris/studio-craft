import { describe, it, expect, afterEach } from "vitest";
import { isMailerConfigured, sendPasswordResetEmail } from "./mailer";

// Mailer tidak boleh mengirim apa pun saat belum dikonfigurasi, dan
// tidak boleh melempar error — pemanggil yang memutuskan pesan ke user.
describe("mailer tanpa konfigurasi", () => {
  const saved: Record<string, string | undefined> = {};
  afterEach(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  function clearEnv() {
    for (const k of ["RESEND_API_KEY", "MAIL_FROM"]) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
  }

  it("isMailerConfigured false tanpa RESEND_API_KEY/MAIL_FROM", () => {
    clearEnv();
    expect(isMailerConfigured()).toBe(false);
  });

  it("sendPasswordResetEmail jujur gagal (tidak pura-pura terkirim)", async () => {
    clearEnv();
    const res = await sendPasswordResetEmail(
      "customer@example.com",
      "https://contoh.test/reset-password?token=rahasia",
      new Date()
    );
    expect(res).toEqual({ sent: false, reason: "not_configured" });
  });
});
