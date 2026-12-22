-- Studio Craft: fondasi katalog material dan inventaris baru.
-- Migration additive: tabel legacy (beads, bead_categories, order_items.bead_id)
-- tetap dipertahankan agar aplikasi lama tetap berjalan selama transisi.
-- Jalankan setelah migration 006. Belum mengubah function create_order() lama.

BEGIN;

CREATE TABLE IF NOT EXISTS material_categories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text NOT NULL UNIQUE,
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS materials (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL,
  slug             text NOT NULL UNIQUE,
  description      text,
  inventory_mode   text NOT NULL DEFAULT 'piece'
    CHECK (inventory_mode IN ('piece', 'unit_length')),
  pricing_mode     text NOT NULL DEFAULT 'per_piece'
    CHECK (pricing_mode IN ('per_piece', 'per_cm')),
  is_active        boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- Satu material dapat tampil pada beberapa kategori.
CREATE TABLE IF NOT EXISTS material_category_map (
  material_id  uuid NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  category_id  uuid NOT NULL REFERENCES material_categories(id) ON DELETE CASCADE,
  sort_order   integer NOT NULL DEFAULT 0,
  PRIMARY KEY (material_id, category_id)
);

CREATE TABLE IF NOT EXISTS material_variants (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id       uuid NOT NULL REFERENCES materials(id),
  code              text NOT NULL UNIQUE,
  variant_name      text NOT NULL,
  color_name        text,
  color_hex         text CHECK (color_hex IS NULL OR color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  width_mm          numeric(6,2) CHECK (width_mm IS NULL OR width_mm > 0),
  image_url         text,
  price             integer NOT NULL DEFAULT 0 CHECK (price >= 0),
  price_configured  boolean NOT NULL DEFAULT false,
  stock_qty         integer NOT NULL DEFAULT 15 CHECK (stock_qty >= 0),
  is_active         boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (material_id, variant_name)
);
CREATE INDEX IF NOT EXISTS material_variants_material_active_idx
  ON material_variants(material_id, is_active);

-- Untuk tali: satu row = satu gulungan/potong fisik. Stok yang ditampilkan
-- sebagai pcs dihitung dari unit yang masih memiliki panjang tersisa.
CREATE TABLE IF NOT EXISTS material_stock_units (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id          uuid NOT NULL REFERENCES material_variants(id),
  stock_code          text,
  initial_length_cm   numeric(8,2) NOT NULL CHECK (initial_length_cm > 0),
  remaining_length_cm numeric(8,2) NOT NULL CHECK (remaining_length_cm >= 0),
  status              text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'depleted', 'retired')),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CHECK (remaining_length_cm <= initial_length_cm),
  UNIQUE (variant_id, stock_code)
);
CREATE INDEX IF NOT EXISTS material_stock_units_available_idx
  ON material_stock_units(variant_id, created_at)
  WHERE status = 'available';

CREATE TABLE IF NOT EXISTS product_components (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_type_id  uuid NOT NULL REFERENCES product_types(id) ON DELETE CASCADE,
  component_key    text NOT NULL,
  name             text NOT NULL,
  selection_mode   text NOT NULL DEFAULT 'customer_choice'
    CHECK (selection_mode IN ('customer_choice', 'automatic_selectable', 'automatic_fixed')),
  is_required      boolean NOT NULL DEFAULT true,
  min_selected     integer NOT NULL DEFAULT 0 CHECK (min_selected >= 0),
  max_selected     integer NOT NULL DEFAULT 1 CHECK (max_selected >= min_selected),
  default_quantity integer NOT NULL DEFAULT 1 CHECK (default_quantity > 0),
  sort_order       integer NOT NULL DEFAULT 0,
  is_active        boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_type_id, component_key)
);

CREATE TABLE IF NOT EXISTS component_options (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  component_id uuid NOT NULL REFERENCES product_components(id) ON DELETE CASCADE,
  variant_id  uuid NOT NULL REFERENCES material_variants(id),
  is_default  boolean NOT NULL DEFAULT false,
  is_active   boolean NOT NULL DEFAULT true,
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (component_id, variant_id)
);
CREATE INDEX IF NOT EXISTS component_options_variant_idx ON component_options(variant_id);

-- Pemetaan sementara agar data beads lama dapat dipindahkan setelah katalog baru
-- diverifikasi. Tidak ada mapping otomatis yang menebak identitas material.
CREATE TABLE IF NOT EXISTS legacy_bead_map (
  bead_id     uuid PRIMARY KEY REFERENCES beads(id) ON DELETE RESTRICT,
  variant_id  uuid NOT NULL UNIQUE REFERENCES material_variants(id) ON DELETE RESTRICT,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Riwayat stok baru. Quantity dipakai untuk pcs; length_change_cm dipakai
-- untuk pemakaian/pengembalian potongan tali dari unit fisik tertentu.
CREATE TABLE IF NOT EXISTS material_stock_movements (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id        uuid NOT NULL REFERENCES material_variants(id),
  stock_unit_id     uuid REFERENCES material_stock_units(id),
  order_id          uuid REFERENCES orders(id) ON DELETE SET NULL,
  order_item_id     uuid,
  quantity_change   integer NOT NULL DEFAULT 0,
  length_change_cm  numeric(8,2) NOT NULL DEFAULT 0,
  reason            text NOT NULL CHECK (reason IN (
    'initial', 'restock', 'adjustment', 'order_reserve', 'order_release')),
  note              text,
  created_by        uuid REFERENCES admins(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (quantity_change <> 0 OR length_change_cm <> 0)
);
CREATE INDEX IF NOT EXISTS material_stock_movements_variant_idx
  ON material_stock_movements(variant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS material_stock_movements_order_idx
  ON material_stock_movements(order_id);

-- Tambahkan kolom kompatibilitas pada order_items. Sumber lama tetap valid;
-- item baru dapat menunjuk material_variant_id dan menyimpan snapshot.
ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS material_variant_id uuid REFERENCES material_variants(id),
  ADD COLUMN IF NOT EXISTS component_id uuid REFERENCES product_components(id),
  ADD COLUMN IF NOT EXISTS quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  ADD COLUMN IF NOT EXISTS length_cm numeric(8,2) CHECK (length_cm IS NULL OR length_cm > 0),
  ADD COLUMN IF NOT EXISTS is_automatic boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS snapshot_name text,
  ADD COLUMN IF NOT EXISTS snapshot_material text,
  ADD COLUMN IF NOT EXISTS snapshot_variant text,
  ADD COLUMN IF NOT EXISTS snapshot_color text,
  ADD COLUMN IF NOT EXISTS snapshot_image_url text;

ALTER TABLE order_items DROP CONSTRAINT IF EXISTS item_has_one_source;
ALTER TABLE order_items DROP CONSTRAINT IF EXISTS order_items_one_source_v2;
ALTER TABLE order_items ADD CONSTRAINT order_items_one_source_v2
  CHECK (num_nonnulls(bead_id, custom_upload_id, material_variant_id) = 1);

CREATE INDEX IF NOT EXISTS order_items_material_variant_idx
  ON order_items(material_variant_id);

-- Setiap update unit tali menjaga statusnya konsisten dengan panjang tersisa.
CREATE OR REPLACE FUNCTION set_material_stock_unit_status() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.remaining_length_cm <= 0 THEN
    NEW.status := 'depleted';
  ELSIF NEW.status = 'depleted' THEN
    NEW.status := 'available';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS material_stock_units_status_trigger ON material_stock_units;
CREATE TRIGGER material_stock_units_status_trigger
BEFORE INSERT OR UPDATE OF remaining_length_cm, status ON material_stock_units
FOR EACH ROW EXECUTE FUNCTION set_material_stock_unit_status();

-- Stock_qty untuk material unit_length adalah jumlah unit fisik yang masih
-- memiliki sisa panjang. Untuk material piece, stock_qty tetap dikelola langsung.
CREATE OR REPLACE FUNCTION sync_material_variant_unit_stock() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_variant_id uuid;
BEGIN
  v_variant_id := COALESCE(NEW.variant_id, OLD.variant_id);
  UPDATE material_variants mv
     SET stock_qty = (
       SELECT count(*)::integer
         FROM material_stock_units su
        WHERE su.variant_id = v_variant_id AND su.status = 'available'
     ),
         updated_at = now()
   WHERE mv.id = v_variant_id;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS material_stock_units_sync_qty_trigger ON material_stock_units;
CREATE TRIGGER material_stock_units_sync_qty_trigger
AFTER INSERT OR UPDATE OR DELETE ON material_stock_units
FOR EACH ROW EXECUTE FUNCTION sync_material_variant_unit_stock();

COMMIT;
