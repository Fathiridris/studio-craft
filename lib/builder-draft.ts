
export const BUILDER_DRAFT_KEY = "builder_draft";

export type BuilderDraftItem = {
  componentId: string;
  variantId: string;
  lengthCm?: number | null;
};

export type BuilderDraft = {
  productId: string;
  sizeId: string;
  items: BuilderDraftItem[];
};

export function saveBuilderDraft(draft: BuilderDraft): void {
  try {
    localStorage.setItem(BUILDER_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Draft boleh gagal disimpan jika storage tidak tersedia.
  }
}

export function loadBuilderDraft(): BuilderDraft | null {
  try {
    const raw = localStorage.getItem(BUILDER_DRAFT_KEY);
    if (!raw) return null;

    const d = JSON.parse(raw) as Partial<BuilderDraft> | null;

    if (
      !d ||
      typeof d.productId !== "string" ||
      typeof d.sizeId !== "string" ||
      !Array.isArray(d.items) ||
      d.items.length === 0 ||
      d.items.length > 100 ||
      !d.items.every(
        (item) =>
          item &&
          typeof item.componentId === "string" &&
          typeof item.variantId === "string" &&
          (item.lengthCm == null ||
            (typeof item.lengthCm === "number" &&
              Number.isFinite(item.lengthCm) &&
              item.lengthCm > 0))
      )
    ) {
      return null;
    }

    localStorage.removeItem(BUILDER_DRAFT_KEY);

    return {
      productId: d.productId,
      sizeId: d.sizeId,
      items: d.items,
    };
  } catch {
    return null;
  }
}
