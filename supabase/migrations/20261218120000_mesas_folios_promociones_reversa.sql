-- Reversa de 20261218120000_mesas_folios_promociones.sql

BEGIN;

ALTER TABLE public.mesas_folios
  DROP CONSTRAINT IF EXISTS mesas_folios_descuento_promocion_nonneg;

ALTER TABLE public.mesas_folios
  DROP COLUMN IF EXISTS promociones_detalle,
  DROP COLUMN IF EXISTS descuento_promocion;

COMMIT;