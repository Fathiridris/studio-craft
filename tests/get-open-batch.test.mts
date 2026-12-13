import { describe, expect, it, vi, beforeEach } from "vitest";

// Mock lib/db: Pool sungguhan TIDAK pernah dibuat, jadi test tidak
// menyentuh database lokal maupun Neon (pola yang sama dengan
// tests/expire-orders.test.mts).
const queryMock = vi.fn();
vi.mock("../lib/db", () => ({
  pool: { query: (...args: unknown[]) => queryMock(...args) },
}));

// customer-auth memakai next/headers (cookies) yang tidak tersedia di
// environment test node — di-mock agar modul actions bisa diimpor.
const getCustomerMock = vi.fn();
vi.mock("../lib/customer-auth", () => ({
  getCustomer: (...args: unknown[]) => getCustomerMock(...args),
}));

// Import setelah mock terpasang.
const { getOpenBatch } = await import("../lib/queries");
const { createOrderAction } = await import("../app/actions");

const UUID_A = "11111111-1111-1111-1111-111111111111";
const UUID_B = "22222222-2222-2222-2222-222222222222";
const UUID_C = "33333333-3333-3333-3333-333333333333";

const validInput = {
  productId: UUID_A,
  sizeId: UUID_B,
  beadIds: [UUID_C],
  customerName: "Tes Pelanggan",
  customerPhone: "081234567890",
  customerNote: "",
  paymentMethod: "qris" as const,
};

describe("getOpenBatch (Always Open Preorder)", () => {
  beforeEach(() => {
    queryMock.mockReset();
    getCustomerMock.mockReset();
  });

  it("SQL tidak lagi memfilter jendela waktu open_at/close_at", async () => {
    queryMock.mockResolvedValue({ rows: [] });
    await getOpenBatch();
    expect(queryMock).toHaveBeenCalledTimes(1);
    const sql = queryMock.mock.calls[0][0] as string;
    expect(sql).toContain("status = 'open'");
    expect(sql).not.toContain("BETWEEN");
    expect(sql).not.toContain("now()");
    expect(sql).not.toContain("open_at");
  });

  it("batch open tetap tersedia meskipun close_at sudah lewat", async () => {
    // Tanggal close_at di masa lalu: dengan SQL tanpa filter waktu,
    // baris ini tetap dikembalikan sebagai batch tersedia.
    const pastClose = new Date(Date.now() - 24 * 60 * 60 * 1000);
    queryMock.mockResolvedValue({
      rows: [
        {
          id: UUID_A,
          name: "Batch Lewat",
          close_at: pastClose,
          estimated_ready_at: "2026-01-01",
        },
      ],
    });
    const batch = await getOpenBatch();
    expect(batch).not.toBeNull();
    expect(batch?.id).toBe(UUID_A);
    expect(batch?.name).toBe("Batch Lewat");
    expect(batch?.closeAt).toBe(pastClose.toISOString());
  });

  it("batch draft/closed tidak tersedia (query hanya mengambil status open)", async () => {
    // Database dengan batch draft/closed tidak menghasilkan baris,
    // karena SQL memfilter status = 'open'.
    queryMock.mockResolvedValue({ rows: [] });
    const batch = await getOpenBatch();
    expect(batch).toBeNull();
  });
});

describe("createOrderAction — guard batch Always Open Preorder", () => {
  beforeEach(() => {
    queryMock.mockReset();
    getCustomerMock.mockReset();
  });

  it("menolak pesanan saat tidak ada batch open (batch draft)", async () => {
    queryMock.mockResolvedValue({ rows: [] });
    const res = await createOrderAction(validInput);
    expect(res).toEqual({
      ok: false,
      message: "Pre-order belum dibuka atau sudah ditutup.",
    });
    // Tidak ada query transaksi yang dijalankan ke database.
    expect(queryMock).toHaveBeenCalledTimes(1);
  });

  it("melanjutkan alur pesanan saat batch open tersedia, tanpa cek tanggal", async () => {
    queryMock.mockResolvedValue({
      rows: [
        {
          id: UUID_A,
          name: "Batch Selalu Buka",
          close_at: new Date(Date.now() - 24 * 60 * 60 * 1000),
          estimated_ready_at: null,
        },
      ],
    });
    getCustomerMock.mockResolvedValue(null);
    const res = await createOrderAction(validInput);
    // Guard batch lolos; alur berhenti di cek login (bukan di batch).
    expect(res).toEqual({
      ok: false,
      message: "Silakan login terlebih dahulu untuk melanjutkan pemesanan.",
    });
  });

  it("validasi input dasar tetap berjalan sebelum pemeriksaan batch", async () => {
    const res = await createOrderAction({ ...validInput, beadIds: [] });
    expect(res).toEqual({ ok: false, message: "Data rangkaian tidak valid." });
    expect(queryMock).not.toHaveBeenCalled();
  });
});
