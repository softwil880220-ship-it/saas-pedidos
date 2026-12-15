-- Reversa de 20261215120000_productos_disponibilidad.sql

BEGIN;

ALTER TABLE public.productos
  DROP CONSTRAINT IF EXISTS productos_horario_disponibilidad_check;

ALTER TABLE public.productos
  DROP CONSTRAINT IF EXISTS productos_dias_disponibles_check;

ALTER TABLE public.productos
  DROP COLUMN IF EXISTS hora_hasta,
  DROP COLUMN IF EXISTS hora_desde,
  DROP COLUMN IF EXISTS dias_disponibles;

COMMIT;