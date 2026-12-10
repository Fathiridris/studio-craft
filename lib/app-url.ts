// Alamat utama aplikasi untuk link absolut (mis. link reset password).
// Sumber kebenarannya adalah environment variable server-side APP_URL,
// bukan Host header: dashboard bisa diakses lewat Cloudflare Tunnel,
// localhost, atau domain production, dan Host header tidak boleh
// dipercaya sebagai pengganti URL production.
//
// - Development: boleh fallback ke http://localhost:3000.
// - Production: APP_URL wajib ada dan valid (https production / https
//   tunnel saat pengujian). Jika tidak, pembuatan link reset ditolak.

export type AppBaseUrlResult =
  | { ok: true; baseUrl: string }
  | { ok: false; reason: "missing" | "invalid" | "localhost_in_production" };

export function resolveAppBaseUrl(
  envValue: string | undefined,
  nodeEnv: string | undefined
): AppBaseUrlResult {
  const isProduction = nodeEnv === "production";
  const raw = envValue?.trim();

  if (!raw) {
    if (!isProduction) return { ok: true, baseUrl: "http://localhost:3000" };
    return { ok: false, reason: "missing" };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, reason: "invalid" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, reason: "invalid" };
  }

  // Production tidak boleh menunjuk localhost, bahkan lewat APP_URL eksplisit.
  if (isProduction && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
    return { ok: false, reason: "localhost_in_production" };
  }

  // Normalisasi: buang trailing slash supaya tidak ada double slash
  // saat digabung dengan path seperti /reset-password?token=...
  const pathname = parsed.pathname.replace(/\/+$/, "");
  return { ok: true, baseUrl: `${parsed.protocol}//${parsed.host}${pathname}` };
}

export function appBaseUrlErrorText(reason: Exclude<AppBaseUrlResult, { ok: true }>["reason"]) {
  switch (reason) {
    case "missing":
      return "Environment variable server-side APP_URL belum dikonfigurasi. Set APP_URL ke alamat aplikasi yang sedang aktif (misalnya URL HTTPS tunnel Cloudflare saat pengujian) lalu muat ulang halaman ini.";
    case "invalid":
      return "Environment variable server-side APP_URL tidak valid. Gunakan URL lengkap dengan protokol, misalnya https://domain-studio-craft.";
    case "localhost_in_production":
      return "Environment variable server-side APP_URL menunjuk ke localhost, padahal aplikasi berjalan di production. Set APP_URL ke domain production Studio Craft.";
  }
}
