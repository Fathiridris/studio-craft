BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  full_name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'admin' CHECK (role = 'admin'),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX admins_email_lower_idx ON admins (lower(email));

CREATE TABLE admin_login_throttle (
  email text PRIMARY KEY,
  failed_count integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  window_start timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  full_name text NOT NULL,
  phone text,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX customers_email_lower_idx ON customers (lower(email));

CREATE TABLE customer_sessions (
  token_hash text PRIMARY KEY,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_sessions_customer_idx ON customer_sessions(customer_id);
CREATE INDEX customer_sessions_expiry_idx ON customer_sessions(expires_at);

CREATE TABLE customer_password_resets (
  token_hash text PRIMARY KEY,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customer_password_resets_customer_idx ON customer_password_resets(customer_id, created_at);

CREATE TABLE password_reset_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX password_reset_requests_email_idx ON password_reset_requests(email, created_at);
CREATE INDEX password_reset_requests_processed_idx ON password_reset_requests(processed_at, created_at);

CREATE TABLE product_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  layout text NOT NULL CHECK (layout IN ('circle', 'vertical_loop')),
  base_price integer NOT NULL DEFAULT 0 CHECK (base_price >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE size_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_type_id uuid NOT NULL REFERENCES product_types(id),
  label text NOT NULL,
  length_mm integer CHECK (length_mm > 0),
  max_items integer CHECK (max_items > 0),
  price_adjustment integer NOT NULL DEFAULT 0,
  stock_length_extra_cm numeric(8,2) NOT NULL DEFAULT 0 CHECK (stock_length_extra_cm >= 0),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_type_id, label),
  UNIQUE (id, product_type_id)
);

CREATE TABLE preorder_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  open_at timestamptz NOT NULL,
  close_at timestamptz NOT NULL,
  estimated_ready_at date,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (close_at > open_at)
);

CREATE TABLE payment_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton boolean NOT NULL DEFAULT true UNIQUE CHECK (singleton),
  merchant_name text NOT NULL,
  qris_image_url text NOT NULL DEFAULT '',
  instructions text,
  qris_expiry_hours integer NOT NULL DEFAULT 24 CHECK (qris_expiry_hours > 0),
  cash_expiry_hours integer NOT NULL DEFAULT 336 CHECK (cash_expiry_hours > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE material_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  inventory_mode text NOT NULL DEFAULT 'piece' CHECK (inventory_mode IN ('piece', 'unit_length')),
  pricing_mode text NOT NULL DEFAULT 'per_piece' CHECK (pricing_mode IN ('per_piece', 'per_cm')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE material_category_map (
  material_id uuid NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES material_categories(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (material_id, category_id)
);

CREATE TABLE material_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id uuid NOT NULL REFERENCES materials(id),
  code text NOT NULL UNIQUE,
  variant_name text NOT NULL,
  color_name text,
  color_hex text CHECK (color_hex IS NULL OR color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  width_mm numeric(6,2) CHECK (width_mm IS NULL OR width_mm > 0),
  image_url text,
  price integer NOT NULL DEFAULT 0 CHECK (price >= 0),
  price_configured boolean NOT NULL DEFAULT false,
  stock_qty integer NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (material_id, variant_name)
);
CREATE INDEX material_variants_material_active_idx ON material_variants(material_id, is_active);

CREATE TABLE material_stock_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL REFERENCES material_variants(id),
  stock_code text,
  initial_length_cm numeric(8,2) NOT NULL CHECK (initial_length_cm > 0),
  remaining_length_cm numeric(8,2) NOT NULL CHECK (remaining_length_cm >= 0),
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'depleted', 'retired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (remaining_length_cm <= initial_length_cm),
  UNIQUE (variant_id, stock_code)
);
CREATE INDEX material_stock_units_available_idx ON material_stock_units(variant_id, created_at) WHERE status = 'available';

CREATE TABLE product_components (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_type_id uuid NOT NULL REFERENCES product_types(id) ON DELETE CASCADE,
  component_key text NOT NULL,
  name text NOT NULL,
  selection_mode text NOT NULL DEFAULT 'customer_choice' CHECK (selection_mode IN ('customer_choice', 'automatic_selectable', 'automatic_fixed')),
  requires_stock boolean NOT NULL DEFAULT true,
  is_required boolean NOT NULL DEFAULT true,
  min_selected integer NOT NULL DEFAULT 0 CHECK (min_selected >= 0),
  max_selected integer NOT NULL DEFAULT 1 CHECK (max_selected >= min_selected),
  default_quantity integer NOT NULL DEFAULT 1 CHECK (default_quantity > 0),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_type_id, component_key),
  CHECK (default_quantity <= max_selected)
);

CREATE TABLE component_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  component_id uuid NOT NULL REFERENCES product_components(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES material_variants(id),
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  default_length_cm numeric(8,2) CHECK (default_length_cm IS NULL OR default_length_cm > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (component_id, variant_id)
);
CREATE INDEX component_options_variant_idx ON component_options(variant_id);
CREATE UNIQUE INDEX component_options_one_default_idx ON component_options(component_id) WHERE is_default = true;

CREATE TABLE size_component_rules (
  size_option_id uuid NOT NULL REFERENCES size_options(id) ON DELETE CASCADE,
  component_id uuid NOT NULL REFERENCES product_components(id) ON DELETE CASCADE,
  is_required boolean NOT NULL DEFAULT true,
  min_selected integer NOT NULL DEFAULT 0 CHECK (min_selected >= 0),
  max_selected integer NOT NULL DEFAULT 1 CHECK (max_selected >= min_selected),
  default_quantity integer NOT NULL DEFAULT 1 CHECK (default_quantity > 0),
  PRIMARY KEY (size_option_id, component_id),
  CHECK (default_quantity <= max_selected)
);
CREATE INDEX size_component_rules_component_idx ON size_component_rules(component_id);

CREATE FUNCTION validate_size_component_rule() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_size_product uuid; v_component_product uuid;
BEGIN
  SELECT product_type_id INTO v_size_product FROM size_options WHERE id = NEW.size_option_id;
  SELECT product_type_id INTO v_component_product FROM product_components WHERE id = NEW.component_id;
  IF v_size_product IS NULL OR v_component_product IS NULL OR v_size_product <> v_component_product THEN
    RAISE EXCEPTION 'SIZE_COMPONENT_PRODUCT_MISMATCH';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER size_component_rules_validate_trigger
BEFORE INSERT OR UPDATE OF size_option_id, component_id ON size_component_rules
FOR EACH ROW EXECUTE FUNCTION validate_size_component_rule();

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code text NOT NULL UNIQUE,
  batch_id uuid NOT NULL REFERENCES preorder_batches(id),
  product_type_id uuid NOT NULL REFERENCES product_types(id),
  size_option_id uuid NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_note text,
  product_quantity integer NOT NULL DEFAULT 1 CHECK (product_quantity > 0),
  total_price integer NOT NULL CHECK (total_price >= 0),
  payment_method text NOT NULL CHECK (payment_method IN ('cash', 'qris')),
  status text NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment', 'awaiting_verification', 'confirmed', 'in_production', 'ready', 'completed', 'expired', 'cancelled')),
  expires_at timestamptz,
  paid_at timestamptz,
  stock_released_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (size_option_id, product_type_id) REFERENCES size_options(id, product_type_id)
);
CREATE INDEX orders_batch_idx ON orders(batch_id);
CREATE INDEX orders_status_idx ON orders(status);
CREATE INDEX orders_phone_idx ON orders(customer_phone);
CREATE INDEX orders_customer_idx ON orders(customer_id, created_at DESC);
CREATE INDEX orders_expiry_idx ON orders(expires_at) WHERE status = 'pending_payment';

CREATE TABLE custom_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  image_url text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  price integer CHECK (price >= 0),
  reviewed_by uuid REFERENCES admins(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX custom_uploads_order_idx ON custom_uploads(order_id);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position >= 1),
  material_variant_id uuid REFERENCES material_variants(id),
  component_id uuid REFERENCES product_components(id),
  custom_upload_id uuid REFERENCES custom_uploads(id),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  length_cm numeric(8,2) CHECK (length_cm IS NULL OR length_cm > 0),
  is_automatic boolean NOT NULL DEFAULT false,
  extra_quantity integer NOT NULL DEFAULT 0 CHECK (extra_quantity >= 0),
  extra_charge integer NOT NULL DEFAULT 0 CHECK (extra_charge >= 0),
  snapshot_name text,
  snapshot_material text,
  snapshot_variant text,
  snapshot_color text,
  snapshot_color_hex text,
  snapshot_image_url text,
  snapshot_width_mm numeric(6,2),
  snapshot_inventory_mode text,
  snapshot_pricing_mode text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, position),
  CHECK (
    (material_variant_id IS NOT NULL AND component_id IS NOT NULL AND custom_upload_id IS NULL)
    OR (material_variant_id IS NULL AND component_id IS NULL AND custom_upload_id IS NOT NULL)
    OR (material_variant_id IS NULL AND component_id IS NOT NULL AND custom_upload_id IS NULL)
  ),
  CHECK (extra_charge = extra_quantity * 700)
);
CREATE INDEX order_items_order_idx ON order_items(order_id);
CREATE INDEX order_items_material_variant_idx ON order_items(material_variant_id);
CREATE INDEX order_items_component_idx ON order_items(component_id);
CREATE INDEX order_items_custom_upload_idx ON order_items(custom_upload_id);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  method text NOT NULL CHECK (method IN ('cash', 'qris')),
  amount integer NOT NULL CHECK (amount >= 0),
  proof_url text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  verified_by uuid REFERENCES admins(id),
  verified_at timestamptz,
  reject_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_order_idx ON payments(order_id);
CREATE INDEX payments_status_idx ON payments(status);

CREATE TABLE order_status_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  changed_by uuid REFERENCES admins(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_status_logs_order_idx ON order_status_logs(order_id, created_at);

CREATE TABLE material_stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL REFERENCES material_variants(id),
  stock_unit_id uuid REFERENCES material_stock_units(id),
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  order_item_id uuid REFERENCES order_items(id) ON DELETE SET NULL,
  quantity_change integer NOT NULL DEFAULT 0,
  length_change_cm numeric(8,2) NOT NULL DEFAULT 0,
  reason text NOT NULL CHECK (reason IN ('initial', 'restock', 'adjustment', 'order_reserve', 'order_release')),
  note text,
  created_by uuid REFERENCES admins(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((quantity_change <> 0 AND length_change_cm = 0) OR (quantity_change = 0 AND length_change_cm <> 0))
);
CREATE INDEX material_stock_movements_variant_idx ON material_stock_movements(variant_id, created_at DESC);
CREATE INDEX material_stock_movements_order_idx ON material_stock_movements(order_id);
CREATE INDEX material_stock_movements_item_idx ON material_stock_movements(order_item_id);
CREATE INDEX material_stock_movements_unit_idx ON material_stock_movements(stock_unit_id);
CREATE UNIQUE INDEX material_stock_movements_piece_reserve_uidx ON material_stock_movements(order_item_id) WHERE reason = 'order_reserve' AND stock_unit_id IS NULL AND order_item_id IS NOT NULL;
CREATE UNIQUE INDEX material_stock_movements_piece_release_uidx ON material_stock_movements(order_item_id) WHERE reason = 'order_release' AND stock_unit_id IS NULL AND order_item_id IS NOT NULL;
CREATE UNIQUE INDEX material_stock_movements_length_reserve_uidx ON material_stock_movements(order_item_id, stock_unit_id) WHERE reason = 'order_reserve' AND stock_unit_id IS NOT NULL AND order_item_id IS NOT NULL;
CREATE UNIQUE INDEX material_stock_movements_length_release_uidx ON material_stock_movements(order_item_id, stock_unit_id) WHERE reason = 'order_release' AND stock_unit_id IS NOT NULL AND order_item_id IS NOT NULL;

CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END;
$$;

CREATE FUNCTION generate_order_code() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  bytes bytea;
  i integer;
BEGIN
  LOOP
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    code := 'SC-';
    FOR i IN 0..5 LOOP code := code || substr(chars, 1 + (get_byte(bytes, i) % 32), 1); END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM orders WHERE order_code = code);
  END LOOP;
  RETURN code;
END;
$$;

CREATE FUNCTION set_material_stock_unit_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> 'retired' THEN
    IF NEW.remaining_length_cm <= 0 THEN
      NEW.status := 'depleted';
    ELSIF TG_OP = 'INSERT' OR OLD.status = 'depleted' THEN
      NEW.status := 'available';
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE FUNCTION sync_material_variant_unit_stock() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE old_variant_id uuid; new_variant_id uuid;
BEGIN
  IF TG_OP <> 'INSERT' THEN old_variant_id := OLD.variant_id; END IF;
  IF TG_OP <> 'DELETE' THEN new_variant_id := NEW.variant_id; END IF;
  IF old_variant_id IS NOT NULL THEN
    UPDATE material_variants mv SET stock_qty = (
      SELECT count(*)::integer FROM material_stock_units su WHERE su.variant_id = old_variant_id AND su.status = 'available'
    ) FROM materials m WHERE mv.id = old_variant_id AND m.id = mv.material_id AND m.inventory_mode = 'unit_length';
  END IF;
  IF new_variant_id IS NOT NULL THEN
    UPDATE material_variants mv SET stock_qty = (
      SELECT count(*)::integer FROM material_stock_units su WHERE su.variant_id = new_variant_id AND su.status = 'available'
    ) FROM materials m WHERE mv.id = new_variant_id AND m.id = mv.material_id AND m.inventory_mode = 'unit_length';
  END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION deduct_material_stock(
  p_order_id uuid, p_order_item_id uuid, p_variant_id uuid,
  p_product_quantity integer, p_component_quantity integer, p_length_cm numeric DEFAULT NULL
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_mode text; v_total bigint; v_total_length numeric(14,2);
  v_remaining numeric(14,2); v_take numeric(14,2); r record;
BEGIN
  IF p_product_quantity IS NULL OR p_component_quantity IS NULL OR p_product_quantity <= 0 OR p_component_quantity <= 0 THEN RAISE EXCEPTION 'INVALID_QUANTITY'; END IF;
  IF EXISTS (SELECT 1 FROM material_stock_movements WHERE order_item_id = p_order_item_id AND reason = 'order_reserve') THEN RAISE EXCEPTION 'DUPLICATE_RESERVATION'; END IF;
  SELECT m.inventory_mode INTO v_mode
  FROM material_variants mv JOIN materials m ON m.id = mv.material_id
  WHERE mv.id = p_variant_id AND mv.is_active AND m.is_active
  FOR UPDATE OF mv, m;
  IF NOT FOUND THEN RAISE EXCEPTION 'VARIANT_NOT_FOUND'; END IF;
  IF v_mode = 'piece' THEN
    IF p_length_cm IS NOT NULL THEN RAISE EXCEPTION 'INVALID_LENGTH_FOR_PIECE'; END IF;
    v_total := p_product_quantity::bigint * p_component_quantity::bigint;
    IF v_total > 2147483647 THEN RAISE EXCEPTION 'INVALID_QUANTITY'; END IF;
    UPDATE material_variants SET stock_qty = stock_qty - v_total::integer WHERE id = p_variant_id AND stock_qty >= v_total;
    IF NOT FOUND THEN RAISE EXCEPTION 'STOCK_INSUFFICIENT:%', p_variant_id; END IF;
    INSERT INTO material_stock_movements(variant_id, order_id, order_item_id, quantity_change, reason)
    VALUES (p_variant_id, p_order_id, p_order_item_id, -v_total::integer, 'order_reserve');
  ELSE
    IF p_length_cm IS NULL OR p_length_cm <= 0 THEN RAISE EXCEPTION 'INVALID_LENGTH'; END IF;
    v_total_length := p_product_quantity::numeric * p_component_quantity::numeric * p_length_cm;
    v_remaining := v_total_length;
    FOR r IN SELECT id, remaining_length_cm FROM material_stock_units WHERE variant_id = p_variant_id AND status = 'available' AND remaining_length_cm > 0 ORDER BY created_at, id FOR UPDATE LOOP
      EXIT WHEN v_remaining <= 0;
      v_take := LEAST(r.remaining_length_cm, v_remaining);
      UPDATE material_stock_units SET remaining_length_cm = remaining_length_cm - v_take WHERE id = r.id;
      INSERT INTO material_stock_movements(variant_id, stock_unit_id, order_id, order_item_id, length_change_cm, reason)
      VALUES (p_variant_id, r.id, p_order_id, p_order_item_id, -v_take, 'order_reserve');
      v_remaining := v_remaining - v_take;
    END LOOP;
    IF v_remaining > 0 THEN RAISE EXCEPTION 'STOCK_LENGTH_INSUFFICIENT:%', p_variant_id; END IF;
  END IF;
END;
$$;

CREATE FUNCTION release_order_stock(p_order_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_released_at timestamptz; r record; v_delta bigint; v_length_delta numeric(14,2);
BEGIN
  SELECT stock_released_at INTO v_released_at FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF v_released_at IS NOT NULL THEN RETURN; END IF;
  FOR r IN
    SELECT sm.order_item_id, sm.variant_id,
      SUM(CASE WHEN sm.reason = 'order_reserve' THEN -sm.quantity_change ELSE 0 END) AS reserved,
      SUM(CASE WHEN sm.reason = 'order_release' THEN sm.quantity_change ELSE 0 END) AS released
    FROM material_stock_movements sm
    WHERE sm.order_id = p_order_id AND sm.stock_unit_id IS NULL AND sm.order_item_id IS NOT NULL AND sm.reason IN ('order_reserve','order_release')
    GROUP BY sm.order_item_id, sm.variant_id ORDER BY sm.variant_id, sm.order_item_id
  LOOP
    v_delta := r.reserved - r.released;
    IF v_delta < 0 OR v_delta > 2147483647 THEN RAISE EXCEPTION 'INVALID_STOCK_RELEASE'; END IF;
    IF v_delta > 0 THEN
      UPDATE material_variants SET stock_qty = stock_qty + v_delta::integer WHERE id = r.variant_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'VARIANT_NOT_FOUND'; END IF;
      INSERT INTO material_stock_movements(variant_id, order_id, order_item_id, quantity_change, reason)
      VALUES (r.variant_id, p_order_id, r.order_item_id, v_delta::integer, 'order_release');
    END IF;
  END LOOP;
  FOR r IN
    SELECT sm.order_item_id, sm.variant_id, sm.stock_unit_id,
      SUM(CASE WHEN sm.reason = 'order_reserve' THEN -sm.length_change_cm ELSE 0 END) AS reserved,
      SUM(CASE WHEN sm.reason = 'order_release' THEN sm.length_change_cm ELSE 0 END) AS released
    FROM material_stock_movements sm
    WHERE sm.order_id = p_order_id AND sm.stock_unit_id IS NOT NULL AND sm.order_item_id IS NOT NULL AND sm.reason IN ('order_reserve','order_release')
    GROUP BY sm.order_item_id, sm.variant_id, sm.stock_unit_id ORDER BY sm.variant_id, sm.stock_unit_id, sm.order_item_id
  LOOP
    v_length_delta := r.reserved - r.released;
    IF v_length_delta < 0 THEN RAISE EXCEPTION 'INVALID_STOCK_LENGTH_RELEASE'; END IF;
    IF v_length_delta > 0 THEN
      UPDATE material_stock_units SET remaining_length_cm = remaining_length_cm + v_length_delta
      WHERE id = r.stock_unit_id AND variant_id = r.variant_id AND remaining_length_cm + v_length_delta <= initial_length_cm;
      IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_STOCK_LENGTH_RELEASE'; END IF;
      INSERT INTO material_stock_movements(variant_id, stock_unit_id, order_id, order_item_id, length_change_cm, reason)
      VALUES (r.variant_id, r.stock_unit_id, p_order_id, r.order_item_id, v_length_delta, 'order_release');
    END IF;
  END LOOP;
  UPDATE orders SET stock_released_at = now() WHERE id = p_order_id;
END;
$$;

CREATE FUNCTION create_material_order(
  p_batch_id uuid, p_product_type_id uuid, p_size_option_id uuid,
  p_product_quantity integer, p_customer_name text, p_customer_phone text,
  p_customer_note text, p_payment_method text, p_items jsonb, p_customer_id uuid DEFAULT NULL
) RETURNS TABLE(created_order_id uuid, created_order_code text, created_total_price integer, created_expires_at timestamptz)
LANGUAGE plpgsql AS $$
DECLARE
  v_batch preorder_batches%ROWTYPE; v_base_price integer; v_size_adjustment integer;
  v_size_stock_length numeric(8,2); v_extra_count integer := 0;
  v_per_product_total bigint; v_order_total bigint; v_expiry_hours integer;
  v_expires_at timestamptz; v_order_id uuid; v_order_code text;
  v_item record; v_component record; v_default_qty integer; v_extra integer;
  v_position integer := 0; v_item_id uuid; v_variant record;
BEGIN
  IF p_product_quantity IS NULL OR p_product_quantity <= 0 THEN RAISE EXCEPTION 'INVALID_PRODUCT_QUANTITY'; END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN RAISE EXCEPTION 'EMPTY_DESIGN'; END IF;
  IF p_payment_method NOT IN ('cash','qris') THEN RAISE EXCEPTION 'INVALID_PAYMENT_METHOD'; END IF;
  IF btrim(COALESCE(p_customer_name,'')) = '' OR btrim(COALESCE(p_customer_phone,'')) = '' THEN RAISE EXCEPTION 'CUSTOMER_REQUIRED'; END IF;

  SELECT * INTO v_batch FROM preorder_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND OR v_batch.status <> 'open' THEN RAISE EXCEPTION 'BATCH_CLOSED'; END IF;

  SELECT pt.base_price, so.price_adjustment,
    CASE
      WHEN so.length_mm IS NOT NULL THEN so.length_mm::numeric / 10 + so.stock_length_extra_cm
      ELSE NULL
    END
  INTO v_base_price, v_size_adjustment, v_size_stock_length
  FROM product_types pt JOIN size_options so ON so.product_type_id = pt.id
  WHERE pt.id = p_product_type_id AND so.id = p_size_option_id AND pt.is_active AND so.is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_PRODUCT_OR_SIZE'; END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_items) AS x(component_id uuid, variant_id uuid, quantity integer, length_cm numeric, is_automatic boolean)
    WHERE component_id IS NULL OR quantity IS NULL OR quantity <= 0 OR (length_cm IS NOT NULL AND length_cm <= 0)
  ) THEN RAISE EXCEPTION 'INVALID_ORDER_ITEM'; END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_items) AS x(component_id uuid, variant_id uuid, quantity integer, length_cm numeric, is_automatic boolean)
    LEFT JOIN product_components pc ON pc.id = x.component_id AND pc.product_type_id = p_product_type_id AND pc.is_active
    WHERE pc.id IS NULL
  ) THEN RAISE EXCEPTION 'INVALID_COMPONENT'; END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_items) AS x(component_id uuid, variant_id uuid, quantity integer, length_cm numeric, is_automatic boolean)
    JOIN product_components pc ON pc.id = x.component_id
    WHERE (pc.requires_stock AND x.variant_id IS NULL) OR (NOT pc.requires_stock AND x.variant_id IS NOT NULL)
  ) THEN RAISE EXCEPTION 'INVALID_COMPONENT_STOCK_MODE'; END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_items) AS x(component_id uuid, variant_id uuid, quantity integer, length_cm numeric, is_automatic boolean)
    JOIN product_components pc ON pc.id = x.component_id
    LEFT JOIN component_options co ON co.component_id = x.component_id AND co.variant_id = x.variant_id AND co.is_active
    WHERE pc.requires_stock AND co.id IS NULL
  ) THEN RAISE EXCEPTION 'INVALID_COMPONENT_OPTION'; END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_items) AS x(component_id uuid, variant_id uuid, quantity integer, length_cm numeric, is_automatic boolean)
    JOIN product_components pc ON pc.id = x.component_id
    LEFT JOIN component_options co ON co.component_id = x.component_id AND co.variant_id = x.variant_id AND co.is_active
    WHERE pc.selection_mode = 'automatic_fixed'
      AND (x.is_automatic IS DISTINCT FROM true OR (pc.requires_stock AND co.is_default IS DISTINCT FROM true))
  ) THEN RAISE EXCEPTION 'AUTOMATIC_FIXED_OPTION_REQUIRED'; END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_items) AS x(component_id uuid, variant_id uuid, quantity integer, length_cm numeric, is_automatic boolean)
    JOIN product_components pc ON pc.id = x.component_id
    WHERE NOT pc.requires_stock AND x.length_cm IS NOT NULL
  ) THEN RAISE EXCEPTION 'INVALID_LENGTH_FOR_NON_STOCK_COMPONENT'; END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_items) AS x(component_id uuid, variant_id uuid, quantity integer, length_cm numeric, is_automatic boolean)
    JOIN material_variants mv ON mv.id = x.variant_id
    JOIN materials m ON m.id = mv.material_id
    WHERE NOT mv.is_active OR NOT m.is_active
      OR (m.inventory_mode = 'piece' AND x.length_cm IS NOT NULL)
      OR (m.inventory_mode = 'unit_length' AND (x.length_cm IS NULL OR x.length_cm <= 0))
      OR (m.inventory_mode = 'unit_length' AND v_size_stock_length IS NOT NULL AND x.length_cm <> v_size_stock_length)
  ) THEN RAISE EXCEPTION 'INVALID_MATERIAL_LENGTH'; END IF;

  FOR v_component IN
    SELECT pc.id, pc.requires_stock,
      COALESCE(scr.min_selected, pc.min_selected) AS min_selected,
      COALESCE(scr.max_selected, pc.max_selected) AS max_selected,
      COALESCE(scr.default_quantity, pc.default_quantity) AS default_quantity,
      COALESCE(scr.is_required, pc.is_required) AS is_required,
      COALESCE(SUM(x.quantity),0)::integer AS selected
    FROM product_components pc
    LEFT JOIN size_component_rules scr ON scr.component_id = pc.id AND scr.size_option_id = p_size_option_id
    LEFT JOIN jsonb_to_recordset(p_items) AS x(component_id uuid, variant_id uuid, quantity integer, length_cm numeric, is_automatic boolean) ON x.component_id = pc.id
    WHERE pc.product_type_id = p_product_type_id AND pc.is_active
    GROUP BY pc.id, pc.requires_stock, scr.min_selected, scr.max_selected, scr.default_quantity, scr.is_required,
             pc.min_selected, pc.max_selected, pc.default_quantity, pc.is_required
  LOOP
    IF v_component.selected > v_component.max_selected THEN RAISE EXCEPTION 'COMPONENT_MAX_EXCEEDED:%', v_component.id; END IF;
    IF v_component.selected < v_component.min_selected OR (v_component.is_required AND v_component.selected = 0) THEN RAISE EXCEPTION 'COMPONENT_MIN_NOT_MET:%', v_component.id; END IF;
    v_extra_count := v_extra_count + GREATEST(0, v_component.selected - v_component.default_quantity);
  END LOOP;

  v_per_product_total := v_base_price::bigint + v_size_adjustment::bigint + v_extra_count::bigint * 700;
  v_order_total := v_per_product_total * p_product_quantity;
  IF v_order_total < 0 OR v_order_total > 2147483647 THEN RAISE EXCEPTION 'ORDER_TOTAL_OUT_OF_RANGE'; END IF;

  IF p_payment_method = 'qris' THEN
    SELECT qris_expiry_hours INTO v_expiry_hours FROM payment_settings WHERE singleton = true;
    v_expires_at := now() + make_interval(hours => COALESCE(v_expiry_hours,24));
  ELSE
    v_expires_at := v_batch.close_at;
  END IF;

  v_order_code := generate_order_code();
  INSERT INTO orders(order_code,batch_id,product_type_id,size_option_id,customer_id,customer_name,customer_phone,customer_note,product_quantity,total_price,payment_method,status,expires_at)
  VALUES(v_order_code,p_batch_id,p_product_type_id,p_size_option_id,p_customer_id,btrim(p_customer_name),btrim(p_customer_phone),NULLIF(btrim(COALESCE(p_customer_note,'')),''),p_product_quantity,v_order_total::integer,p_payment_method,'pending_payment',v_expires_at)
  RETURNING id INTO v_order_id;

  FOR v_item IN
    SELECT
      (e.item->>'component_id')::uuid AS component_id,
      NULLIF(e.item->>'variant_id','')::uuid AS variant_id,
      (e.item->>'quantity')::integer AS quantity,
      NULLIF(e.item->>'length_cm','')::numeric AS length_cm,
      COALESCE((e.item->>'is_automatic')::boolean,false) AS is_automatic,
      e.ordinality AS item_order
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS e(item, ordinality)
    ORDER BY e.ordinality
  LOOP
    SELECT COALESCE(scr.default_quantity,pc.default_quantity) INTO v_default_qty
    FROM product_components pc LEFT JOIN size_component_rules scr ON scr.component_id = pc.id AND scr.size_option_id = p_size_option_id
    WHERE pc.id = v_item.component_id;

    SELECT COALESCE(SUM((e.item->>'quantity')::integer),0)::integer INTO v_extra
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS e(item, ordinality)
    WHERE (e.item->>'component_id')::uuid = v_item.component_id
      AND e.ordinality < v_item.item_order;
    v_extra := GREATEST(0, v_extra + v_item.quantity - v_default_qty)
             - GREATEST(0, v_extra - v_default_qty);

    IF v_item.variant_id IS NULL THEN
      SELECT pc.name AS component_name INTO v_variant FROM product_components pc WHERE pc.id = v_item.component_id;
      v_position := v_position + 1;
      INSERT INTO order_items(order_id,position,component_id,quantity,is_automatic,extra_quantity,extra_charge,snapshot_name)
      VALUES(v_order_id,v_position,v_item.component_id,v_item.quantity,COALESCE(v_item.is_automatic,false),v_extra,v_extra*700,v_variant.component_name);
    ELSE
      SELECT mv.id AS variant_id,mv.variant_name,mv.color_name,mv.color_hex,mv.image_url,mv.width_mm,
             m.name AS material_name,m.inventory_mode,m.pricing_mode,pc.name AS component_name
      INTO v_variant
      FROM material_variants mv JOIN materials m ON m.id = mv.material_id
      JOIN component_options co ON co.variant_id = mv.id AND co.component_id = v_item.component_id
      JOIN product_components pc ON pc.id = co.component_id
      WHERE mv.id = v_item.variant_id;
      IF NOT FOUND THEN RAISE EXCEPTION 'VARIANT_NOT_FOUND'; END IF;
      v_position := v_position + 1;
      INSERT INTO order_items(order_id,position,material_variant_id,component_id,quantity,length_cm,is_automatic,extra_quantity,extra_charge,snapshot_name,snapshot_material,snapshot_variant,snapshot_color,snapshot_color_hex,snapshot_image_url,snapshot_width_mm,snapshot_inventory_mode,snapshot_pricing_mode)
      VALUES(v_order_id,v_position,v_item.variant_id,v_item.component_id,v_item.quantity,v_item.length_cm,COALESCE(v_item.is_automatic,false),v_extra,v_extra*700,v_variant.component_name,v_variant.material_name,v_variant.variant_name,v_variant.color_name,v_variant.color_hex,v_variant.image_url,v_variant.width_mm,v_variant.inventory_mode,v_variant.pricing_mode)
      RETURNING id INTO v_item_id;
      PERFORM deduct_material_stock(v_order_id,v_item_id,v_item.variant_id,p_product_quantity,v_item.quantity,v_item.length_cm);
    END IF;
  END LOOP;

  INSERT INTO payments(order_id,method,amount,status) VALUES(v_order_id,p_payment_method,v_order_total::integer,'pending');
  INSERT INTO order_status_logs(order_id,from_status,to_status) VALUES(v_order_id,NULL,'pending_payment');
  RETURN QUERY SELECT v_order_id,v_order_code,v_order_total::integer,v_expires_at;
END;
$$;

CREATE FUNCTION change_order_status(p_order_id uuid,p_to_status text,p_admin_id uuid DEFAULT NULL,p_reason text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_from text; v_payment_method text; v_valid boolean;
BEGIN
  SELECT status,payment_method INTO v_from,v_payment_method FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND:%',p_order_id; END IF;
  v_valid := CASE v_from
    WHEN 'pending_payment' THEN p_to_status IN ('awaiting_verification','confirmed','expired','cancelled')
    WHEN 'awaiting_verification' THEN p_to_status IN ('confirmed','pending_payment','cancelled')
    WHEN 'confirmed' THEN p_to_status IN ('in_production','cancelled')
    WHEN 'in_production' THEN p_to_status = 'ready'
    WHEN 'ready' THEN p_to_status = 'completed'
    ELSE false END;
  IF NOT v_valid THEN RAISE EXCEPTION 'INVALID_TRANSITION:%->%',v_from,p_to_status; END IF;
  IF p_to_status IN ('expired','cancelled') THEN
    PERFORM release_order_stock(p_order_id);
    UPDATE payments SET status='rejected',reject_reason=COALESCE(p_reason,reject_reason,CASE p_to_status WHEN 'expired' THEN 'Pesanan kedaluwarsa' ELSE 'Pesanan dibatalkan' END),verified_by=p_admin_id,verified_at=now()
    WHERE order_id=p_order_id AND status='pending';
  END IF;
  IF p_to_status='confirmed' AND v_payment_method='qris' THEN
    UPDATE payments SET status='verified',verified_by=p_admin_id,verified_at=now() WHERE order_id=p_order_id AND status='pending';
  END IF;
  UPDATE orders SET status=p_to_status,paid_at=CASE WHEN p_to_status='confirmed' AND v_payment_method='qris' THEN now() ELSE paid_at END WHERE id=p_order_id;
  IF v_from='awaiting_verification' AND p_to_status='pending_payment' THEN
    UPDATE payments SET status='rejected',reject_reason=COALESCE(p_reason,reject_reason),verified_by=p_admin_id,verified_at=now() WHERE order_id=p_order_id AND status='pending';
    INSERT INTO payments(order_id,method,amount,status) SELECT id,payment_method,total_price,'pending' FROM orders WHERE id=p_order_id;
  END IF;
  INSERT INTO order_status_logs(order_id,from_status,to_status,changed_by) VALUES(p_order_id,v_from,p_to_status,p_admin_id);
END;
$$;

CREATE FUNCTION expire_unpaid_orders() RETURNS integer LANGUAGE plpgsql AS $$
DECLARE r record; v_count integer := 0;
BEGIN
  FOR r IN SELECT id FROM orders WHERE status='pending_payment' AND paid_at IS NULL AND expires_at IS NOT NULL AND expires_at < now() ORDER BY expires_at FOR UPDATE SKIP LOCKED LOOP
    PERFORM change_order_status(r.id,'expired',NULL);
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

CREATE TRIGGER payment_settings_set_updated_at BEFORE UPDATE ON payment_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER orders_set_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER materials_set_updated_at BEFORE UPDATE ON materials FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER material_categories_set_updated_at BEFORE UPDATE ON material_categories FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER material_variants_set_updated_at BEFORE UPDATE ON material_variants FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER product_components_set_updated_at BEFORE UPDATE ON product_components FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER material_stock_units_status_trigger BEFORE INSERT OR UPDATE OF remaining_length_cm,status ON material_stock_units FOR EACH ROW EXECUTE FUNCTION set_material_stock_unit_status();
CREATE TRIGGER material_stock_units_sync_qty_trigger AFTER INSERT OR UPDATE OR DELETE ON material_stock_units FOR EACH ROW EXECUTE FUNCTION sync_material_variant_unit_stock();

CREATE VIEW v_material_variant_availability AS
SELECT mv.id AS variant_id,mv.material_id,m.inventory_mode,m.pricing_mode,mv.price,mv.price_configured,mv.stock_qty,
  CASE WHEN m.inventory_mode='unit_length' THEN (SELECT count(*)::integer FROM material_stock_units su WHERE su.variant_id=mv.id AND su.status='available') ELSE mv.stock_qty END AS available_units,
  CASE WHEN m.inventory_mode='unit_length' THEN (SELECT COALESCE(SUM(su.remaining_length_cm),0) FROM material_stock_units su WHERE su.variant_id=mv.id AND su.status='available') ELSE NULL END AS available_length_cm
FROM material_variants mv JOIN materials m ON m.id=mv.material_id;

CREATE VIEW v_order_material_requirements AS
SELECT o.id AS order_id,o.order_code,o.product_quantity,mv.id AS variant_id,m.id AS material_id,m.name AS material_name,mv.variant_name,
  SUM(oi.quantity)::integer AS quantity_per_product,SUM(oi.quantity::bigint*o.product_quantity)::bigint AS quantity_needed,
  COALESCE(SUM(oi.length_cm*oi.quantity),0) AS length_cm_per_product,
  COALESCE(SUM(oi.length_cm*oi.quantity*o.product_quantity),0) AS length_cm_needed
FROM orders o JOIN order_items oi ON oi.order_id=o.id JOIN material_variants mv ON mv.id=oi.material_variant_id JOIN materials m ON m.id=mv.material_id
WHERE o.status NOT IN ('expired','cancelled') GROUP BY o.id,o.order_code,o.product_quantity,mv.id,m.id,m.name,mv.variant_name;

CREATE VIEW v_batch_material_requirements AS
SELECT o.batch_id,mv.id AS variant_id,m.id AS material_id,m.name AS material_name,mv.variant_name,
  SUM(oi.quantity::bigint*o.product_quantity)::bigint AS quantity_needed,
  COALESCE(SUM(oi.length_cm*oi.quantity*o.product_quantity),0) AS length_cm_needed
FROM orders o JOIN order_items oi ON oi.order_id=o.id JOIN material_variants mv ON mv.id=oi.material_variant_id JOIN materials m ON m.id=mv.material_id
WHERE o.status NOT IN ('expired','cancelled') GROUP BY o.batch_id,mv.id,m.id,m.name,mv.variant_name;

COMMIT;
