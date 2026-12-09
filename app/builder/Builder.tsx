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
    const width = currentIds.reduce((sum, id) => sum + (beadMap.get(id)?.widthMm ?? 0), 0);
    if (width + bead.widthMm > size.lengthMm) return "capacity";
  }
  return "ok";
}

function makePath(rx: number, ry: number, cx: number, cy: number) {
  const steps = 720;
  const pts: { x: number; y: number; len: number }[] = [];
  let len = 0;
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * Math.PI * 2;
    const x = cx + rx * Math.cos(a);
    const y = cy + ry * Math.sin(a);
    if (i > 0) len += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y);
    pts.push({ x, y, len });
  }
  const total = len;
  function at(s: number) {
    const target = Math.min(Math.max(s, 0), total);
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].len >= target) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const t = p1.len === p0.len ? 0 : (target - p0.len) / (p1.len - p0.len);
        return { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t };
      }
    }
    return { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y };
  }
  return { total, at };
}

function textColor(hex: string | null) {
  if (!hex) return "#000000";
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#000000" : "#ffffff";
}

/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable react-hooks/immutability */
export default function Builder({ data, isLoggedIn }: { data: BuilderData; isLoggedIn: boolean }) {
  const { products, categories, beads } = data;
  const beadMap = useMemo(() => new Map(beads.map((b) => [b.id, b])), [beads]);
  const maxBeadWidth = useMemo(
    () => (beads.length ? Math.max(...beads.map((b) => b.widthMm)) : 8),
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
    const draft = loadBuilderDraft();
    if (draft) {
      const { productId: draftProductId, sizeId: draftSizeId, beadIds: draftBeadIds } = draft;
      const productExists = products.some((p) => p.id === draftProductId);
      const sizeExists = productExists 
        ? products.find((p) => p.id === draftProductId)?.sizes.some((s) => s.id === draftSizeId)
        : false;
      const beadsExist = draftBeadIds.every((id) => beadMap.has(id));
      
      if (productExists && sizeExists && beadsExist) {
        setProductId(draftProductId);
        setSizeIds((prev) => ({ ...prev, [draftProductId]: draftSizeId }));
        setDesigns((prev) => ({ ...prev, [draftProductId]: draftBeadIds }));
        setNotice("Draft rangkaian dipulihkan");
      }
    }
    setDraftLoaded(true);
  }, [products, beadMap, draftLoaded]);

  const product = products.find((p) => p.id === productId);
  if (!product) return <p>Belum ada produk</p>;
  const size = product.sizes.find((s) => s.id === sizeIds[product.id]) ?? product.sizes[0];
  if (!size) return <p>Produk ini belum punya pilihan ukuran</p>;
  const design = designs[product.id] ?? [];

  const setDesign = (ids: string[]) => setDesigns((d) => ({ ...d, [product.id]: ids }));

  function add(bead: Bead) {
    const r = canAdd(design, bead, size, beadMap);
    if (r !== "ok") {
      setNotice(
        r === "stock"
          ? `${bead.name} sudah habis untuk rangkaian ini`
          : "Rangkaian sudah penuh untuk ukuran ini"
      );
      return;
    }
    setNotice("");
    setDesign([...design, bead.id]);
  }
  const removeAt = (i: number) => {
    setDesign(design.filter((_, idx) => idx !== i));
    setNotice("");
  };
  const undo = () => {
    setDesign(design.slice(0, -1));
    setNotice("");
  };
  const reset = () => {
    setDesign([]);
    setNotice("");
  };

  function changeSize(next: SizeOption) {
    setSizeIds((s) => ({ ...s, [product!.id]: next.id }));
    let kept: string[] = [];
    for (const id of design) {
      const b = beadMap.get(id);
      if (!b) continue;
      if (canAdd(kept, b, next, beadMap) !== "ok") break;
      kept = [...kept, id];
    }
    setNotice(
      kept.length < design.length
        ? `Ukuran lebih kecil: ${design.length - kept.length} manik terakhir dilepas`
        : ""
    );
    setDesign(kept);
  }

  
function buildName() {
  const letters = nameInput.toUpperCase().replace(/[^A-Z]/g, "");

  if (!letters) {
    setNotice("Ketik nama dengan huruf A-Z");
    return;
  }

  const letterBeads = new Map(
    beads
      .filter((b) => b.labelChar)
      .map((b) => [b.labelChar as string, b])
  );

  let built: string[] = [...design];
  let skipped = 0;

  for (const ch of letters) {
    const b = letterBeads.get(ch);

    if (!b || canAdd(built, b, size, beadMap) !== "ok") {
      skipped++;
      continue;
    }

    built = [...built, b.id];
  }

  setDesign(built);

  setNotice(
    skipped
      ? `${skipped} huruf tidak bisa dipasang (habis atau melebihi kapasitas)`
      : "Huruf berhasil ditambahkan ke rangkaian"
  );
}

  const usedCount = new Map<string, number>();
  design.forEach((id) => usedCount.set(id, (usedCount.get(id) ?? 0) + 1));
  const totalWidth = design.reduce((s, id) => s + (beadMap.get(id)?.widthMm ?? 0), 0);
  const beadsTotal = design.reduce((s, id) => s + (beadMap.get(id)?.price ?? 0), 0);
  const totalPrice = product.basePrice + size.priceAdjustment + beadsTotal;
  const capacityText =
    size.lengthMm != null
      ? `${(totalWidth / 10).toFixed(1)} / ${size.lengthMm / 10} cm`
      : `${design.length} / ${size.maxBeads ?? 0} manik`;

  // Bentuk preview
  const isOval = product.layout === "vertical_loop";
  const path = makePath(isOval ? 70 : 140, 140, 200, isOval ? 230 : 200);
  const MAX_PX_PER_MM = 6; // batas ukuran manik di oval (8 mm = 48 px)
  const capacityMm = size.lengthMm ?? (size.maxBeads ?? 10) * maxBeadWidth;
  const rawPxPerMm = path.total / capacityMm;
  const pxPerMm = isOval ? Math.min(rawPxPerMm, MAX_PX_PER_MM) : rawPxPerMm;
  let cursor = 0;
  const placed = design.map((id) => {
    const b = beadMap.get(id);
    if (!b) return null;
    const wPx = b.widthMm * pxPerMm;
    const { x, y } = path.at(cursor + wPx / 2);
    cursor += wPx;
    return { bead: b, x, y, r: (wPx / 2) * 0.92 };
  });

  const filtered = beads.filter((b) => category === "all" || b.categoryId === category);
  const tab = (active: boolean) =>
    `border border-foreground px-4 py-2 ${active ? "bg-foreground text-background" : ""}`;

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <section className="flex flex-col gap-4 md:sticky md:top-4 md:self-start">
        <h1 className="text-3xl font-bold">Rangkai Produkmu</h1>

        <div className="flex flex-wrap gap-2">
          {products.map((p) => (
            <button key={p.id} type="button" className={tab(p.id === product.id)} onClick={() => { setProductId(p.id); setNotice(""); }}>
              {p.name}
            </button>
          ))}
        </div>

        <svg viewBox="0 0 400 400" className="w-full max-w-md self-center border border-foreground/20">
                   {isOval ? (
            <>
              <ellipse cx={200} cy={230} rx={70} ry={140} fill="none" stroke="#000" strokeOpacity={0.3} />
              {/* tali: loop tertutup di atas oval */}
              <path
                d="M200 90 L200 75 L186 65 L186 47 L200 37 L214 47 L214 65 L200 75"
                fill="none"
                stroke="#000"
                strokeWidth={3}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </>
          ) : (
            <circle cx={200} cy={200} r={140} fill="none" stroke="#000" strokeOpacity={0.3} />
          )}
          {placed.map((p, i) =>
            p ? (
              <g key={i} onClick={() => removeAt(i)} style={{ cursor: "pointer" }}>
                <title>{p.bead.name} - klik untuk hapus</title>
                <circle cx={p.x} cy={p.y} r={p.r} fill={p.bead.colorHex ?? "#ffffff"} stroke="#000" strokeWidth={1.5} />
                {p.bead.labelChar && (
                  <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fontSize={p.r * 1.2} fill={textColor(p.bead.colorHex)}>
                    {p.bead.labelChar}
                  </text>
                )}
              </g>
            ) : null
          )}
        </svg>

        <dl className="grid grid-cols-3 border border-foreground text-center">
          <div className="p-3">
            <dt className="text-sm text-muted">Jumlah Manik</dt>
            <dd className="text-xl font-bold">{design.length}</dd>
          </div>
          <div className="border-x border-foreground p-3">
            <dt className="text-sm text-muted">Kapasitas</dt>
            <dd className="text-xl font-bold">{capacityText}</dd>
          </div>
          <div className="p-3">
            <dt className="text-sm text-muted">Total Harga</dt>
            <dd className="text-xl font-bold">{rupiah(totalPrice)}</dd>
          </div>
        </dl>

        <div>
          <p className="mb-2 font-bold">Ukuran</p>
          <div className="flex flex-wrap gap-2">
            {product.sizes.map((s) => (
              <button key={s.id} type="button" className={tab(s.id === size.id)} onClick={() => changeSize(s)}>
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-2">
          <button type="button" className="border border-foreground px-4 py-2" onClick={undo} disabled={design.length === 0}>
            Undo
          </button>
          <button type="button" className="border border-foreground px-4 py-2" onClick={reset} disabled={design.length === 0}>
            Reset
          </button>
        </div>

        <div>
          <p className="mb-2 font-bold">Rangkai Nama Otomatis</p>
          <div className="flex gap-2">
            <input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Contoh: AMELIA"
              className="min-w-0 flex-1 border border-foreground px-3 py-2"
            />
            <button type="button" className="border border-foreground px-4 py-2" onClick={buildName}>
              Susun
            </button>
          </div>
          <p className="mt-1 text-sm text-muted">Huruf nama akan ditambahkan setelah manik yang sudah dipilih</p>
        </div>

        {notice && (
          <p role="status" className="border border-foreground p-2 text-sm">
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

      <section>
        <h2 className="mb-3 text-2xl font-bold">Katalog Manik</h2>
        <div className="mb-4 flex flex-wrap gap-2">
          <button type="button" className={tab(category === "all")} onClick={() => setCategory("all")}>
            Semua
          </button>
          {categories.map((c) => (
            <button key={c.id} type="button" className={tab(category === c.id)} onClick={() => setCategory(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {filtered.map((b) => {
            const remaining = b.stockQty - (usedCount.get(b.id) ?? 0);
            const status = canAdd(design, b, size, beadMap);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => add(b)}
                disabled={status !== "ok"}
                className="flex flex-col items-center gap-1 border border-foreground p-2 text-center text-sm disabled:opacity-30"
              >
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-foreground text-lg"
                  style={{ backgroundColor: b.colorHex ?? "#ffffff", color: textColor(b.colorHex) }}
                >
                  {b.labelChar ?? ""}
                </span>
                <span>{b.name}</span>
                <span className="text-muted">{rupiah(b.price)}</span>
                <span
  className={`mt-1 rounded-full px-2 py-1 text-xs font-medium ${
    remaining <= 0
      ? "bg-red-100 text-red-700"
      : remaining <= 5
      ? "bg-amber-100 text-amber-700"
      : "bg-green-100 text-green-700"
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
      </section>
    </div>
  );
}