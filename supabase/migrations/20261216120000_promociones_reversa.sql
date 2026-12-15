-- Reversa de 20261216120000_promociones.sql

BEGIN;

DROP POLICY IF EXISTS "tenant_select_promociones" ON public.promociones;
DROP POLICY IF EXISTS "tenant_insert_promociones" ON public.promociones;
DROP POLICY IF EXISTS "tenant_update_promociones" ON public.promociones;
DROP POLICY IF EXISTS "tenant_delete_promociones" ON public.promociones;

DROP TABLE IF EXISTS public.promociones;

COMMIT;