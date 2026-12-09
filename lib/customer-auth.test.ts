import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "./customer-auth";

// hashPassword/verifyPassword tidak menyentuh database maupun cookies,
// jadi bisa diuji langsung tanpa koneksi.
describe("hash & verify password customer", () => {
  it("verifikasi benar untuk password asli", async () => {
    const stored = await hashPassword("rahasia-123");
    expect(await verifyPassword("rahasia-123", stored)).toBe(true);
  });

  it("menolak password salah", async () => {
    const stored = await hashPassword("rahasia-123");
    expect(await verifyPassword("salah", stored)).toBe(false);
  });

  it("salt acak: hash dua kali menghasilkan nilai berbeda", async () => {
    const a = await hashPassword("rahasia-123");
    const b = await hashPassword("rahasia-123");
    expect(a).not.toBe(b);
    expect(await verifyPassword("rahasia-123", a)).toBe(true);
    expect(await verifyPassword("rahasia-123", b)).toBe(true);
  });

  it("menolak format stored yang rusak tanpa melempar error", async () => {
    expect(await verifyPassword("x", "bukan-hash")).toBe(false);
    expect(await verifyPassword("x", "md5$aa$bb")).toBe(false);
    expect(await verifyPassword("x", "")).toBe(false);
  });

  it("mengikuti format scrypt$salt$hash", async () => {
    const stored = await hashPassword("rahasia-123");
    const [alg, salt, hash] = stored.split("$");
    expect(alg).toBe("scrypt");
    expect(salt).toMatch(/^[0-9a-f]{32}$/);
    expect(hash).toMatch(/^[0-9a-f]{128}$/);
  });
});
