-- Descuento por promociones en pedidos (Fase 1c). Aplicar a mano en Supabase.

BEGIN;

ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS descuento_promocion numeric(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS promociones_detalle jsonb NULL;

ALTER TABLE public.pedidos
  DROP CONSTRAINT IF EXISTS pedidos_descuento_promocion_check;

ALTER TABLE public.pedidos
  ADD CONSTRAINT pedidos_descuento_promocion_check CHECK (descuento_promocion >= 0);

COMMENT ON COLUMN public.pedidos.descuento_promocion IS
  'Monto descontado por promociones por cantidad; no incluye descuentos manuales de mesas.';

COMMENT ON COLUMN public.pedidos.promociones_detalle IS
  'Detalle JSON del motor de promociones (descuentoTotal, detalle por promo).';

COMMIT;