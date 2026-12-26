
CREATE OR REPLACE FUNCTION public.create_material_order(
  p_batch_id uuid,
  p_product_type_id uuid,
  p_size_option_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_note text,
  p_payment_method text,
  p_items jsonb
)
RETURNS TABLE (
  created_order_id uuid,
  created_order_code text,
  created_total_price integer,
  created_expires_at timestamptz
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_product record;
  v_size record;
  v_component record;
  v_item record;

  v_order_id uuid;
  v_order_item_id uuid;
  v_order_code text;
  v_expires_at timestamptz;

  v_item_count integer;
  v_extra_count integer;
  v_total_price integer;
  v_invalid_count integer;
BEGIN
  IF p_payment_method IS NULL
     OR p_payment_method NOT IN ('cash', 'qris') THEN
    RAISE EXCEPTION 'Metode pembayaran tidak valid';
  END IF;

  IF NULLIF(trim(p_customer_name), '') IS NULL
     OR NULLIF(trim(p_customer_phone), '') IS NULL THEN
    RAISE EXCEPTION 'Nama dan nomor telepon wajib diisi';
  END IF;

  IF p_items IS NULL THEN
    RAISE EXCEPTION 'Daftar komponen tidak valid';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Daftar komponen harus berupa array';
  END IF;

  IF jsonb_array_length(p_items) = 0
     OR jsonb_array_length(p_items) > 100 THEN
    RAISE EXCEPTION 'Jumlah pilihan komponen tidak valid';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS item(value)
    WHERE jsonb_typeof(item.value) <> 'object'
       OR COALESCE(item.value->>'component_id', '') !~
          '^[0-9a-fA-F-]{36}$'
       OR COALESCE(item.value->>'variant_id', '') !~
          '^[0-9a-fA-F-]{36}$'
  ) THEN
    RAISE EXCEPTION 'Pilihan komponen tidak valid';
  END IF;

  PERFORM 1
  FROM preorder_batches
  WHERE id = p_batch_id
    AND status = 'open'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Batch preorder tidak tersedia';
  END IF;

  SELECT
    id,
    base_price
  INTO v_product
  FROM product_types
  WHERE id = p_product_type_id
    AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produk tidak tersedia';
  END IF;

  SELECT
    id,
    price_adjustment
  INTO v_size
  FROM size_options
  WHERE id = p_size_option_id
    AND product_type_id = p_product_type_id
    AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ukuran tidak tersedia';
  END IF;

  SELECT count(*)::integer
  INTO v_item_count
  FROM jsonb_array_elements(p_items);

  SELECT count(*)::integer
  INTO v_invalid_count
  FROM jsonb_array_elements(p_items) AS item(value)
  LEFT JOIN product_components pc
    ON pc.id = (item.value->>'component_id')::uuid
   AND pc.product_type_id = p_product_type_id
   AND pc.is_active = true
   AND pc.selection_mode = 'automatic_selectable'
  LEFT JOIN component_options co
    ON co.component_id = pc.id
   AND co.variant_id = (item.value->>'variant_id')::uuid
   AND co.is_active = true
  LEFT JOIN material_variants mv
    ON mv.id = co.variant_id
   AND mv.is_active = true
  LEFT JOIN materials m
    ON m.id = mv.material_id
   AND m.is_active = true
  WHERE pc.id IS NULL
     OR co.id IS NULL
     OR mv.id IS NULL
     OR m.id IS NULL;

  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION
      'Ada pilihan bahan yang tidak tersedia untuk produk ini';
  END IF;

  PERFORM mv.id
  FROM material_variants mv
  WHERE mv.id IN (
    SELECT (item.value->>'variant_id')::uuid
    FROM jsonb_array_elements(p_items) AS item(value)
  )
  ORDER BY mv.id
  FOR UPDATE;

  FOR v_component IN
    SELECT
      pc.id,
      pc.component_key,
      pc.default_quantity,
      pc.min_selected,
      pc.max_selected,
      pc.is_required,
      count(item.ordinality)::integer AS selected_count
    FROM product_components pc
    LEFT JOIN (
      SELECT
        (value->>'component_id')::uuid AS component_id,
        ordinality
      FROM jsonb_array_elements(p_items)
        WITH ORDINALITY AS items(value, ordinality)
    ) item
      ON item.component_id = pc.id
    WHERE pc.product_type_id = p_product_type_id
      AND pc.is_active = true
      AND pc.selection_mode = 'automatic_selectable'
      AND EXISTS (
        SELECT 1
        FROM component_options co
        WHERE co.component_id = pc.id
          AND co.is_active = true
      )
    GROUP BY
      pc.id,
      pc.component_key,
      pc.default_quantity,
      pc.min_selected,
      pc.max_selected,
      pc.is_required
  LOOP
    IF v_component.selected_count <
       (
         CASE
           WHEN v_component.is_required
             THEN v_component.default_quantity
           ELSE v_component.min_selected
         END
       )
    THEN
      RAISE EXCEPTION
        'Jumlah komponen % belum memenuhi ketentuan',
        v_component.component_key;
    END IF;

    IF v_component.component_key IN (
      'manik_npc_1',
      'manik_npc_2',
      'manik_npc',
      'charm'
    ) THEN
      IF v_component.selected_count >
         v_component.default_quantity + 5 THEN
        RAISE EXCEPTION
          'Tambahan komponen % maksimal 5 item',
          v_component.component_key;
      END IF;
    ELSE
      IF v_component.selected_count > v_component.max_selected THEN
        RAISE EXCEPTION
          'Jumlah komponen % melebihi batas',
          v_component.component_key;
      END IF;
    END IF;
  END LOOP;

  SELECT count(*)::integer
  INTO v_extra_count
  FROM (
    SELECT
      pc.component_key,
      pc.default_quantity,
      row_number() OVER (
        PARTITION BY pc.id
        ORDER BY item.ordinality
      ) AS item_number
    FROM jsonb_array_elements(p_items)
      WITH ORDINALITY AS item(value, ordinality)
    JOIN product_components pc
      ON pc.id = (item.value->>'component_id')::uuid
  ) selected
  WHERE selected.component_key IN (
    'manik_npc_1',
    'manik_npc_2',
    'manik_npc',
    'charm'
  )
    AND selected.item_number > selected.default_quantity;

  v_total_price :=
    v_product.base_price
    + v_size.price_adjustment
    + (v_extra_count * 700);

  v_order_code := generate_order_code();
  v_expires_at := now() + interval '7 days';

  INSERT INTO orders (
    order_code,
    batch_id,
    product_type_id,
    size_option_id,
    customer_name,
    customer_phone,
    customer_note,
    bead_count,
    total_price,
    payment_method,
    status,
    expires_at
  )
  VALUES (
    v_order_code,
    p_batch_id,
    p_product_type_id,
    p_size_option_id,
    trim(p_customer_name),
    trim(p_customer_phone),
    NULLIF(trim(p_customer_note), ''),
    v_item_count,
    v_total_price,
    p_payment_method,
    'pending_payment',
    v_expires_at
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN
    SELECT
      item.ordinality::integer AS position,
      pc.id AS component_id,
      pc.name AS component_name,
      pc.component_key,
      pc.default_quantity,
      m.name AS material_name,
      mv.id AS variant_id,
      mv.variant_name,
      mv.color_name,
      mv.image_url,
      m.inventory_mode,
      CASE
        WHEN pc.component_key IN (
          'manik_npc_1',
          'manik_npc_2',
          'manik_npc',
          'charm'
        )
        AND row_number() OVER (
          PARTITION BY pc.id
          ORDER BY item.ordinality
        ) > pc.default_quantity
        THEN 700
        ELSE 0
      END AS item_price,
      NULLIF(item.value->>'length_cm', '')::numeric AS length_cm
    FROM jsonb_array_elements(p_items)
      WITH ORDINALITY AS item(value, ordinality)
    JOIN product_components pc
      ON pc.id = (item.value->>'component_id')::uuid
    JOIN component_options co
      ON co.component_id = pc.id
     AND co.variant_id = (item.value->>'variant_id')::uuid
     AND co.is_active = true
    JOIN material_variants mv
      ON mv.id = co.variant_id
    JOIN materials m
      ON m.id = mv.material_id
    ORDER BY item.ordinality
  LOOP
    IF v_item.inventory_mode = 'unit_length' THEN
      IF v_item.length_cm IS NULL OR v_item.length_cm <= 0 THEN
        RAISE EXCEPTION
          'Panjang bahan % wajib diisi',
          v_item.material_name;
      END IF;
    ELSE
      IF v_item.length_cm IS NOT NULL THEN
        RAISE EXCEPTION
          'Bahan % tidak menerima input panjang',
          v_item.material_name;
      END IF;
    END IF;

    INSERT INTO order_items (
      order_id,
      position,
      material_variant_id,
      component_id,
      quantity,
      length_cm,
      is_automatic,
      unit_price,
      snapshot_name,
      snapshot_material,
      snapshot_variant,
      snapshot_color,
      snapshot_image_url
    )
    VALUES (
      v_order_id,
      v_item.position,
      v_item.variant_id,
      v_item.component_id,
      1,
      v_item.length_cm,
      false,
      v_item.item_price,
      v_item.component_name,
      v_item.material_name,
      v_item.variant_name,
      v_item.color_name,
      v_item.image_url
    )
    RETURNING id INTO v_order_item_id;

    PERFORM deduct_material_stock(
      v_order_id,
      v_order_item_id,
      v_item.variant_id,
      1,
      v_item.length_cm
    );
  END LOOP;

  INSERT INTO payments (
    order_id,
    method,
    amount,
    status
  )
  VALUES (
    v_order_id,
    p_payment_method,
    v_total_price,
    'pending'
  );

  INSERT INTO order_status_logs (
    order_id,
    from_status,
    to_status,
    changed_by
  )
  VALUES (
    v_order_id,
    NULL,
    'pending_payment',
    NULL
  );

  RETURN QUERY
  SELECT
    v_order_id,
    v_order_code,
    v_total_price,
    v_expires_at;
END;
$$;