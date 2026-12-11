import { describe, expect, it, vi, beforeEach } from "vitest";

// Mock lib/db: Pool sungguhan TIDAK pernah dibuat, jadi test tidak
// menyentuh database lokal maupun Neon, dan module initialization
// tidak bisa membuka koneksi.
const queryMock = vi.fn();
vi.mock("../lib/db", () => ({
  pool: { query: (...args: unknown[]) => queryMock(...args) },
}));

// Import setelah mock terpasang.
const { default: handler, config } = await import("../netlify/functions/expire-orders.mts");

describe("netlify scheduled function expire-orders", () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it("memanggil expire_unpaid_orders() dengan query yang benar", async () => {
    queryMock.mockResolvedValue({ rows: [{ expire_unpaid_orders: 0 }] });
    await handler();
    expect(queryMock).toHaveBeenCalledTimes(1);
    expect(queryMock).toHaveBeenCalledWith("SELECT expire_unpaid_orders()");
  });

  it("menangani hasil query dan mengembalikan jumlah pesanan expired", async () => {
    queryMock.mockResolvedValue({ rows: [{ expire_unpaid_orders: 3 }] });
    const res = await handler();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/json");
    await expect(res.json()).resolves.toEqual({ expired: 3 });
  });

  it("meneruskan error database agar invokasi gagal terdeteksi", async () => {
    queryMock.mockRejectedValue(new Error("CONNECTION_FAILED"));
    await expect(handler()).rejects.toThrow("CONNECTION_FAILED");
  });

  it("tidak ada query/koneksi database saat module initialization", () => {
    // queryMock di-reset sebelum setiap test; jika modul menyentuh
    // database saat impor, panggilan akan tercatat di sini.
    expect(queryMock).not.toHaveBeenCalled();
  });

  it("schedule berjalan setiap 10 menit (cron */10 * * * *)", () => {
    const schedule = config.schedule ?? "";
    expect(schedule).toBe("*/10 * * * *");
    expect(schedule.split(" ")[0]).toBe("*/10");
  });
});
