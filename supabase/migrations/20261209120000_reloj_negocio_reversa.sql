-- Reversa de 20261209120000_reloj_negocio.sql — aplicar manualmente solo si hay que deshacer.
-- (Los triggers usaban rol authenticated/anon; la reversa no depende del criterio de rol.)

BEGIN;

DROP TRIGGER IF EXISTS mesas_folios_sellar_tiempos_negocio ON public.mesas_folios;
DROP TRIGGER IF EXISTS jornadas_sellar_tiempos_negocio ON public.jornadas;
DROP TRIGGER IF EXISTS pedidos_sellar_tiempos_negocio ON public.pedidos;

DROP FUNCTION IF EXISTS public.mesas_folios_sellar_tiempos_negocio();
DROP FUNCTION IF EXISTS public.jornadas_sellar_tiempos_negocio();
DROP FUNCTION IF EXISTS public.pedidos_sellar_tiempos_negocio();

REVOKE EXECUTE ON FUNCTION public.instante_negocio() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.zona_negocio() FROM authenticated;

DROP FUNCTION IF EXISTS public.instante_negocio();
DROP FUNCTION IF EXISTS public.zona_negocio();

-- No elimina columnas mostrador_*_at ni datos históricos.

COMMIT;