-- Reloj de negocio Fase 0: zona_negocio(), instante_negocio(), triggers de sellado de tiempo.
-- Triggers: actúan solo con rol authenticated o anon; service_role / SQL Editor no modifican valores.
-- Reversa manual: supabase/migrations/20261209120000_reloj_negocio_reversa.sql
-- No ejecutar en producción sin prueba en desarrollo.

BEGIN;

-- Columnas mostrador_* usadas en app pero no versionadas en migraciones previas
ALTER TABLE public.pedidos
  ADD COLUMN IF NOT EXISTS mostrador_listo_at timestamptz,
  ADD COLUMN IF NOT EXISTS mostrador_en_preparacion_at timestamptz,
  ADD COLUMN IF NOT EXISTS mostrador_entregado_at timestamptz;

COMMENT ON COLUMN public.pedidos.mostrador_listo_at IS
  'Mostrador: momento en que el pedido quedó listo para recoger (sello servidor con app autenticada).';
COMMENT ON COLUMN public.pedidos.mostrador_en_preparacion_at IS
  'Mostrador: inicio de preparación en cocina.';
COMMENT ON COLUMN public.pedidos.mostrador_entregado_at IS
  'Mostrador: entrega al cliente o cierre automático al cerrar jornada.';

-- ---------------------------------------------------------------------------
-- Funciones de zona e instante
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.zona_negocio()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT 'America/Merida'::text;
$$;

COMMENT ON FUNCTION public.zona_negocio() IS
  'Zona horaria de negocio (único punto hasta negocios.zona_horaria).';

CREATE OR REPLACE FUNCTION public.instante_negocio()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'ahora', now(),
    'fecha', (now() AT TIME ZONE public.zona_negocio())::date,
    'zona', public.zona_negocio()
  );
$$;

COMMENT ON FUNCTION public.instante_negocio() IS
  'Instante actual del servidor y fecha calendario en zona_negocio().';

GRANT EXECUTE ON FUNCTION public.zona_negocio() TO authenticated;
GRANT EXECUTE ON FUNCTION public.instante_negocio() TO authenticated;

-- ---------------------------------------------------------------------------
-- pedidos
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.pedidos_sellar_tiempos_negocio()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at AND NEW.deleted_at IS NOT NULL THEN
      NEW.deleted_at := now();
    END IF;
    IF NEW.mostrador_listo_at IS DISTINCT FROM OLD.mostrador_listo_at
       AND NEW.mostrador_listo_at IS NOT NULL THEN
      NEW.mostrador_listo_at := now();
    END IF;
    IF NEW.mostrador_en_preparacion_at IS DISTINCT FROM OLD.mostrador_en_preparacion_at
       AND NEW.mostrador_en_preparacion_at IS NOT NULL THEN
      NEW.mostrador_en_preparacion_at := now();
    END IF;
    IF NEW.mostrador_entregado_at IS DISTINCT FROM OLD.mostrador_entregado_at
       AND NEW.mostrador_entregado_at IS NOT NULL THEN
      NEW.mostrador_entregado_at := now();
    END IF;
    IF NEW.repartidor_asignado_en IS DISTINCT FROM OLD.repartidor_asignado_en
       AND NEW.repartidor_asignado_en IS NOT NULL THEN
      NEW.repartidor_asignado_en := now();
    END IF;
    IF NEW.entregado_en IS DISTINCT FROM OLD.entregado_en AND NEW.entregado_en IS NOT NULL THEN
      NEW.entregado_en := now();
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS pedidos_sellar_tiempos_negocio ON public.pedidos;

CREATE TRIGGER pedidos_sellar_tiempos_negocio
  BEFORE INSERT OR UPDATE ON public.pedidos
  FOR EACH ROW
  EXECUTE FUNCTION public.pedidos_sellar_tiempos_negocio();

-- ---------------------------------------------------------------------------
-- jornadas
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.jornadas_sellar_tiempos_negocio()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.abierta_en := now();
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.cerrada_en IS DISTINCT FROM OLD.cerrada_en AND NEW.cerrada_en IS NOT NULL THEN
      NEW.cerrada_en := now();
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS jornadas_sellar_tiempos_negocio ON public.jornadas;

CREATE TRIGGER jornadas_sellar_tiempos_negocio
  BEFORE INSERT OR UPDATE ON public.jornadas
  FOR EACH ROW
  EXECUTE FUNCTION public.jornadas_sellar_tiempos_negocio();

-- ---------------------------------------------------------------------------
-- mesas_folios
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.mesas_folios_sellar_tiempos_negocio()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF coalesce(auth.role(), '') NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.abierta_en := now();
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.cerrada_en IS DISTINCT FROM OLD.cerrada_en AND NEW.cerrada_en IS NOT NULL THEN
      NEW.cerrada_en := now();
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS mesas_folios_sellar_tiempos_negocio ON public.mesas_folios;

CREATE TRIGGER mesas_folios_sellar_tiempos_negocio
  BEFORE INSERT OR UPDATE ON public.mesas_folios
  FOR EACH ROW
  EXECUTE FUNCTION public.mesas_folios_sellar_tiempos_negocio();

COMMIT;