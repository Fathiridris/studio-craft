-- Gelang mengikuti desain: maksimal 2 item tambahan (total) dan maksimal 2 charm.
-- Jalankan setelah schema/seed. Aman dijalankan ulang.
BEGIN;

UPDATE product_components pc
   SET max_selected = GREATEST(pc.min_selected,
         CASE WHEN pc.component_key = 'charm' THEN 2
              ELSE LEAST(pc.max_selected, pc.default_quantity + 2) END)
  FROM product_types pt
 WHERE pt.id = pc.product_type_id AND pt.code = 'bracelet';

UPDATE size_component_rules scr
   SET max_selected = GREATEST(scr.min_selected,
         CASE WHEN pc.component_key = 'charm' THEN 2
              ELSE LEAST(scr.max_selected, scr.default_quantity + 2) END)
  FROM product_components pc
  JOIN product_types pt ON pt.id = pc.product_type_id
 WHERE pc.id = scr.component_id AND pt.code = 'bracelet';

CREATE OR REPLACE FUNCTION check_bracelet_extra_limit() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT COALESCE(SUM(oi.extra_quantity), 0)
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        JOIN product_types pt ON pt.id = o.product_type_id
       WHERE oi.order_id = NEW.order_id AND pt.code = 'bracelet') > 2 THEN
    RAISE EXCEPTION 'COMPONENT_MAX_EXCEEDED:extra';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS order_items_bracelet_extra_limit ON order_items;
CREATE TRIGGER order_items_bracelet_extra_limit
AFTER INSERT ON order_items
FOR EACH ROW EXECUTE FUNCTION check_bracelet_extra_limit();

COMMIT;
