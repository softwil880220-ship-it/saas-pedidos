-- Reversa (aplicar a mano si hace falta deshacer):
-- ALTER TABLE public.productos DROP COLUMN IF EXISTS activo;

-- Productos: interruptor activo para sacar un producto de la venta sin perder su historial.
-- Es idempotente. Los productos existentes quedan activos.
-- Aplicar manualmente en DEV y luego en PROD vía Supabase SQL Editor.

BEGIN;

alter table public.productos
  add column if not exists activo boolean not null default true;

COMMIT;
