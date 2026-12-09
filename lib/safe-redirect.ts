// Redirect setelah login hanya boleh ke path internal yang diizinkan.
// Tolak: URL eksternal, protocol-relative (//host), backslash, dan path tak dikenal.
export function isSafeRedirect(path: string): boolean {
  if (!path || path.length > 200) return false;
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\") || path.includes("\\")) return false;
  const [pathname] = path.split("?");
  const allowedExact = new Set(["/", "/akun", "/builder", "/pesanan"]);
  return (
    allowedExact.has(pathname) ||
    pathname.startsWith("/pesanan/") ||
    pathname.startsWith("/builder")
  );
}
