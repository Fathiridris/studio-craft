import { describe, it, expect } from "vitest";
import { resolveAppBaseUrl, appBaseUrlErrorText } from "./app-url";

// Base URL link reset hanya boleh dari APP_URL. Fallback localhost hanya
// di development; production wajib APP_URL valid (ditolak jika tidak).

describe("resolveAppBaseUrl", () => {
  it("development tanpa APP_URL: fallback localhost:3000", () => {
    expect(resolveAppBaseUrl(undefined, "development")).toEqual({
      ok: true,
      baseUrl: "http://localhost:3000",
    });
    expect(resolveAppBaseUrl("   ", "development")).toEqual({
      ok: true,
      baseUrl: "http://localhost:3000",
    });
  });

  it("production tanpa APP_URL: ditolak dengan reason missing", () => {
    expect(resolveAppBaseUrl(undefined, "production")).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("APP_URL valid: dipakai apa adanya", () => {
    expect(resolveAppBaseUrl("https://domain-studio-craft", "production")).toEqual({
      ok: true,
      baseUrl: "https://domain-studio-craft",
    });
  });

  it("URL tunnel Cloudflare HTTPS: dipakai di production", () => {
    expect(
      resolveAppBaseUrl("https://tunnel-cf.trycloudflare.com", "production")
    ).toEqual({ ok: true, baseUrl: "https://tunnel-cf.trycloudflare.com" });
  });

  it("trailing slash dibuang agar tidak ada double slash", () => {
    expect(resolveAppBaseUrl("https://domain-studio-craft/", "production")).toEqual({
      ok: true,
      baseUrl: "https://domain-studio-craft",
    });
    expect(resolveAppBaseUrl("https://domain-studio-craft///", "production")).toEqual({
      ok: true,
      baseUrl: "https://domain-studio-craft",
    });
    expect(resolveAppBaseUrl("http://localhost:3000/", "development")).toEqual({
      ok: true,
      baseUrl: "http://localhost:3000",
    });
  });

  it("production dengan APP_URL localhost: ditolak", () => {
    expect(resolveAppBaseUrl("http://localhost:3000", "production")).toEqual({
      ok: false,
      reason: "localhost_in_production",
    });
    expect(resolveAppBaseUrl("https://127.0.0.1:3000", "production")).toEqual({
      ok: false,
      reason: "localhost_in_production",
    });
  });

  it("bukan URL atau bukan protokol http/https: ditolak", () => {
    expect(resolveAppBaseUrl("domain-studio-craft", "production")).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(resolveAppBaseUrl("ftp://domain-studio-craft", "production")).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("setiap reason punya teks error yang jelas", () => {
    for (const reason of ["missing", "invalid", "localhost_in_production"] as const) {
      expect(appBaseUrlErrorText(reason)).toContain("APP_URL");
    }
  });
});
