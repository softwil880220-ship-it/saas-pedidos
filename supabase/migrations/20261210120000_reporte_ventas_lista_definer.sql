-- Reportes > Ventas: listar pedidos sin coste de RLS por fila (SECURITY DEFINER).
-- Misma firma y SETOF pedidos para el cliente PostgREST.
-- Reversa: supabase/migrations/20261210120000_reporte_ventas_lista_definer_reversa.sql

BEGIN;

CREATE OR REPLACE FUNCTION public.listar_pedidos_reporte_ventas_jornada(
  p_negocio_id uuid,
  p_fecha_desde date,
  p_fecha_hasta date
)
RETURNS SETOF public.pedidos
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_negocio_usuario uuid;
  v_hab_caja boolean;
  v_hab_mostrador boolean;
  v_hab_recoger_domicilio boolean;
  v_hab_mesas boolean;
BEGIN
  v_negocio_usuario := public.usuario_negocio_id();

  IF p_negocio_id IS NULL OR v_negocio_usuario IS NULL OR p_negocio_id <> v_negocio_usuario THEN
    RAISE EXCEPTION 'Acceso denegado al negocio solicitado'
      USING ERRCODE = '42501';
  END IF;

  IF p_fecha_desde IS NULL OR p_fecha_hasta IS NULL THEN
    RETURN;
  END IF;

  v_hab_caja := COALESCE(public.negocio_modulo_habilitado('caja'), false);
  v_hab_mostrador := COALESCE(public.negocio_modulo_habilitado('mostrador'), false);
  v_hab_recoger_domicilio := COALESCE(public.negocio_modulo_habilitado('recoger_domicilio'), false);
  v_hab_mesas := COALESCE(public.negocio_modulo_habilitado('mesas'), false);

  RETURN QUERY
  SELECT p.*
  FROM public.pedidos p
  LEFT JOIN public.jornadas j
    ON j.id = p.jornada_id
   AND j.negocio_id = p.negocio_id
  WHERE p.negocio_id = p_negocio_id
    AND p.deleted_at IS NULL
    AND (
      CASE
        WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE 'America/Merida')::date
        ELSE (p.created_at AT TIME ZONE 'America/Merida')::date
      END
    ) BETWEEN p_fecha_desde AND p_fecha_hasta
    AND (
      CASE coalesce(nullif(btrim(p.tipo), ''), 'whatsapp')
        WHEN 'presencial' THEN v_hab_caja
        WHEN 'mostrador' THEN v_hab_mostrador
        WHEN 'whatsapp' THEN v_hab_recoger_domicilio
        WHEN 'mesa' THEN v_hab_mesas
        ELSE false
      END
    )
  ORDER BY p.created_at DESC;
END;
$function$;

COMMENT ON FUNCTION public.listar_pedidos_reporte_ventas_jornada(uuid, date, date) IS
  'Pedidos del reporte por fecha de negocio; SECURITY DEFINER con filtro de canal (módulos habilitados) sin RLS por fila.';

REVOKE ALL ON FUNCTION public.listar_pedidos_reporte_ventas_jornada(uuid, date, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.listar_pedidos_reporte_ventas_jornada(uuid, date, date) FROM anon;
GRANT EXECUTE ON FUNCTION public.listar_pedidos_reporte_ventas_jornada(uuid, date, date) TO authenticated;

COMMIT;