import { describe, expect, it } from "vitest";
import {
  frontAngles,
  isCombination,
  itemWidthMm,
  maxForComponent,
  smallBeadAngle,
} from "./builder-rules";

describe("aturan custom gelang", () => {
  it("charm maksimal 2, manik bawaan + 2", () => {
    expect(maxForComponent("charm", 2, 7)).toBe(2);
    expect(maxForComponent("manik_npc_2", 3, 8)).toBe(5);
    expect(maxForComponent("manik_centre", 1, 1)).toBe(1);
  });

  it("memakai width_mm varian bila ada", () => {
    expect(itemWidthMm("charm", "18.00")).toBe(18);
    expect(itemWidthMm("manik_npc_2", null)).toBe(4);
  });

  it("mengisi tengah depan dulu lalu kiri dan kanan", () => {
    const [small, centre, mid] = frontAngles(
      [
        { componentKey: "manik_npc_2", widthPx: 16 },
        { componentKey: "manik_centre", widthPx: 60 },
        { componentKey: "manik_npc_1", widthPx: 40 },
      ],
      100
    );
    expect(centre).toBe(Math.PI / 2);
    expect(mid).toBeGreaterThan(centre);
    expect(small).toBeLessThan(centre);
  });
});

describe("bagian depan gelang", () => {
  it("manik kecil terbagi 3 di kiri dan 3 di kanan", () => {
    const angles = Array.from({ length: 6 }, (_, i) => smallBeadAngle(i));
    expect(angles.filter((a) => a > Math.PI / 2)).toHaveLength(3);
    expect(angles.filter((a) => a < Math.PI / 2)).toHaveLength(3);
  });

  it("mengenali tali kombinasi", () => {
    expect(isCombination("/images/materials/gelang/kombinasi-05.png")).toBe(true);
    expect(isCombination(null)).toBe(false);
  });
});
