// Aturan custom gelang sesuai desain: komposisi bawaan + maksimal 2 item tambahan.
export const MAX_EXTRA_ITEMS = 2;
export const MAX_CHARMS = 2;

// Perkiraan lebar (mm) dipakai selama width_mm varian belum diisi di admin.
const FALLBACK_WIDTH_MM: Record<string, number> = {
  manik_centre: 14,
  manik_npc_1: 9,
  manik_npc_2: 4,
  charm: 10,
};

export function itemWidthMm(componentKey: string, widthMm: number | string | null) {
  return Number(widthMm) || FALLBACK_WIDTH_MM[componentKey] || 9;
}

export function maxForComponent(
  componentKey: string,
  defaultQuantity: number,
  maxSelected: number
) {
  const limit =
    componentKey === "charm" ? MAX_CHARMS : defaultQuantity + MAX_EXTRA_ITEMS;
  return maxSelected > 0 ? Math.min(maxSelected, limit) : limit;
}

const RANK: Record<string, number> = { manik_centre: 0, manik_npc_1: 1, manik_npc_2: 2 };
const GAP = 2;
const CHARM_OFFSET = 0.6;

/**
 * Posisi awal: mengisi tengah depan (bawah lingkaran) dulu, lalu bergantian
 * kiri dan kanan. Mengembalikan sudut (radian, sumbu SVG) sesuai urutan input.
 */
export function frontAngles(
  items: { componentKey: string; widthPx: number }[],
  radius: number
): number[] {
  const angles = new Array<number>(items.length);
  const front = Math.PI / 2;
  // Charm menggantung mengapit bagian depan, seperti pita dan bintang di desain.
  let charms = 0;
  items.forEach((item, index) => {
    if (item.componentKey !== "charm") return;
    angles[index] = front + (charms++ % 2 === 0 ? CHARM_OFFSET : -CHARM_OFFSET);
  });

  const order = items
    .map((item, index) => ({ ...item, index }))
    .filter((item) => item.componentKey !== "charm")
    .sort((a, b) => (RANK[a.componentKey] ?? 3) - (RANK[b.componentKey] ?? 3));

  let left = 0;
  let right = 0;

  order.forEach((item, position) => {
    const span = (item.widthPx + GAP) / radius;

    if (position === 0) {
      angles[item.index] = front;
      left = right = span / 2;
    } else if (position % 2 === 1) {
      angles[item.index] = front + left + span / 2;
      left += span;
    } else {
      angles[item.index] = front - right - span / 2;
      right += span;
    }
  });

  return angles;
}

// Geometri tali dasar (piksel pada gambar asli 1536x1024): pusat dan jari-jari
// garis tengah tali, supaya manik jatuh tepat di atas gambar.
export const CORD_CANVAS = { width: 1536, height: 1024 };

export const CORD_GEOMETRY: Record<
  string,
  { cx: number; cy: number; rx: number; ry: number }
> = {
  "/images/materials/gelang/tali-pink.png": { cx: 766, cy: 502, rx: 415, ry: 391 },
  "/images/materials/gelang/tali-hijau.png": { cx: 771, cy: 502, rx: 443, ry: 418 },
  "/images/materials/gelang/tali-cokelat.png": { cx: 772, cy: 506, rx: 432, ry: 390 },
};
