
"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  BuilderData,
  MaterialVariant,
  ProductComponent,
} from "@/lib/types";
import {
  loadBuilderDraft,
  saveBuilderDraft,
} from "@/lib/builder-draft";
import CheckoutPanel from "./CheckoutPanel";

const rupiah = (value: number) =>
  "Rp " + new Intl.NumberFormat("id-ID").format(value);

const EXTRA_PRICE = 700;

const buttonStyle = (active = false) =>
  `border px-4 py-2 text-sm transition-colors ${
    active
      ? "border-[#302d28] bg-[#302d28] text-[#f7f5f0]"
      : "border-[#d8d3c9] bg-transparent text-[#302d28] hover:border-[#302d28]"
  }`;

const sectionStyle = "border border-[#dedbd3] bg-[#fbfaf7] p-5 sm:p-6";

type SelectedItem = {
  componentId: string;
  variantId: string;
  lengthCm?: number | null;
};

function textColor(hex: string | null) {
  if (!hex) return "#302d28";

  const color = hex.replace("#", "");
  const r = parseInt(color.slice(0, 2), 16);
  const g = parseInt(color.slice(2, 4), 16);
  const b = parseInt(color.slice(4, 6), 16);

  return (r * 299 + g * 587 + b * 114) / 1000 > 150
    ? "#302d28"
    : "#ffffff";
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

  function getSelectedCount(componentId: string) {
    return design.filter((item) => item.componentId === componentId).length;
  }

  function getComponentRule(component: ProductComponent) {
    const currentSize = size;

    if (!currentSize) {
      return {
        size_option_id: "",
        min_selected: component.min_selected,
        max_selected: component.max_selected,
        default_quantity: component.default_quantity,
        is_required: component.is_required,
      };
    }

    return (
      component.sizeRules.find(
        (rule) => rule.size_option_id === currentSize.id
      ) ?? {
        size_option_id: currentSize.id,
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
    const maxCount = rule.max_selected > 0 ? rule.max_selected : baseCount + 5;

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

    setNotice("");
  }

  function resetDesign() {
    const confirmed = window.confirm("Hapus semua pilihan material?");

    if (!confirmed) return;

    setDesigns((prev) => ({
      ...prev,
      [activeProductId]: [],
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

  const selectedCategory = materialCategories.find(
    (item) => item.id === category
  );

  const requiredComponents = visibleComponents.filter(
    (component) => component.is_required
  );

  const incompleteComponents = requiredComponents.filter(
    (component) =>
      getSelectedCount(component.id) < getComponentRule(component).default_quantity
  );

  const isVertical = product.layout === "vertical_loop";
  const previewRadiusX = isVertical ? 44 : 72;
  const previewRadiusY = 72;
  const previewCenterY = 200;
  const previewItemSize = 34;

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
                  Pilihan material akan ditampilkan di sini
                </p>
              </div>
              <span className="text-xs text-[#987653]">
                {design.length} item
              </span>
            </div>

            <div className="flex justify-center bg-[#f1eee7] p-3">
              <svg
                viewBox="0 0 400 400"
                className="h-[200px] w-[200px] max-w-full"
                role="img"
                aria-label="Pratinjau material pilihan"
              >
                {isVertical ? (
                  <ellipse
                    cx="200"
                    cy={previewCenterY}
                    rx={previewRadiusX}
                    ry={previewRadiusY}
                    fill="none"
                    stroke="#9b9488"
                    strokeWidth="2"
                    strokeOpacity="0.6"
                  />
                ) : (
                  <circle
                    cx="200"
                    cy="200"
                    r={previewRadiusX}
                    fill="none"
                    stroke="#9b9488"
                    strokeWidth="2"
                    strokeOpacity="0.6"
                  />
                )}

                {selectedVariants.map((item, index) => {
                  const angle =
                    -Math.PI / 2 +
                    (index / Math.max(selectedVariants.length, 1)) *
                      Math.PI *
                      2;

                  const x = 200 + previewRadiusX * Math.cos(angle);
                  const y = previewCenterY + previewRadiusY * Math.sin(angle);
                  const color = item.variant.color_hex ?? "#e8dfd1";
                  const isCharm = item.component.component_key.includes("charm");
                  const clipId = `preview-material-${item.index}`;

                  return (
                    <g key={`${item.variantId}-${index}`}>
                      <defs>
                        <clipPath id={clipId}>
                          {isCharm ? (
                            <rect
                              x={x - previewItemSize / 2}
                              y={y - previewItemSize / 2}
                              width={previewItemSize}
                              height={previewItemSize}
                              rx="8"
                            />
                          ) : (
                            <circle
                              cx={x}
                              cy={y}
                              r={previewItemSize / 2}
                            />
                          )}
                        </clipPath>
                      </defs>

                      {item.variant.image_url ? (
                        <image
                          href={item.variant.image_url}
                          x={x - previewItemSize / 2}
                          y={y - previewItemSize / 2}
                          width={previewItemSize}
                          height={previewItemSize}
                          preserveAspectRatio="xMidYMid slice"
                          clipPath={`url(#${clipId})`}
                        />
                      ) : isCharm ? (
                        <rect
                          x={x - previewItemSize / 2}
                          y={y - previewItemSize / 2}
                          width={previewItemSize}
                          height={previewItemSize}
                          rx="8"
                          fill={color}
                        />
                      ) : (
                        <circle
                          cx={x}
                          cy={y}
                          r={previewItemSize / 2}
                          fill={color}
                        />
                      )}

                      {isCharm ? (
                        <rect
                          x={x - previewItemSize / 2}
                          y={y - previewItemSize / 2}
                          width={previewItemSize}
                          height={previewItemSize}
                          rx="8"
                          fill="none"
                          stroke="#6e665b"
                          strokeWidth="1.5"
                        />
                      ) : (
                        <circle
                          cx={x}
                          cy={y}
                          r={previewItemSize / 2}
                          fill="none"
                          stroke="#6e665b"
                          strokeWidth="1.5"
                        />
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>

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
                        {rule.default_quantity > 0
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
              Lengkapi komposisi bawaan sebelum melanjutkan pesanan.
            </p>
          )}

          <CheckoutPanel
            batch={data.batch}
            productId={product.id}
            sizeId={size.id}
            items={design}
            components={productComponents}
            totalPrice={totalPrice}
            isLoggedIn={isLoggedIn}
          />
        </section>

        <section className="space-y-5">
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
                className={buttonStyle(category === "all")}
                onClick={() => setCategory("all")}
              >
                Semua
              </button>

              {materialCategories.map((item) => (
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

            <div className="space-y-6">
              {visibleComponents.map((component) => {
                const variants = getComponentVariants(component).filter(
                  (variant) => {
                    if (category === "all") return true;

                    return data.materials
                      .find((material) => material.id === variant.material_id)
                      ?.category_ids.includes(category);
                  }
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

          <div className={sectionStyle}>
            <h2 className="font-serif text-xl">Rincian harga</h2>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-[#716c63]">
                  Harga dasar {product.name}
                </span>
                <span>{rupiah(product.basePrice)}</span>
              </div>

              {size.priceAdjustment !== 0 && (
                <div className="flex justify-between gap-3">
                  <span className="text-[#716c63]">Penyesuaian ukuran</span>
                  <span>{rupiah(size.priceAdjustment)}</span>
                </div>
              )}

              <div className="flex justify-between gap-3">
                <span className="text-[#716c63]">
                  Item tambahan ({extraCount} × Rp700)
                </span>
                <span>{rupiah(extraCount * EXTRA_PRICE)}</span>
              </div>

              <div className="flex justify-between border-t border-[#dedbd3] pt-3 font-medium">
                <span>Total</span>
                <span>{rupiah(totalPrice)}</span>
              </div>
            </div>

            <p className="mt-3 text-xs leading-5 text-[#716c63]">
              Pilihan warna dan model material tidak mengubah harga dasar.
              Biaya tambahan hanya berlaku untuk item di luar komposisi bawaan.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
