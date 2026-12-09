// Simpan/ambil draft rangkaian builder.
// Pakai localStorage (bukan sessionStorage) supaya draft tetap ada
// meskipun tab browser ditutup dan dibuka lagi.
export const BUILDER_DRAFT_KEY = "builder_draft";

export type BuilderDraft = {
  productId: string;
  sizeId: string;
  beadIds: string[];
};

export function saveBuilderDraft(draft: BuilderDraft): void {
  try {
    localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Kuota penuh atau storage diblokir: draft boleh gagal disimpan.
  }
}

export function loadBuilderDraft(): BuilderDraft | null {
  try {
    const raw = localStorage.getItem(BUILDER_DRAFT_KEY);
    if (!raw) return null;
    localStorage.removeItem(BUILDER_DRAFT_KEY);
    const d = JSON.parse(raw) as Partial<BuilderDraft> | null;
    if (
      d &&
      typeof d.productId === "string" &&
      typeof d.sizeId === "string" &&
      Array.isArray(d.beadIds) &&
      d.beadIds.every((id) => typeof id === "string") &&
      d.beadIds.length <= 100
    ) {
      return { productId: d.productId, sizeId: d.sizeId, beadIds: d.beadIds };
    }
  } catch {
    // JSON rusak atau storage tidak tersedia: anggap tidak ada draft.
  }
  return null;
}
