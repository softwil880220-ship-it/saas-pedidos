-- Reversa de 20261217120000_pedidos_promociones.sql

BEGIN;

ALTER TABLE public.pedidos
  DROP CONSTRAINT IF EXISTS pedidos_descuento_promocion_check;

ALTER TABLE public.pedidos
  DROP COLUMN IF EXISTS promociones_detalle,
  DROP COLUMN IF EXISTS descuento_promocion;

COMMIT;