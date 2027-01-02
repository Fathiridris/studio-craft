
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  BuilderData,
  MaterialVariant,
  ProductComponent,
} from "@/lib/types";
import {
  loadBuilderDraft,
  saveBuilderDraft,
} from "@/lib/builder-draft";
import {
  BRAID_HALF,
  BRAID_SEGMENTS,
  SIDE_KNOT_CENTER,
  SLIDE_LIMIT,
  smallBeadAngle,
  CORD_CANVAS,
  CORD_GEOMETRY,
  MAX_EXTRA_ITEMS,
  frontAngles,
  isCombination,
  itemWidthMm,
  maxForComponent,
} from "@/lib/builder-rules";
import CheckoutPanel from "./CheckoutPanel";
import KeychainPreview from "./KeychainPreview";

const rupiah = (value: number) =>
  "Rp " + new Intl.NumberFormat("id-ID").format(value);

const EXTRA_PRICE = 700;
const PREVIEW_CENTER = 200;
const BASE_RADIUS = 108.75;
// Ruang ekstra di sekeliling gelang untuk charm yang menggantung di luar.
const VIEW_PAD = 45;
// Jari-jari lingkaran bila memakai gambar tali dasar.
const CORD_IMAGE_RADIUS = 125;
const VIEW_SIZE = PREVIEW_CENTER * 2 + VIEW_PAD * 2;

type SelectedItem = {
  componentId: string;
  variantId: string;
  lengthCm?: number | null;
};

type PreviewPosition = {
  x: number;
  y: number;
};

type DragState = {
  index: number;
  pointerId: number;
} | null;

const buttonStyle = (active = false) =>
  `border px-4 py-2 text-sm transition-colors ${
    active
      ? "border-[#302d28] bg-[#302d28] text-[#f7f5f0]"
      : "border-[#d8d3c9] bg-transparent text-[#302d28] hover:border-[#302d28]"
  }`;

const sectionStyle = "border border-[#dedbd3] bg-[#fbfaf7] p-5 sm:p-6";

function getCordLayer(component: ProductComponent) {
  const name = component.name.toLowerCase().replace(/[_-]/g, " ");
  const key = component.component_key.toLowerCase().replace(/[_-]/g, " ");
  const value = `${name} ${key}`;

  if (value.includes("manik")) return -1;

  if (/npc\s*1/.test(value)) return 1;
  if (/npc\s*2/.test(value)) return 2;

  if (
    value.includes("tali utama") ||
    value.includes("main cord") ||
    key.trim() === "cord"
  ) {
    return 0;
  }

  return -1;
}

export default function Builder({
  data,
  isLoggedIn,
}: {
  data: BuilderData;
  isLoggedIn: boolean;
}) {
  const {
    products,
    materialCategories,
    materialVariants,
    components,
  } = data;

  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [sizeIds, setSizeIds] = useState<Record<string, string>>({});
  const [designs, setDesigns] = useState<Record<string, SelectedItem[]>>({});
  const [category, setCategory] = useState("all");
  const [notice, setNotice] = useState("");
  const [draftLoaded, setDraftLoaded] = useState(false);

  const [previewPositions, setPreviewPositions] = useState<
    Record<string, Record<number, PreviewPosition>>
  >({});

  // Geseran seluruh bagian depan (anyaman + simpul samping), dalam radian.
  const [frontOffset, setFrontOffset] = useState(0);
  const slidingRef = useRef<number | null>(null);

  const [swapBraid, setSwapBraid] = useState(false);

  const previewRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState>(null);

  const variantMap = useMemo(
    () => new Map(materialVariants.map((variant) => [variant.id, variant])),
    [materialVariants]
  );

  const product = products.find((item) => item.id === productId);

  const productComponents = useMemo(
    () => components.filter((item) => item.product_type_id === productId),
    [components, productId]
  );

  const visibleComponents = productComponents.filter(
    (item) => item.selection_mode !== "automatic_fixed"
  );

  const design = designs[productId] ?? [];

  const availableCategoryIds = new Set(
    visibleComponents
      .flatMap((component) => getComponentVariants(component))
      .flatMap(
        (variant) =>
          data.materials.find((material) => material.id === variant.material_id)
            ?.category_ids ?? []
      )
  );
  const activeCategory = availableCategoryIds.has(category) ? category : "all";

  const size =
    product?.sizes.find((item) => item.id === sizeIds[productId]) ??
    product?.sizes[0];

  useEffect(() => {
    if (draftLoaded) return;

    const timer = setTimeout(() => {
      const draft = loadBuilderDraft();

      if (draft) {
        const selectedProduct = products.find(
          (item) => item.id === draft.productId
        );

        const validSize = selectedProduct?.sizes.some(
          (item) => item.id === draft.sizeId
        );

        const validItems = draft.items.every((item) => {
          const component = components.find(
            (entry) =>
              entry.id === item.componentId &&
              entry.product_type_id === draft.productId
          );

          return Boolean(
            component?.options.some(
              (option) => option.variant_id === item.variantId
            )
          );
        });

        if (selectedProduct && validSize && validItems) {
          setProductId(draft.productId);

          setSizeIds((prev) => ({
            ...prev,
            [draft.productId]: draft.sizeId,
          }));

          setDesigns((prev) => ({
            ...prev,
            [draft.productId]: draft.items,
          }));

          setNotice("Rangkaian sebelumnya berhasil dipulihkan");
        }
      }

      setDraftLoaded(true);
    }, 0);

    return () => clearTimeout(timer);
  }, [products, components, draftLoaded]);

  useEffect(() => {
    if (!draftLoaded || !product || !size) return;

    saveBuilderDraft({
      productId: product.id,
      sizeId: size.id,
      items: design,
    });
  }, [draftLoaded, product, size, design]);

  if (!product) return <p>Belum ada produk</p>;
  if (!size) return <p>Produk ini belum punya pilihan ukuran</p>;

  const activeProductId = product.id;
  const isVertical = product.layout === "vertical_loop";

  function getSelectedCount(componentId: string) {
    return design.filter((item) => item.componentId === componentId).length;
  }

  function getComponentRule(component: ProductComponent) {
    const currentSizeId = size?.id ?? "";

    return (
      component.sizeRules.find(
        (rule) => rule.size_option_id === currentSizeId
      ) ?? {
        size_option_id: currentSizeId,
        min_selected: component.min_selected,
        max_selected: component.max_selected,
        default_quantity: component.default_quantity,
        is_required: component.is_required,
      }
    );
  }

  function getComponentVariants(component: ProductComponent) {
    return component.options
      .map((option) => variantMap.get(option.variant_id))
      .filter((variant): variant is MaterialVariant => Boolean(variant));
  }

  function addVariant(component: ProductComponent, variant: MaterialVariant) {
    const currentCount = getSelectedCount(component.id);
    const rule = getComponentRule(component);
    const baseCount = rule.default_quantity;
    const isBracelet = product?.code === "bracelet";
    const maxCount = isBracelet
      ? maxForComponent(component.component_key, baseCount, rule.max_selected)
      : rule.max_selected > 0
        ? rule.max_selected
        : baseCount + 5;
    const isCord = getCordLayer(component) >= 0;

    const isSingleChoice =
      isCord ||
      product?.code === "keychain" ||
      (isBracelet &&
        ["cord_stopper", "cord_kombinasi"].includes(component.component_key));

    // Tali kombinasi maksimal 1 per gelang, termasuk tali pengatur.
    if (
      isCombination(variant.image_url) &&
      design.some(
        (item) =>
          item.componentId !== component.id &&
          isCombination(variantMap.get(item.variantId)?.image_url ?? null)
      )
    ) {
      setNotice("Tali kombinasi maksimal 1 per gelang");
      return;
    }

    if (isSingleChoice && currentCount > 0 && currentCount >= baseCount) {
      if (
        design.some(
          (item) =>
            item.componentId === component.id && item.variantId === variant.id
        )
      ) {
        return;
      }

      const lastIndex = design
        .map((item) => item.componentId)
        .lastIndexOf(component.id);

      setDesigns((prev) => ({
        ...prev,
        [activeProductId]: (prev[activeProductId] ?? []).map((item, index) =>
          index === lastIndex ? { ...item, variantId: variant.id } : item
        ),
      }));

      setNotice("");
      return;
    }

    if (currentCount >= maxCount) {
      setNotice(`Maksimal ${maxCount} item untuk ${component.name}`);
      return;
    }

    const usedCount = design.filter(
      (item) => item.variantId === variant.id
    ).length;

    if (usedCount >= variant.stock_qty) {
      setNotice(`Stok ${variant.variant_name} tidak mencukupi`);
      return;
    }

    if (currentCount >= baseCount) {
      if (isBracelet && extraCount >= MAX_EXTRA_ITEMS) {
        setNotice(`Maksimal ${MAX_EXTRA_ITEMS} item tambahan per gelang`);
        return;
      }

      const confirmed = window.confirm(
        `Tambahkan ${variant.variant_name} sebagai item tambahan?\n\nBiaya tambahan: ${rupiah(EXTRA_PRICE)}`
      );

      if (!confirmed) return;
    }

    setDesigns((prev) => ({
      ...prev,
      [activeProductId]: [
        ...(prev[activeProductId] ?? []),
        {
          componentId: component.id,
          variantId: variant.id,
        },
      ],
    }));

    setNotice("");
  }

  function removeItem(index: number) {
    setDesigns((prev) => ({
      ...prev,
      [activeProductId]: (prev[activeProductId] ?? []).filter(
        (_, itemIndex) => itemIndex !== index
      ),
    }));

    setPreviewPositions((prev) => {
      const current = prev[activeProductId] ?? {};
      const next: Record<number, PreviewPosition> = {};

      Object.entries(current).forEach(([key, position]) => {
        const currentIndex = Number(key);

        if (currentIndex < index) {
          next[currentIndex] = position;
        } else if (currentIndex > index) {
          next[currentIndex - 1] = position;
        }
      });

      return {
        ...prev,
        [activeProductId]: next,
      };
    });

    setNotice("");
  }

  function resetDesign() {
    const confirmed = window.confirm("Hapus semua pilihan material?");

    if (!confirmed) return;

    setDesigns((prev) => ({
      ...prev,
      [activeProductId]: [],
    }));

    setPreviewPositions((prev) => ({
      ...prev,
      [activeProductId]: {},
    }));

    setNotice("");
  }

  const extraCount = productComponents.reduce(
    (total, component) =>
      total +
      Math.max(
        0,
        getSelectedCount(component.id) -
          getComponentRule(component).default_quantity
      ),
    0
  );

  const totalPrice =
    product.basePrice + size.priceAdjustment + extraCount * EXTRA_PRICE;

  const selectedVariants = design
    .map((item, index) => {
      const variant = variantMap.get(item.variantId);
      const component = productComponents.find(
        (entry) => entry.id === item.componentId
      );

      if (!variant || !component) return null;

      return {
        ...item,
        index,
        variant,
        component,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const cordItems = selectedVariants
    .filter((item) => getCordLayer(item.component) >= 0)
    .sort(
      (a, b) =>
        getCordLayer(a.component) - getCordLayer(b.component)
    );

  // Di gelang, komponen cord_stopper berisi simpul pengatur di bagian atas.
  const adjuster =
    product.code === "bracelet"
      ? selectedVariants.find(
          (item) => item.component.component_key === "cord_stopper"
        )
      : undefined;

  const frontPart = (key: string) =>
    product.code === "bracelet"
      ? selectedVariants.find((item) => item.component.component_key === key)
      : undefined;
  const sideKnot = frontPart("cord_npc_1");
  const bigCord = frontPart("cord_npc_2");
  const combination = frontPart("cord_kombinasi");
  // Bila keduanya dipilih: satu di tengah, satu di kedua ujung.
  const braid = (swapBraid ? bigCord : combination) ?? bigCord ?? combination;
  const braidEnd =
    bigCord && combination
      ? braid === bigCord
        ? combination
        : bigCord
      : undefined;

  const previewItems = selectedVariants.filter(
    (item) =>
      getCordLayer(item.component) < 0 &&
      item !== adjuster &&
      item !== combination
  );

  const cordImage = cordItems.find(
    (item) => item.variant.image_url && CORD_GEOMETRY[item.variant.image_url]
  )?.variant.image_url;
  const cordShape = cordImage ? CORD_GEOMETRY[cordImage] : null;
  const cordScale = cordShape ? CORD_IMAGE_RADIUS / cordShape.rx : 1;

  const requiredComponents = visibleComponents.filter(
    (component) => component.is_required
  );

  const incompleteComponents = requiredComponents.filter(
    (component) =>
      getSelectedCount(component.id) <
      getComponentRule(component).default_quantity
  );

  const sizesWithLength = product.sizes.filter(
    (item) => item.lengthMm !== null && item.lengthMm > 0
  );

  const minimumLength = sizesWithLength.length
    ? Math.min(...sizesWithLength.map((item) => item.lengthMm!))
    : null;

  const currentLength = size.lengthMm;

  const sizeSteps =
    minimumLength !== null && currentLength !== null
      ? Math.max(0, (currentLength - minimumLength) / 20)
      : Math.max(0, product.sizes.findIndex((item) => item.id === size.id));

  const sizeScale = Math.min(1.5, 1 + sizeSteps * 0.12);

  const previewRadius = BASE_RADIUS * sizeScale;
  const previewRadiusX = (isVertical ? 65 : BASE_RADIUS) * sizeScale;
  const previewRadiusY = (isVertical ? 105 : BASE_RADIUS) * sizeScale;

  const ringRadiusX = cordShape
    ? CORD_IMAGE_RADIUS
    : isVertical
      ? previewRadiusX
      : previewRadius;
  const ringRadiusY = cordShape
    ? cordShape.ry * cordScale
    : isVertical
      ? previewRadiusY
      : previewRadius;

  const currentPositions = previewPositions[activeProductId] ?? {};

  // Skala nyata: keliling lingkaran preview = panjang gelang (mm).
  const pxPerMm =
    (2 * Math.PI * Math.sqrt((ringRadiusX ** 2 + ringRadiusY ** 2) / 2)) /
    (size.lengthMm || 160);

  const previewSizes = previewItems.map((item) => ({
    componentKey: item.component.component_key,
    widthPx:
      itemWidthMm(item.component.component_key, item.variant.width_mm) *
      pxPerMm,
  }));

  const isSmallBead = (key: string) =>
    product.code === "bracelet" && key === "manik_npc_2";

  const mainAngles = frontAngles(
    previewSizes.filter((item) => !isSmallBead(item.componentKey)),
    ringRadiusX
  );
  let mainIndex = 0;
  let smallIndex = 0;
  const defaultAngles = previewSizes.map(
    (item) =>
      (isSmallBead(item.componentKey)
        ? smallBeadAngle(smallIndex++)
        : mainAngles[mainIndex++]) +
      (product.code === "bracelet" ? frontOffset : 0)
  );

  // Potongan anyaman diletakkan mengikuti lengkung gelang.
  function segment(
    key: string,
    url: string,
    offset: number,
    length: number
  ) {
    const angle = Math.PI / 2 + frontOffset + offset;
    const x = PREVIEW_CENTER + ringRadiusX * Math.cos(angle);
    const y = PREVIEW_CENTER + ringRadiusY * Math.sin(angle);
    const thickness = ringRadiusX * (key.startsWith("side") ? 0.28 : 0.23);

    return (
      <image
        key={key}
        href={url}
        x={x - thickness / 2}
        y={y - length / 2}
        width={thickness}
        height={length}
        preserveAspectRatio="none"
        transform={`rotate(${(angle * 180) / Math.PI} ${x} ${y})`}
      />
    );
  }

  function slideFront(event: React.PointerEvent<SVGGElement>) {
    if (slidingRef.current !== event.pointerId || !previewRef.current) return;

    const rect = previewRef.current.getBoundingClientRect();
    const svgX =
      ((event.clientX - rect.left) / rect.width) * VIEW_SIZE - VIEW_PAD;
    const svgY =
      ((event.clientY - rect.top) / rect.height) * VIEW_SIZE - VIEW_PAD;
    const angle = Math.atan2(svgY - PREVIEW_CENTER, svgX - PREVIEW_CENTER);

    setFrontOffset(
      Math.max(-SLIDE_LIMIT, Math.min(SLIDE_LIMIT, angle - Math.PI / 2))
    );
  }

  function getItemPosition(itemIndex: number, previewIndex: number) {
    const saved = currentPositions[itemIndex];
    const angle = defaultAngles[previewIndex];

    return {
      x: PREVIEW_CENTER + ringRadiusX * (saved?.x ?? Math.cos(angle)),
      y: PREVIEW_CENTER + ringRadiusY * (saved?.y ?? Math.sin(angle)),
    };
  }

  function startDragging(
    index: number,
    event: React.PointerEvent<SVGGElement>
  ) {
    event.preventDefault();
    event.stopPropagation();

    dragRef.current = {
      index,
      pointerId: event.pointerId,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveItem(event: React.PointerEvent<SVGGElement>) {
    if (
      !dragRef.current ||
      dragRef.current.pointerId !== event.pointerId ||
      !previewRef.current
    ) {
      return;
    }

    const rect = previewRef.current.getBoundingClientRect();

    if (!rect.width || !rect.height) return;

    const svgX =
      ((event.clientX - rect.left) / rect.width) * VIEW_SIZE - VIEW_PAD;
    const svgY =
      ((event.clientY - rect.top) / rect.height) * VIEW_SIZE - VIEW_PAD;

    let normalizedX = (svgX - PREVIEW_CENTER) / ringRadiusX;
    let normalizedY = (svgY - PREVIEW_CENTER) / ringRadiusY;

    const distance = Math.sqrt(
      normalizedX * normalizedX + normalizedY * normalizedY
    );

    if (distance === 0) return;

    normalizedX /= distance;
    normalizedY /= distance;

    const index = dragRef.current.index;

    setPreviewPositions((prev) => ({
      ...prev,
      [activeProductId]: {
        ...(prev[activeProductId] ?? {}),
        [index]: {
          x: normalizedX,
          y: normalizedY,
        },
      },
    }));
  }

  function stopDragging(event?: React.PointerEvent<SVGGElement>) {
    if (
      event &&
      dragRef.current &&
      dragRef.current.pointerId !== event.pointerId
    ) {
      return;
    }

    dragRef.current = null;
  }

  // Keychain: satu tali, satu anyaman, satu charm.
  const keychainImage = (key: string) =>
    selectedVariants.find((item) => item.component.component_key === key)
      ?.variant.image_url;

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
          Pilih produk, tentukan ukuran, lalu pilih material sesuai keinginanmu
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="min-w-0 space-y-5">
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
                  {product.code === "keychain"
                    ? "Pilih tali, anyaman, dan charm"
                    : "Geser material untuk mengatur posisinya"}
                </p>
              </div>

              <span className="text-xs text-[#987653]">
                {design.length} item
              </span>
            </div>

            <div className="flex justify-center overflow-hidden bg-[#f1eee7] p-3">
              {product.code === "keychain" ? (
                <KeychainPreview
                  cord={keychainImage("cord")}
                  braid={keychainImage("braid")}
                  charm={keychainImage("charm")}
                />
              ) : (
                <svg
                  ref={previewRef}
                  viewBox={`${-VIEW_PAD} ${-VIEW_PAD} ${VIEW_SIZE} ${VIEW_SIZE}`}
                  className="aspect-square h-auto w-full max-w-[400px] touch-none select-none"
                  role="img"
                  aria-label="Pratinjau material pilihan"
                >
                  {cordShape && cordImage ? (
                    <image
                      href={cordImage}
                      x={PREVIEW_CENTER - cordShape.cx * cordScale}
                      y={PREVIEW_CENTER - cordShape.cy * cordScale}
                      width={CORD_CANVAS.width * cordScale}
                      height={CORD_CANVAS.height * cordScale}
                    />
                  ) : cordItems.every(
                      (item) =>
                        item === sideKnot || item === bigCord || item === combination
                    ) ? (
                    isVertical ? (
                      <ellipse
                        cx={PREVIEW_CENTER}
                        cy={PREVIEW_CENTER}
                        rx={previewRadiusX}
                        ry={previewRadiusY}
                        fill="none"
                        stroke="#9b9488"
                        strokeWidth="4"
                        strokeOpacity="0.65"
                      />
                    ) : (
                      <circle
                        cx={PREVIEW_CENTER}
                        cy={PREVIEW_CENTER}
                        r={previewRadius}
                        fill="none"
                        stroke="#9b9488"
                        strokeWidth="4"
                        strokeOpacity="0.65"
                      />
                    )
                  ) : (
                    cordItems.map((item, layerIndex) => {
                      const offset = layerIndex * 5;
                      const color = item.variant.color_hex ?? "#9b9488";

                      return isVertical ? (
                        <ellipse
                          key={`${item.variantId}-${item.index}`}
                          cx={PREVIEW_CENTER}
                          cy={PREVIEW_CENTER}
                          rx={previewRadiusX + offset}
                          ry={previewRadiusY + offset}
                          fill="none"
                          stroke={color}
                          strokeWidth="4"
                          strokeLinecap="round"
                        />
                      ) : (
                        <circle
                          key={`${item.variantId}-${item.index}`}
                          cx={PREVIEW_CENTER}
                          cy={PREVIEW_CENTER}
                          r={previewRadius + offset}
                          fill="none"
                          stroke={color}
                          strokeWidth="4"
                          strokeLinecap="round"
                        />
                      );
                    })
                  )}

                  <g
                    className="cursor-grab active:cursor-grabbing"
                    onPointerDown={(event) => {
                      event.preventDefault();
                      slidingRef.current = event.pointerId;
                      event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onPointerMove={slideFront}
                    onPointerUp={() => (slidingRef.current = null)}
                    onPointerCancel={() => (slidingRef.current = null)}
                  >
                    {braid?.variant.image_url &&
                      Array.from({ length: BRAID_SEGMENTS }, (_, i) => {
                        const step = (BRAID_HALF * 2) / BRAID_SEGMENTS;
                        const isEnd = i < 2 || i >= BRAID_SEGMENTS - 2;
                        const url =
                          (isEnd && braidEnd?.variant.image_url) ||
                          braid.variant.image_url!;

                        return segment(
                          `braid-${i}`,
                          url,
                          -BRAID_HALF + step * (i + 0.5),
                          step * ringRadiusX * 1.18
                        );
                      })}

                    {sideKnot?.variant.image_url &&
                      [-1, 1].map((side) =>
                        segment(
                          `side-${side}`,
                          sideKnot.variant.image_url!,
                          side * SIDE_KNOT_CENTER,
                          ringRadiusX * 0.54
                        )
                      )}
                  </g>

                  {adjuster?.variant.image_url && (
                    // Tali pengatur: gambar berdiri tegak, diputar agar mendatar.
                    // Ukurannya sekitar dua kali tebal anyaman depan.
                    <image
                      href={adjuster.variant.image_url}
                      x={PREVIEW_CENTER - ringRadiusX * 0.24}
                      y={PREVIEW_CENTER - ringRadiusY - ringRadiusX * 0.39}
                      width={ringRadiusX * 0.48}
                      height={ringRadiusX * 0.78}
                      preserveAspectRatio="none"
                      transform={`rotate(90 ${PREVIEW_CENTER} ${PREVIEW_CENTER - ringRadiusY})`}
                    />
                  )}

                  {previewItems.map((item, previewIndex) => {
                    let { x, y } = getItemPosition(item.index, previewIndex);
                    const width = previewSizes[previewIndex].widthPx;
                    const color = item.variant.color_hex ?? "#e8dfd1";

                    // Charm menggantung di sisi luar gelang.
                    if (item.component.component_key === "charm") {
                      x += ((x - PREVIEW_CENTER) / ringRadiusX) * width * 0.7;
                      y += ((y - PREVIEW_CENTER) / ringRadiusY) * width * 0.7;
                    }

                    return (
                      <g
                        key={`${item.variantId}-${item.index}`}
                        onPointerDown={(event) =>
                          startDragging(item.index, event)
                        }
                        onPointerMove={moveItem}
                        onPointerUp={stopDragging}
                        onPointerCancel={stopDragging}
                        className="cursor-grab active:cursor-grabbing"
                      >
                        {item.variant.image_url ? (
                          <image
                            href={item.variant.image_url}
                            x={x - width / 2}
                            y={y - width / 2}
                            width={width}
                            height={width}
                            preserveAspectRatio="xMidYMid meet"
                            pointerEvents="none"
                          />
                        ) : (
                          <circle
                            cx={x}
                            cy={y}
                            r={width / 2}
                            fill={color}
                            pointerEvents="none"
                          />
                        )}

                        <circle
                          cx={x}
                          cy={y}
                          r={Math.max(18, width / 2)}
                          fill="transparent"
                        />
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>

            {braidEnd && (
              <button
                type="button"
                className={`mt-3 ${buttonStyle()}`}
                onClick={() => setSwapBraid((value) => !value)}
              >
                Tukar tali tengah dan ujung
              </button>
            )}

            <div className="mt-5 grid grid-cols-3 divide-x divide-[#dedbd3] border border-[#dedbd3]">
              <div className="p-3 text-center">
                <p className="text-xs text-[#716c63]">Jumlah item</p>
                <p className="mt-1 text-xl font-medium">{design.length}</p>
              </div>

              <div className="p-3 text-center">
                <p className="text-xs text-[#716c63]">Item tambahan</p>
                <p className="mt-1 text-xl font-medium">{extraCount}</p>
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
                  onClick={() => {
                    setSizeIds((prev) => ({
                      ...prev,
                      [product.id]: item.id,
                    }));

                    setNotice("");
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className={sectionStyle}>
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm font-medium">Material pilihan</p>

              <button
                type="button"
                onClick={resetDesign}
                disabled={design.length === 0}
                className="text-xs text-[#716c63] underline disabled:opacity-40"
              >
                Reset pilihan
              </button>
            </div>

            {visibleComponents.map((component) => {
              const selected = selectedVariants.filter(
                (item) => item.componentId === component.id
              );

              const rule = getComponentRule(component);
              const remaining = Math.max(
                0,
                rule.min_selected - selected.length
              );

              return (
                <div
                  key={component.id}
                  className="border-t border-[#dedbd3] py-4 first:border-t-0"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">{component.name}</p>

                      <p className="mt-1 text-xs text-[#716c63]">
                        {!rule.is_required
                          ? "Opsional, sudah termasuk harga"
                          : rule.default_quantity > 0
                          ? `Komposisi bawaan: ${rule.default_quantity} item`
                          : "Pilihan tambahan"}
                      </p>
                    </div>

                    <span className="text-xs text-[#716c63]">
                      {selected.length} dipilih
                    </span>
                  </div>

                  {remaining > 0 && (
                    <p className="mt-2 text-xs text-amber-700">
                      Pilih {remaining} item lagi untuk memenuhi komposisi
                      bawaan
                    </p>
                  )}

                  {selected.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {selected.map((item) => (
                        <button
                          key={`${item.variantId}-${item.index}`}
                          type="button"
                          onClick={() => removeItem(item.index)}
                          className="flex items-center gap-2 border border-[#dedbd3] px-3 py-2 text-xs hover:border-[#302d28]"
                        >
                          <span
                            className="h-3 w-3 rounded-full border border-[#d8d3c9]"
                            style={{
                              backgroundColor:
                                item.variant.color_hex ?? "#e8dfd1",
                            }}
                          />

                          {item.variant.variant_name}

                          <span aria-hidden="true">×</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {notice && (
              <p
                role="status"
                className="mt-3 border border-[#d8d3c9] bg-[#fbfaf7] p-3 text-sm text-[#716c63]"
              >
                {notice}
              </p>
            )}
          </div>

          {incompleteComponents.length > 0 && (
            <p className="border border-[#d8d3c9] bg-[#fbfaf7] p-3 text-sm text-[#716c63]">
              Lengkapi komposisi bawaan sebelum melanjutkan pesanan
            </p>
          )}

          <CheckoutPanel
            batch={data.batch}
            productId={product.id}
            productName={product.name}
            sizeId={size.id}
            items={design}
            components={productComponents}
            basePrice={product.basePrice}
            sizeAdjustment={size.priceAdjustment}
            extraCount={extraCount}
            totalPrice={totalPrice}
            isLoggedIn={isLoggedIn}
            incomplete={incompleteComponents.length > 0}
          />
        </section>

        <section className="min-w-0 space-y-5">
          <div className={sectionStyle}>
            <div className="mb-4">
              <h2 className="font-serif text-2xl">Pilih material</h2>

              <p className="mt-1 text-sm text-[#716c63]">
                Pilih model dan warna untuk setiap komponen
              </p>
            </div>

            <div className="mb-5 flex flex-wrap gap-2">
              <button
                type="button"
                className={buttonStyle(activeCategory === "all")}
                onClick={() => setCategory("all")}
              >
                Semua
              </button>

              {materialCategories
                .filter((item) => availableCategoryIds.has(item.id))
                .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={buttonStyle(activeCategory === item.id)}
                  onClick={() => setCategory(item.id)}
                >
                  {item.name}
                </button>
              ))}
            </div>

            <div className="space-y-6">
              {visibleComponents.map((component) => {
                const variants = getComponentVariants(component).filter(
                  (variant) =>
                    activeCategory === "all" ||
                    data.materials
                      .find((material) => material.id === variant.material_id)
                      ?.category_ids.includes(activeCategory)
                );

                if (variants.length === 0) return null;

                return (
                  <div key={component.id}>
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-medium">
                        {component.name}
                      </h3>

                      <span className="text-xs text-[#716c63]">
                        {variants.length} pilihan
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {variants.map((variant) => {
                        const selectedCount = design.filter(
                          (item) =>
                            item.variantId === variant.id &&
                            item.componentId === component.id
                        ).length;

                        const remaining =
                          variant.stock_qty -
                          design.filter(
                            (item) => item.variantId === variant.id
                          ).length;

                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() => addVariant(component, variant)}
                            disabled={remaining <= 0}
                            className="flex min-w-0 flex-col border border-[#dedbd3] p-3 text-left transition-colors hover:border-[#302d28] disabled:opacity-40"
                          >
                            {variant.image_url ? (
                              <img
                                src={variant.image_url}
                                alt={variant.variant_name}
                                className="mb-3 aspect-square w-full bg-[#f1eee7] object-cover"
                              />
                            ) : (
                              <div
                                className="mb-3 flex aspect-square w-full items-center justify-center"
                                style={{
                                  backgroundColor:
                                    variant.color_hex ?? "#f1eee7",
                                }}
                              >
                                <span
                                  className="h-12 w-12 rounded-full border border-[#d8d3c9]"
                                  style={{
                                    backgroundColor:
                                      variant.color_hex ?? "#ffffff",
                                  }}
                                />
                              </div>
                            )}

                            <span className="w-full truncate text-sm font-medium">
                              {variant.variant_name}
                            </span>

                            {variant.color_name && (
                              <span className="mt-1 text-xs text-[#716c63]">
                                {variant.color_name}
                              </span>
                            )}

                            <span className="mt-2 text-xs text-[#716c63]">
                              {remaining > 0
                                ? `Stok ${remaining} pcs`
                                : "Habis"}
                            </span>

                            {selectedCount > 0 && (
                              <span className="mt-1 text-xs text-[#65775b]">
                                Dipilih {selectedCount}x
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
