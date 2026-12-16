-- Promociones de catálogo al cerrar folio de mesa (descuento separado del manual).

BEGIN;

ALTER TABLE public.mesas_folios
  ADD COLUMN IF NOT EXISTS descuento_promocion numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS promociones_detalle jsonb NULL;

ALTER TABLE public.mesas_folios
  DROP CONSTRAINT IF EXISTS mesas_folios_descuento_promocion_nonneg;

ALTER TABLE public.mesas_folios
  ADD CONSTRAINT mesas_folios_descuento_promocion_nonneg
  CHECK (descuento_promocion >= 0);

COMMENT ON COLUMN public.mesas_folios.descuento_promocion IS
  'Descuento por promociones de catálogo al cerrar el folio; no usar descuento_monto_aplicado.';

COMMENT ON COLUMN public.mesas_folios.promociones_detalle IS
  'Detalle JSON de promos aplicadas (misma forma que pedidos.promociones_detalle).';

COMMIT;