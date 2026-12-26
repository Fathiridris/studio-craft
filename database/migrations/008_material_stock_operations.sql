BEGIN;

-- Penanda agar stok order tidak dikembalikan dua kaluy
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS stock_released_at timestamptz;

CREATE OR REPLACE FUNCTION sync_material_variant_unit_stock()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE material_variants
       SET stock_qty = (
         SELECT count(*)::integer
         FROM material_stock_units
         WHERE variant_id = OLD.variant_id
           AND status = 'available'
       ),
           updated_at = now()
     WHERE id = OLD.variant_id;

    RETURN OLD;
  END IF;

  UPDATE material_variants
     SET stock_qty = (
       SELECT count(*)::integer
       FROM material_stock_units
       WHERE variant_id = NEW.variant_id
         AND status = 'available'
     ),
         updated_at = now()
   WHERE id = NEW.variant_id;

  IF TG_OP = 'UPDATE'
     AND OLD.variant_id IS DISTINCT FROM NEW.variant_id THEN

    UPDATE material_variants
       SET stock_qty = (
         SELECT count(*)::integer
         FROM material_stock_units
         WHERE variant_id = OLD.variant_id
           AND status = 'available'
       ),
           updated_at = now()
     WHERE id = OLD.variant_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION deduct_material_stock(
  p_order_id uuid,
  p_order_item_id uuid,
  p_variant_id uuid,
  p_quantity integer DEFAULT 1,
  p_length_cm numeric DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  v_mode text;
  v_unit_id uuid;
BEGIN
  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'INVALID_QUANTITY';
  END IF;

  SELECT m.inventory_mode
    INTO v_mode
    FROM material_variants mv
    JOIN materials m ON m.id = mv.material_id
   WHERE mv.id = p_variant_id
     AND mv.is_active = true
     AND m.is_active = true
   FOR UPDATE OF mv;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'MATERIAL_VARIANT_NOT_AVAILABLE';
  END IF;

  IF v_mode = 'piece' THEN
    IF p_length_cm IS NOT NULL THEN
      RAISE EXCEPTION 'INVALID_PIECE_LENGTH';
    END IF;

    UPDATE material_variants
       SET stock_qty = stock_qty - p_quantity,
           updated_at = now()
     WHERE id = p_variant_id
       AND stock_qty >= p_quantity;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'INSUFFICIENT_MATERIAL_STOCK';
    END IF;

    INSERT INTO material_stock_movements (
      variant_id, order_id, order_item_id,
      quantity_change, reason
    )
    VALUES (
      p_variant_id, p_order_id, p_order_item_id,
      -p_quantity, 'order_deduction'
    );

    RETURN NULL;
  END IF;

  IF v_mode = 'unit_length' THEN
    IF p_length_cm IS NULL OR p_length_cm <= 0 OR p_quantity <> 1 THEN
      RAISE EXCEPTION 'INVALID_LENGTH_ORDER';
    END IF;

    SELECT id
      INTO v_unit_id
      FROM material_stock_units
     WHERE variant_id = p_variant_id
       AND status = 'available'
       AND remaining_length_cm >= p_length_cm
     ORDER BY remaining_length_cm, created_at, id
     LIMIT 1
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'INSUFFICIENT_MATERIAL_LENGTH';
    END IF;

    UPDATE material_stock_units
       SET remaining_length_cm = remaining_length_cm - p_length_cm
     WHERE id = v_unit_id;

    INSERT INTO material_stock_movements (
      variant_id, stock_unit_id, order_id, order_item_id,
      length_change_cm, reason
    )
    VALUES (
      p_variant_id, v_unit_id, p_order_id, p_order_item_id,
      -p_length_cm, 'order_deduction'
    );

    RETURN v_unit_id;
  END IF;

  RAISE EXCEPTION 'INVALID_INVENTORY_MODE: %', v_mode;
END;
$$;

CREATE OR REPLACE FUNCTION release_order_stock(p_order_id uuid)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_released_at timestamptz;
  r record;
BEGIN

  SELECT stock_released_at
    INTO v_released_at
    FROM orders
   WHERE id = p_order_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND: %', p_order_id;
  END IF;

  IF v_released_at IS NOT NULL THEN
    RETURN;
  END IF;

  UPDATE orders
     SET stock_released_at = now()
   WHERE id = p_order_id;

  PERFORM 1
    FROM beads
   WHERE id IN (
     SELECT bead_id FROM order_items
      WHERE order_id = p_order_id AND bead_id IS NOT NULL
   )
   ORDER BY id
   FOR UPDATE;

  WITH back AS (
    SELECT bead_id, count(*)::integer AS qty
      FROM order_items
     WHERE order_id = p_order_id AND bead_id IS NOT NULL
     GROUP BY bead_id
  ), upd AS (
    UPDATE beads b
       SET stock_qty = b.stock_qty + back.qty
      FROM back
     WHERE b.id = back.bead_id
    RETURNING b.id, back.qty
  )
  INSERT INTO stock_movements (bead_id, order_id, change_qty, reason)
  SELECT id, p_order_id, qty, 'order_release' FROM upd;

  FOR r IN
    SELECT variant_id, SUM(-quantity_change)::integer AS qty
      FROM material_stock_movements
     WHERE order_id = p_order_id
       AND reason = 'order_deduction'
       AND quantity_change < 0
     GROUP BY variant_id
  LOOP
    UPDATE material_variants
       SET stock_qty = stock_qty + r.qty,
           updated_at = now()
     WHERE id = r.variant_id;

    INSERT INTO material_stock_movements (
      variant_id, order_id, quantity_change, reason
    )
    VALUES (
      r.variant_id, p_order_id, r.qty, 'order_release'
    );
  END LOOP;

  FOR r IN
    SELECT
      variant_id,
      stock_unit_id,
      SUM(-length_change_cm) AS length_cm
    FROM material_stock_movements
    WHERE order_id = p_order_id
      AND reason = 'order_deduction'
      AND length_change_cm < 0
      AND stock_unit_id IS NOT NULL
    GROUP BY variant_id, stock_unit_id
  LOOP
    UPDATE material_stock_units
       SET remaining_length_cm = remaining_length_cm + r.length_cm
     WHERE id = r.stock_unit_id
       AND variant_id = r.variant_id
       AND remaining_length_cm + r.length_cm <= initial_length_cm;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'STOCK_UNIT_RESTORE_FAILED: %', r.stock_unit_id;
    END IF;

    INSERT INTO material_stock_movements (
      variant_id, stock_unit_id, order_id,
      length_change_cm, reason
    )
    VALUES (
      r.variant_id, r.stock_unit_id, p_order_id,
      r.length_cm, 'order_release'
    );
  END LOOP;
END;
$$;

COMMIT;
