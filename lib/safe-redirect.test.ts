import { describe, it, expect } from "vitest";
import { isSafeRedirect } from "./safe-redirect";

describe("isSafeRedirect", () => {
  const valid: string[] = [
    "/akun",
    "/builder",
    "/pesanan",
    "/pesanan/SC-7K3Q9X",
    "/builder?x=1",
    "/",
  ];
  it.each(valid)("menerima path internal: %s", (p) => {
    expect(isSafeRedirect(p)).toBe(true);
  });

  const invalid: [string, string][] = [
    ["https://evil.com", "URL eksternal https"],
    ["http://evil.com", "URL eksternal http"],
    ["//evil.com", "protocol-relative URL"],
    ["/\\evil.com", "backslash setelah slash"],
    ["/a\\b", "backslash di tengah"],
    ["javascript:alert(1)", "skema javascript"],
    ["/admin", "path tak diizinkan"],
    ["/masuk", "path tak diizinkan (masuk)"],
    ["akun", "bukan path absolut"],
    ["", "string kosong"],
    ["/" + "a".repeat(201), "melebihi 200 karakter"],
  ];
  it.each(invalid)("menolak %s (%s)", (p) => {
    expect(isSafeRedirect(p)).toBe(false);
  });
});
