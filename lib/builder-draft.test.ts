import { describe, it, expect, beforeEach } from "vitest";
import { saveBuilderDraft, loadBuilderDraft, BUILDER_DRAFT_KEY } from "./builder-draft";

// Stub localStorage ala browser untuk lingkungan Node.
function stubStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    clear: () => void map.clear(),
  };
}

beforeEach(() => {
  (globalThis as Record<string, unknown>).localStorage = stubStorage();
});

const draft = { productId: "p1", sizeId: "s1", beadIds: ["b1", "b2"] };

describe("builder draft (localStorage)", () => {
  it("menyimpan dan memuat draft", () => {
    saveBuilderDraft(draft);
    expect(loadBuilderDraft()).toEqual(draft);
  });

  it("menghapus draft setelah dimuat (sekali pakai)", () => {
    saveBuilderDraft(draft);
    loadBuilderDraft();
    expect(loadBuilderDraft()).toBeNull();
  });

  it("mengembalikan null saat tidak ada draft", () => {
    expect(loadBuilderDraft()).toBeNull();
  });

  it("mengembalikan null dan tidak melempar saat JSON rusak", () => {
    localStorage.setItem(BUILDER_DRAFT_KEY, "{bukan json");
    expect(loadBuilderDraft()).toBeNull();
  });

  it("menolak draft dengan struktur tidak valid", () => {
    localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify({ productId: 1, sizeId: "s" }));
    expect(loadBuilderDraft()).toBeNull();
  });

  it("menolak draft dengan beadIds bukan string", () => {
    localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify({ ...draft, beadIds: [1, 2] }));
    expect(loadBuilderDraft()).toBeNull();
  });

  it("menolak draft dengan lebih dari 100 manik", () => {
    localStorage.setItem(
      BUILDER_DRAFT_KEY,
      JSON.stringify({ ...draft, beadIds: Array(101).fill("b") })
    );
    expect(loadBuilderDraft()).toBeNull();
  });

  it("menyimpan draft 100 manik", () => {
    const full = { ...draft, beadIds: Array(100).fill("b") };
    saveBuilderDraft(full);
    expect(loadBuilderDraft()).toEqual(full);
  });
});
