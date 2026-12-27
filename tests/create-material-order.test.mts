
import { describe, expect, it, vi, beforeEach } from "vitest";

const queryMock = vi.fn();
const getCustomerMock = vi.fn();
const redirectMock = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});

vi.mock("../lib/db", () => ({
  pool: { query: (...args: unknown[]) => queryMock(...args) },
}));

vi.mock("../lib/customer-auth", () => ({
  getCustomer: (...args: unknown[]) => getCustomerMock(...args),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => redirectMock(path),
}));

const { createMaterialOrderAction } = await import("../app/actions");

const UUID_A = "11111111-1111-1111-1111-111111111111";
const UUID_B = "22222222-2222-2222-2222-222222222222";
const UUID_C = "33333333-3333-3333-3333-333333333333";

const validInput = {
  productId: UUID_A,
  sizeId: UUID_B,
  items: [
    {
      componentId: UUID_C,
      variantId: UUID_A,
      quantity: 1,
    },
  ],
  customerName: "Tes Pelanggan",
  customerPhone: "081234567890",
  customerNote: "",
  paymentMethod: "qris" as const,
};

describe("createMaterialOrderAction", () => {
  beforeEach(() => {
    queryMock.mockReset();
    getCustomerMock.mockReset();
    redirectMock.mockClear();
  });

  it("menolak data komponen yang tidak valid", async () => {
    const result = await createMaterialOrderAction({
      ...validInput,
      items: [],
    });

    expect(result).toEqual({
      ok: false,
      message: "Data bahan atau komponen tidak valid.",
    });

    expect(queryMock).not.toHaveBeenCalled();
  });

  it("menolak quantity yang bukan bilangan bulat positif", async () => {
    const result = await createMaterialOrderAction({
      ...validInput,
      items: [{ ...validInput.items[0], quantity: 0 }],
    });

    expect(result).toEqual({
      ok: false,
      message: "Data bahan atau komponen tidak valid.",
    });

    expect(queryMock).not.toHaveBeenCalled();
  });

  it("menolak metode pembayaran yang tidak valid", async () => {
    const result = await createMaterialOrderAction({
      ...validInput,
      paymentMethod: "transfer" as "cash",
    });

    expect(result).toEqual({
      ok: false,
      message: "Pilih metode pembayaran.",
    });

    expect(queryMock).not.toHaveBeenCalled();
  });

  it("menolak nama pelanggan yang terlalu pendek", async () => {
    const result = await createMaterialOrderAction({
      ...validInput,
      customerName: "A",
    });

    expect(result).toEqual({
      ok: false,
      message: "Nama harus 2-60 karakter.",
    });
  });

  it("menolak nomor WhatsApp yang tidak valid", async () => {
    const result = await createMaterialOrderAction({
      ...validInput,
      customerPhone: "12345",
    });

    expect(result).toEqual({
      ok: false,
      message: "Nomor WhatsApp tidak valid, contoh: 081234567890",
    });
  });

  it("menolak pesanan jika tidak ada batch open", async () => {
    queryMock.mockResolvedValue({ rows: [] });

    const result = await createMaterialOrderAction(validInput);

    expect(result).toEqual({
      ok: false,
      message: "Pre-order belum dibuka atau sudah ditutup.",
    });

    expect(queryMock).toHaveBeenCalledTimes(1);
  });

  it("meminta pelanggan login sebelum membuat pesanan", async () => {
    queryMock.mockResolvedValue({
      rows: [
        {
          id: UUID_A,
          name: "Batch Test",
          close_at: new Date("2027-01-01T00:00:00.000Z"),
          estimated_ready_at: null,
        },
      ],
    });

    getCustomerMock.mockResolvedValue(null);

    const result = await createMaterialOrderAction(validInput);

    expect(result).toEqual({
      ok: false,
      message: "Silakan login terlebih dahulu untuk melanjutkan pemesanan.",
    });

    expect(queryMock).toHaveBeenCalledTimes(1);
  });


  it("membuat pesanan material dan mengarahkan ke halaman pesanan", async () => {
    queryMock
      .mockResolvedValueOnce({
        rows: [
          {
            id: UUID_A,
            name: "Batch Test",
            close_at: new Date("2027-01-01T00:00:00.000Z"),
            estimated_ready_at: null,
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [{ created_order_code: "SC-123456" }],
      });

    getCustomerMock.mockResolvedValue({ id: UUID_B });

    await expect(
      createMaterialOrderAction(validInput)
    ).rejects.toThrow("NEXT_REDIRECT:/pesanan/SC-123456");

    expect(queryMock).toHaveBeenCalledTimes(2);

    const createCall = queryMock.mock.calls[1];
    const args = createCall[1] as unknown[];

    const payload = JSON.parse(args[8] as string);

    expect(payload).toEqual([
      {
        component_id: UUID_C,
        variant_id: UUID_A,
        quantity: 1,
        length_cm: null,
        is_automatic: false,
      },
    ]);

    expect(args).toEqual([
      UUID_A,
      UUID_A,
      UUID_B,
      1,
      "Tes Pelanggan",
      "081234567890",
      null,
      "qris",
      JSON.stringify(payload),
      UUID_B,
    ]);
  });
});
