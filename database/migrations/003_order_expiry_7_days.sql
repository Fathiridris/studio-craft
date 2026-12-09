-- =====================================================================
-- Studio Craft — migrasi 003: aturan masa berlaku pesanan 7 hari
-- Batas pembayaran menjadi orders.created_at + 7 hari untuk semua
-- metode bayar (QRIS maupun tunai/COD), menggantikan aturan lama
-- (QRIS = qris_expiry_hours, tunai = sampai batch ditutup).
--
-- Yang dilakukan:
--   1. create_order versi baru: expires_at = now() + 7 hari saat order
--      dibuat (= created_at + 7 hari).
--   2. expire_unpaid_orders versi baru: guard paid_at IS NULL agar
--      pesanan yang sudah dibayar (termasuk COD yang dikonfirmasi admin
--      sebelum statusnya berubah) tidak pernah dibatalkan otomatis.
--   3. Pesanan pending yang sudah ada: expires_at dihitung ulang dari
--      created_at + 7 hari. Pesanan yang sudah dibayar tidak disentuh.
--
-- Aman untuk database existing:
--   - CREATE OR REPLACE, tidak mengubah atau menghapus data.
--   - UPDATE hanya menyentuh baris yang expires_at-nya memang berbeda.
--   - Idempoten: dijalankan ulang tanpa efek tambahan.
--
-- Jalankan SETELAH disetujui:
--   psql -U postgres -d studio_craft -f database/migrations/003_order_expiry_7_days.sql
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. create_order: expires_at = created_at + 7 hari (persis schema.sql)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_order(
  p_batch_id        uuid,
  p_product_type_id uuid,
  p_size_option_id  uuid,
  p_customer_name   text,
  p_customer_phone  text,
  p_customer_note   text,
  p_payment_method  text,
  p_bead_ids        uuid[]
) RETURNS TABLE (
  out_order_id    uuid,
  out_order_code  text,
  out_total_price integer,
  out_expires_at  timestamptz
)
LANGUAGE plpgsql AS $$
DECLARE
  v_batch        preorder_batches%ROWTYPE;
  v_base_price   integer;
  v_size_adj     integer;
  v_size_len     integer;
  v_max_beads    integer;
  v_bead_count   integer;
  v_total        integer;
  v_total_width  numeric;
  v_expires      timestamptz;
  v_order_id     uuid;
  v_code         text;
  v_missing      uuid;
BEGIN
  -- 1. validasi input dasar
  v_bead_count := coalesce(array_length(p_bead_ids, 1), 0);
  IF v_bead_count = 0 THEN
    RAISE EXCEPTION 'EMPTY_DESIGN: rangkaian kosong';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_bead_ids) AS t(b) WHERE b IS NULL) THEN
    RAISE EXCEPTION 'INVALID_BEAD: ada manik tidak valid';
  END IF;
  IF p_payment_method NOT IN ('cash', 'qris') THEN
    RAISE EXCEPTION 'INVALID_PAYMENT_METHOD: %', p_payment_method;
  END IF;
  IF btrim(coalesce(p_customer_name, '')) = '' OR btrim(coalesce(p_customer_phone, '')) = '' THEN
    RAISE EXCEPTION 'CUSTOMER_REQUIRED: nama dan nomor WhatsApp wajib diisi';
  END IF;

  -- 2. batch harus sedang buka
  SELECT * INTO v_batch FROM preorder_batches WHERE id = p_batch_id;
  IF NOT FOUND OR v_batch.status <> 'open'
     OR now() < v_batch.open_at OR now() > v_batch.close_at THEN
    RAISE EXCEPTION 'BATCH_CLOSED: batch pre-order tidak sedang dibuka';
  END IF;

  -- 3. produk dan ukuran
  SELECT pt.base_price, so.price_adjustment, so.length_mm, so.max_beads
    INTO v_base_price, v_size_adj, v_size_len, v_max_beads
    FROM product_types pt
    JOIN size_options so ON so.product_type_id = pt.id
   WHERE pt.id = p_product_type_id
     AND so.id = p_size_option_id
     AND pt.is_active AND so.is_active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVALID_PRODUCT_OR_SIZE: produk atau ukuran tidak valid';
  END IF;

  -- 4. kunci baris manik (urut by id agar tidak deadlock), lalu cek stok
  PERFORM 1 FROM beads WHERE id = ANY (p_bead_ids) ORDER BY id FOR UPDATE;

  SELECT c.bead_id INTO v_missing
    FROM (SELECT t.b AS bead_id, count(*) AS qty
            FROM unnest(p_bead_ids) AS t(b)
           GROUP BY t.b) c
    LEFT JOIN beads be ON be.id = c.bead_id
   WHERE be.id IS NULL OR NOT be.is_active OR be.stock_qty < c.qty
   LIMIT 1;
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'STOCK_INSUFFICIENT:%', v_missing;
  END IF;

  -- 5. hitung harga dan cek kapasitas
  SELECT sum(be.price), sum(be.width_mm)
    INTO v_total, v_total_width
    FROM unnest(p_bead_ids) AS t(b)
    JOIN beads be ON be.id = t.b;

  -- Aturan kapasitas ini masih ASUMSI (PRD bagian 6 no. 1) dan perlu
  -- dikonfirmasi dengan ukuran fisik manik asli dari client.
  IF v_max_beads IS NOT NULL AND v_bead_count > v_max_beads THEN
    RAISE EXCEPTION 'CAPACITY_EXCEEDED: maksimal % manik untuk ukuran ini', v_max_beads;
  END IF;
  IF v_size_len IS NOT NULL AND v_total_width > v_size_len THEN
    RAISE EXCEPTION 'CAPACITY_EXCEEDED: total lebar manik % mm melebihi % mm', v_total_width, v_size_len;
  END IF;

  v_total := v_total + v_base_price + v_size_adj;

  -- 6. batas waktu bayar: maksimal 7 hari sejak pesanan dibuat
  --    (orders.created_at + 7 hari), berlaku untuk QRIS maupun tunai (COD)
  v_expires := now() + interval '7 days';

  -- 7. buat pesanan dan item
  v_code := generate_order_code();

  INSERT INTO orders (order_code, batch_id, product_type_id, size_option_id,
                      customer_name, customer_phone, customer_note,
                      bead_count, total_price, payment_method, status, expires_at)
  VALUES (v_code, p_batch_id, p_product_type_id, p_size_option_id,
          btrim(p_customer_name), btrim(p_customer_phone),
          nullif(btrim(coalesce(p_customer_note, '')), ''),
          v_bead_count, v_total, p_payment_method, 'pending_payment', v_expires)
  RETURNING id INTO v_order_id;

  INSERT INTO order_items (order_id, position, bead_id, unit_price)
  SELECT v_order_id, t.pos, t.b, be.price
    FROM unnest(p_bead_ids) WITH ORDINALITY AS t(b, pos)
    JOIN beads be ON be.id = t.b;

  -- 8. kurangi stok + catat
  WITH need AS (
    SELECT t.b AS bead_id, count(*)::integer AS qty
      FROM unnest(p_bead_ids) AS t(b)
     GROUP BY t.b
  ), upd AS (
    UPDATE beads
       SET stock_qty = beads.stock_qty - need.qty
      FROM need
     WHERE beads.id = need.bead_id
    RETURNING beads.id AS bead_id, need.qty AS qty
  )
  INSERT INTO stock_movements (bead_id, order_id, change_qty, reason)
  SELECT upd.bead_id, v_order_id, -upd.qty, 'order_reserve' FROM upd;

  -- 9. catatan pembayaran + log status awal
  INSERT INTO payments (order_id, method, amount, status)
  VALUES (v_order_id, p_payment_method, v_total, 'pending');

  INSERT INTO order_status_logs (order_id, from_status, to_status)
  VALUES (v_order_id, NULL, 'pending_payment');

  RETURN QUERY SELECT v_order_id, v_code, v_total, v_expires;
END;
$$;

-- ---------------------------------------------------------------------
-- 2. expire_unpaid_orders: guard paid_at IS NULL (persis schema.sql)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION expire_unpaid_orders() RETURNS integer
LANGUAGE plpgsql AS $$
DECLARE
  r record;
  n integer := 0;
BEGIN
  FOR r IN
    SELECT o.id FROM orders o
     WHERE o.status = 'pending_payment'
       AND o.paid_at IS NULL
       AND o.expires_at IS NOT NULL
       AND o.expires_at < now()
     ORDER BY o.expires_at
     FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM change_order_status(r.id, 'expired', NULL);
    n := n + 1;
  END LOOP;
  RETURN n;
END;
$$;

-- ---------------------------------------------------------------------
-- 3. Pesanan pending existing: batas dihitung dari created_at + 7 hari,
--    bukan dari tanggal perubahan sekarang. Pesanan non-pending
--    (termasuk yang sudah dibayar) tidak disentuh.
-- ---------------------------------------------------------------------
UPDATE orders
   SET expires_at = created_at + interval '7 days'
 WHERE status = 'pending_payment'
   AND expires_at IS DISTINCT FROM created_at + interval '7 days';

COMMIT;
