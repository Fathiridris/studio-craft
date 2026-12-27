
import { describe, it, expect, beforeEach } from "vitest";
import {
  saveBuilderDraft,
  loadBuilderDraft,
  BUILDER_DRAFT_KEY,
} from "./builder-draft";

function stubStorage() {
  const map = new Map<string, string>();

  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    clear: () => void map.clear(),
  };
}

beforeEach(() => {
  (globalThis as Record<string, unknown>).localStorage = stubStorage();
});

const draft = {
  productId: "p1",
  sizeId: "s1",
  items: [
    { componentId: "c1", variantId: "v1" },
    { componentId: "c1", variantId: "v2" },
  ],
};

describe("builder draft (localStorage)", () => {
  it("menyimpan dan memuat draft", () => {
    saveBuilderDraft(draft);
    expect(loadBuilderDraft()).toEqual(draft);
  });

  it("menghapus draft setelah dimuat", () => {
    saveBuilderDraft(draft);
    loadBuilderDraft();
    expect(loadBuilderDraft()).toBeNull();
  });

  it("mengembalikan null saat tidak ada draft", () => {
    expect(loadBuilderDraft()).toBeNull();
  });

  it("mengembalikan null saat JSON rusak", () => {
    localStorage.setItem(BUILDER_DRAFT_KEY, "{bukan json");
    expect(loadBuilderDraft()).toBeNull();
  });

  it("menolak draft dengan struktur tidak valid", () => {
    localStorage.setItem(
      BUILDER_DRAFT_KEY,
      JSON.stringify({ productId: 1, sizeId: "s1", items: [] })
    );

    expect(loadBuilderDraft()).toBeNull();
  });

  it("menolak item dengan componentId atau variantId bukan string", () => {
    localStorage.setItem(
      BUILDER_DRAFT_KEY,
      JSON.stringify({
        ...draft,
        items: [{ componentId: 123, variantId: "v1" }],
      })
    );

    expect(loadBuilderDraft()).toBeNull();
  });

  it("menolak draft dengan lebih dari 100 item", () => {
    localStorage.setItem(
      BUILDER_DRAFT_KEY,
      JSON.stringify({
        ...draft,
        items: Array(101).fill({
          componentId: "c1",
          variantId: "v1",
        }),
      })
    );

    expect(loadBuilderDraft()).toBeNull();
  });

  it("menyimpan draft dengan 100 item", () => {
    const full = {
      ...draft,
      items: Array(100).fill({
        componentId: "c1",
        variantId: "v1",
      }),
    };

    saveBuilderDraft(full);
    expect(loadBuilderDraft()).toEqual(full);
  });
});
