
"use client";

import { useEffect, useMemo, useState } from "react";
import type { Bead, BuilderData, SizeOption } from "@/lib/types";
import { loadBuilderDraft } from "@/lib/builder-draft";
import CheckoutPanel from "./CheckoutPanel";

const rupiah = (n: number) => "Rp " + new Intl.NumberFormat("id-ID").format(n);

type AddResult = "ok" | "stock" | "capacity";

function canAdd(
  currentIds: string[],
  bead: Bead,
  size: SizeOption,
  beadMap: Map<string, Bead>
): AddResult {
  const used = currentIds.filter((id) => id === bead.id).length;

  if (used >= bead.stockQty) return "stock";
  if (size.maxBeads != null && currentIds.length >= size.maxBeads) return "capacity";

  if (size.lengthMm != null) {
    const width = currentIds.reduce(
      (sum, id) => sum + (beadMap.get(id)?.widthMm ?? 0),
      0
    );

    if (width + bead.widthMm > size.lengthMm) return "capacity";
  }

  return "ok";
}

function makePath(rx: number, ry: number, cx: number, cy: number) {
  const steps = 720;
  const points: { x: number; y: number; len: number }[] = [];
  let len = 0;

  for (let i = 0; i <= steps; i++) {
    const angle = -Math.PI / 2 + (i / steps) * Math.PI * 2;
    const x = cx + rx * Math.cos(angle);
    const y = cy + ry * Math.sin(angle);

    if (i > 0) {
      len += Math.hypot(x - points[i - 1].x, y - points[i - 1].y);
    }

    points.push({ x, y, len });
  }

  function at(distance: number) {
    const target = Math.min(Math.max(distance, 0), len);

    for (let i = 1; i < points.length; i++) {
      if (points[i].len >= target) {
        const start = points[i - 1];
        const end = points[i];
        const t =
          end.len === start.len
            ? 0
            : (target - start.len) / (end.len - start.len);

        return {
          x: start.x + (end.x - start.x) * t,
          y: start.y + (end.y - start.y) * t,
        };
      }
    }

    return {
      x: points[points.length - 1].x,
      y: points[points.length - 1].y,
    };
  }

  return { total: len, at };
}

function textColor(hex: string | null) {
  if (!hex) return "#000000";

  const color = hex.replace("#", "");
  const r = parseInt(color.slice(0, 2), 16);
  const g = parseInt(color.slice(2, 4), 16);
  const b = parseInt(color.slice(4, 6), 16);

  return (r * 299 + g * 587 + b * 114) / 1000 > 150
    ? "#000000"
    : "#ffffff";
}

const buttonStyle = (active = false) =>
  `border px-4 py-2 text-sm transition-colors ${
    active
      ? "border-[#302d28] bg-[#302d28] text-[#f7f5f0]"
      : "border-[#d8d3c9] bg-transparent text-[#302d28] hover:border-[#302d28]"
  }`;

const sectionStyle = "border border-[#dedbd3] bg-[#fbfaf7] p-5 sm:p-6";

export default function Builder({
  data,
  isLoggedIn,
}: {
  data: BuilderData;
  isLoggedIn: boolean;
}) {
  const { products, categories, beads } = data;

  const beadMap = useMemo(
    () => new Map(beads.map((bead) => [bead.id, bead])),
    [beads]
  );

  const maxBeadWidth = useMemo(
    () => (beads.length ? Math.max(...beads.map((bead) => bead.widthMm)) : 8),
    [beads]
  );

  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [sizeIds, setSizeIds] = useState<Record<string, string>>({});
  const [designs, setDesigns] = useState<Record<string, string[]>>({});
  const [category, setCategory] = useState("all");
  const [nameInput, setNameInput] = useState("");
  const [notice, setNotice] = useState("");
  const [draftLoaded, setDraftLoaded] = useState(false);


  useEffect(() => {
    if (draftLoaded) return;

    const timer = setTimeout(() => {
      const draft = loadBuilderDraft();

      if (draft) {
        const { productId: draftProductId, sizeId, beadIds } = draft;
        const selectedProduct = products.find((p) => p.id === draftProductId);
        const sizeExists = selectedProduct?.sizes.some((s) => s.id === sizeId);
        const beadsExist = beadIds.every((id) => beadMap.has(id));

        if (selectedProduct && sizeExists && beadsExist) {
          setProductId(draftProductId);
          setSizeIds((prev) => ({ ...prev, [draftProductId]: sizeId }));
          setDesigns((prev) => ({ ...prev, [draftProductId]: beadIds }));
          setNotice("Rangkaian sebelumnya berhasil dipulihkan");
        }
      }

      setDraftLoaded(true);
    }, 0);

    return () => clearTimeout(timer);
  }, [products, beadMap, draftLoaded]);

  const product = products.find((p) => p.id === productId);

  if (!product) return <p>Belum ada produk</p>;

  const size =
    product.sizes.find((s) => s.id === sizeIds[product.id]) ??
    product.sizes[0];

  if (!size) return <p>Produk ini belum punya pilihan ukuran</p>;

  const design = designs[product.id] ?? [];

  const setDesign = (ids: string[]) =>
    setDesigns((prev) => ({ ...prev, [product.id]: ids }));

  function add(bead: Bead) {
    const result = canAdd(design, bead, size, beadMap);

    if (result !== "ok") {
      setNotice(
        result === "stock"
          ? `${bead.name} sudah habis untuk rangkaian ini`
          : "Rangkaian sudah penuh untuk ukuran ini"
      );
      return;
    }

    setNotice("");
    setDesign([...design, bead.id]);
  }

  function removeAt(index: number) {
    setDesign(design.filter((_, i) => i !== index));
    setNotice("");
  }

  function undo() {
    setDesign(design.slice(0, -1));
    setNotice("");
  }

  function reset() {
    setDesign([]);
    setNotice("");
  }

  function changeSize(next: SizeOption) {
    if (!product) return;

    setSizeIds((prev) => ({ ...prev, [product.id]: next.id }));

    let kept: string[] = [];

    for (const id of design) {
      const bead = beadMap.get(id);
      if (!bead) continue;
      if (canAdd(kept, bead, next, beadMap) !== "ok") break;

      kept = [...kept, id];
    }

    setNotice(
      kept.length < design.length
        ? `Ukuran lebih kecil: ${design.length - kept.length} manik dilepas`
        : ""
    );

    setDesign(kept);
  }

  function buildName() {
    const letters = nameInput.toUpperCase().replace(/[^A-Z]/g, "");

    if (!letters) {
      setNotice("Masukkan nama dengan huruf A-Z");
      return;
    }

    const letterBeads = new Map(
      beads
        .filter((bead) => bead.labelChar)
        .map((bead) => [bead.labelChar as string, bead])
    );

    let built = [...design];
    let skipped = 0;

    for (const letter of letters) {
      const bead = letterBeads.get(letter);

      if (!bead || canAdd(built, bead, size, beadMap) !== "ok") {
        skipped++;
        continue;
      }

      built = [...built, bead.id];
    }

    setDesign(built);

    setNotice(
      skipped
        ? `${skipped} huruf tidak bisa ditambahkan karena stok atau kapasitas`
        : "Huruf berhasil ditambahkan"
    );
  }

  const usedCount = new Map<string, number>();

  design.forEach((id) => {
    usedCount.set(id, (usedCount.get(id) ?? 0) + 1);
  });

  const totalWidth = design.reduce(
    (sum, id) => sum + (beadMap.get(id)?.widthMm ?? 0),
    0
  );

  const beadsTotal = design.reduce(
    (sum, id) => sum + (beadMap.get(id)?.price ?? 0),
    0
  );

  const totalPrice = product.basePrice + size.priceAdjustment + beadsTotal;

  const capacityText =
    size.lengthMm != null
      ? `${(totalWidth / 10).toFixed(1)} / ${size.lengthMm / 10} cm`
      : `${design.length} / ${size.maxBeads ?? 0} manik`;

  const isOval = product.layout === "vertical_loop";
  const path = makePath(isOval ? 70 : 140, 140, 200, isOval ? 230 : 200);

  const MAX_PX_PER_MM = 6;
  const capacityMm = size.lengthMm ?? (size.maxBeads ?? 10) * maxBeadWidth;
  const rawPxPerMm = path.total / capacityMm;
  const pxPerMm = isOval
    ? Math.min(rawPxPerMm, MAX_PX_PER_MM)
    : rawPxPerMm;

  const placed = design.map((id, index) => {
    const bead = beadMap.get(id);
    if (!bead) return null;

    const width = bead.widthMm * pxPerMm;
    const offset = design.slice(0, index).reduce(
      (sum, previousId) =>
        sum + (beadMap.get(previousId)?.widthMm ?? 0) * pxPerMm,
      0
    );

    const position = path.at(offset + width / 2);

    return {
      bead,
      x: position.x,
      y: position.y,
      r: (width / 2) * 0.92,
    };
  });

  const filtered = beads.filter(
    (bead) => category === "all" || bead.categoryId === category
  );

  return (
    <div className="space-y-8">
      <header className="border-b border-[#dedbd3] pb-6">
        <p className="mb-3 text-xs font-medium uppercase tracking-[0.2em] text-[#987653]">
          studio craft
        </p>
        <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">
          Rangkai sesukamu
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[#716c63]">
          Pilih produk, tentukan ukuran, lalu susun manik sesuai keinginanmu
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="space-y-5">
          <div className={sectionStyle}>
            <p className="mb-3 text-sm font-medium">Pilih produk</p>

            <div className="flex flex-wrap gap-2">
              {products.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={buttonStyle(item.id === product.id)}
                  onClick={() => {
                    setProductId(item.id);
                    setNotice("");
                  }}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>

          <div className={sectionStyle}>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="font-medium">Pratinjau rangkaian</p>
                <p className="mt-1 text-xs text-[#716c63]">
                  Klik manik untuk menghapusnya
                </p>
              </div>
              <span className="text-xs text-[#987653]">
                {design.length} manik
              </span>
            </div>

            <div className="flex justify-center bg-[#f1eee7] p-3 sm:p-6">
              <svg
                viewBox="0 0 400 400"
                className="w-full max-w-[500px]"
                role="img"
                aria-label="Pratinjau rangkaian manik"
              >
                {isOval ? (
                  <>
                    <ellipse
                      cx={200}
                      cy={230}
                      rx={70}
                      ry={140}
                      fill="none"
                      stroke="#9b9488"
                      strokeOpacity={0.5}
                    />
                    <path
                      d="M200 90 L200 75 L186 65 L186 47 L200 37 L214 47 L214 65 L200 75"
                      fill="none"
                      stroke="#6e665b"
                      strokeWidth={3}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </>
                ) : (
                  <circle
                    cx={200}
                    cy={200}
                    r={140}
                    fill="none"
                    stroke="#9b9488"
                    strokeOpacity={0.5}
                  />
                )}

                {placed.map((item, index) =>
                  item ? (
                    <g
                      key={index}
                      onClick={() => removeAt(index)}
                      style={{ cursor: "pointer" }}
                    >
                      <title>{item.bead.name} - klik untuk menghapus</title>
                      <circle
                        cx={item.x}
                        cy={item.y}
                        r={item.r}
                        fill={item.bead.colorHex ?? "#ffffff"}
                        stroke="#6e665b"
                        strokeWidth={1.5}
                      />
                      {item.bead.labelChar && (
                        <text
                          x={item.x}
                          y={item.y}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize={item.r * 1.2}
                          fill={textColor(item.bead.colorHex)}
                        >
                          {item.bead.labelChar}
                        </text>
                      )}
                    </g>
                  ) : null
                )}
              </svg>
            </div>

            <div className="mt-5 grid grid-cols-3 divide-x divide-[#dedbd3] border border-[#dedbd3]">
              <div className="p-3 text-center">
                <p className="text-xs text-[#716c63]">Jumlah manik</p>
                <p className="mt-1 text-xl font-medium">{design.length}</p>
              </div>
              <div className="p-3 text-center">
                <p className="text-xs text-[#716c63]">Kapasitas</p>
                <p className="mt-1 text-sm font-medium sm:text-base">
                  {capacityText}
                </p>
              </div>
              <div className="p-3 text-center">
                <p className="text-xs text-[#716c63]">Total harga</p>
                <p className="mt-1 text-sm font-medium sm:text-base">
                  {rupiah(totalPrice)}
                </p>
              </div>
            </div>
          </div>

          <div className={sectionStyle}>
            <p className="mb-3 text-sm font-medium">Pilih ukuran</p>

            <div className="flex flex-wrap gap-2">
              {product.sizes.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={buttonStyle(item.id === size.id)}
                  onClick={() => changeSize(item)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className={sectionStyle}>
            <p className="mb-3 text-sm font-medium">Atur rangkaian</p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={buttonStyle()}
                onClick={undo}
                disabled={design.length === 0}
              >
                Undo
              </button>
              <button
                type="button"
                className={buttonStyle()}
                onClick={reset}
                disabled={design.length === 0}
              >
                Reset
              </button>
            </div>

            <div className="mt-6 border-t border-[#dedbd3] pt-5">
              <p className="mb-2 text-sm font-medium">Susun nama otomatis</p>

              <div className="flex gap-2">
                <input
                  value={nameInput}
                  onChange={(event) => setNameInput(event.target.value)}
                  placeholder="Contoh: Amelia"
                  className="min-w-0 flex-1 border border-[#d8d3c9] bg-transparent px-3 py-2 text-sm outline-none focus:border-[#302d28]"
                />
                <button
                  type="button"
                  className={buttonStyle()}
                  onClick={buildName}
                >
                  Susun
                </button>
              </div>

              <p className="mt-2 text-xs leading-5 text-[#716c63]">
                Huruf akan ditambahkan setelah manik yang sudah dipilih
              </p>
            </div>
          </div>

          {notice && (
            <p
              role="status"
              className="border border-[#d8d3c9] bg-[#fbfaf7] p-3 text-sm text-[#716c63]"
            >
              {notice}
            </p>
          )}

          <CheckoutPanel
            batch={data.batch}
            productId={product.id}
            sizeId={size.id}
            beadIds={design}
            totalPrice={totalPrice}
            isLoggedIn={isLoggedIn}
          />
        </section>

        <section className="space-y-5">
          <div className={sectionStyle}>
            <div className="mb-4">
              <h2 className="font-serif text-2xl">Pilih manik</h2>
              <p className="mt-1 text-sm text-[#716c63]">
                Pilih warna dan susun sesuai seleramu
              </p>
            </div>

            <div className="mb-5 flex flex-wrap gap-2">
              <button
                type="button"
                className={buttonStyle(category === "all")}
                onClick={() => setCategory("all")}
              >
                Semua
              </button>

              {categories.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={buttonStyle(category === item.id)}
                  onClick={() => setCategory(item.id)}
                >
                  {item.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filtered.map((bead) => {
                const remaining =
                  bead.stockQty - (usedCount.get(bead.id) ?? 0);
                const status = canAdd(design, bead, size, beadMap);

                return (
                  <button
                    key={bead.id}
                    type="button"
                    onClick={() => add(bead)}
                    disabled={status !== "ok"}
                    className="flex min-w-0 flex-col items-center border border-[#dedbd3] p-3 text-center transition-colors hover:border-[#302d28] disabled:opacity-40"
                  >
                    <span
                      className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#d8d3c9] text-lg"
                      style={{
                        backgroundColor: bead.colorHex ?? "#ffffff",
                        color: textColor(bead.colorHex),
                      }}
                    >
                      {bead.labelChar ?? ""}
                    </span>

                    <span className="w-full truncate text-sm font-medium">
                      {bead.name}
                    </span>

                    <span className="mt-1 text-xs text-[#716c63]">
                      {rupiah(bead.price)}
                    </span>

                    <span
                      className={`mt-3 text-xs ${
                        remaining <= 0
                          ? "text-red-700"
                          : remaining <= 5
                            ? "text-amber-700"
                            : "text-[#65775b]"
                      }`}
                    >
                      {remaining <= 0
                        ? "Habis"
                        : remaining <= 5
                          ? `Sisa ${remaining} pcs`
                          : "Tersedia"}
                    </span>
                  </button>
                );
              })}
            </div>

            {filtered.length === 0 && (
              <p className="py-8 text-center text-sm text-[#716c63]">
                Belum ada manik dalam kategori ini
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
