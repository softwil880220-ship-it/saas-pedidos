-- Reversa (aplicar a mano si hace falta deshacer):
-- ALTER TABLE public.negocios DROP CONSTRAINT IF EXISTS negocios_numero_mesas_check;
-- ALTER TABLE public.negocios DROP COLUMN IF EXISTS numero_mesas;

-- Cantidad de mesas del local, configurable por negocio (módulo Mesas).
-- ADD COLUMN IF NOT EXISTS es idempotente en DEV/PROD.

BEGIN;

ALTER TABLE public.negocios
  ADD COLUMN IF NOT EXISTS numero_mesas integer NOT NULL DEFAULT 10;

ALTER TABLE public.negocios
  DROP CONSTRAINT IF EXISTS negocios_numero_mesas_check;

ALTER TABLE public.negocios
  ADD CONSTRAINT negocios_numero_mesas_check
  CHECK (numero_mesas >= 1 AND numero_mesas <= 200);

COMMENT ON COLUMN public.negocios.numero_mesas IS
  'Mesas disponibles en el módulo Mesas (1–200). Default 10.';

COMMIT;