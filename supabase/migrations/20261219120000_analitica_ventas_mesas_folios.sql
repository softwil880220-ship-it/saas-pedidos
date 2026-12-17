-- Analítica: Mesas por folios cerrados (neto sin propina), sin rondas pedidos.tipo='mesa'.
-- Aplicar manualmente en DEV y luego PROD antes de merge.
--
-- Rondas legacy: pedidos NO tienen mesa_folio_id; el enlace operativo es tipo='mesa',
-- cliente 'Mesa N', created_at >= abierta_en del folio (src/ejecutarEnvioCocina.js,
-- src/pedidosQueryHelpers.js). Al excluir tipo='mesa', las rondas dejan de contar en
-- analítica; la venta de mesa solo entra vía folio estado='cerrada'. Rondas huérfanas
-- (nunca cobradas / sin folio cerrado en el período) dejan de inflar totales (objetivo).
--
-- Mesas en por_canal: total_pedidos = COUNT(folios); 1 folio cerrado = 1 pedido (igual Reportes).
--
-- Reversa (manual):
-- Restaurar definiciones desde 20261027130000, 20261030100000, 20261029150000.

BEGIN;

-- ---------------------------------------------------------------------------
-- Helpers (search_path fijo; sin EXECUTE para anon)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.analitica_fecha_venta_folio_mesa(
  p_cerrada_en timestamptz,
  p_jornada_id uuid,
  p_jornada_abierta_en timestamptz
)
RETURNS date
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN p_jornada_id IS NOT NULL AND p_jornada_abierta_en IS NOT NULL THEN
      (p_jornada_abierta_en AT TIME ZONE 'America/Merida')::date
    WHEN p_cerrada_en IS NOT NULL THEN
      (p_cerrada_en AT TIME ZONE 'America/Merida')::date
    ELSE NULL
  END;
$function$;

COMMENT ON FUNCTION public.analitica_fecha_venta_folio_mesa(timestamptz, uuid, timestamptz) IS
  'Fecha de venta del folio mesa en America/Merida: jornada.abierta_en si hay jornada; si no, cerrada_en.';

CREATE OR REPLACE FUNCTION public.analitica_venta_neta_folio_mesa(
  p_total_cobrado numeric,
  p_propina_monto_aplicado numeric
)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT public.reporte_ventas_redondear_moneda(
    GREATEST(0, COALESCE(p_total_cobrado, 0) - COALESCE(p_propina_monto_aplicado, 0))
  );
$function$;

COMMENT ON FUNCTION public.analitica_venta_neta_folio_mesa(numeric, numeric) IS
  'Venta neta mesa: total_cobrado - propina (promos y descuentos ya en total_cobrado).';

REVOKE ALL ON FUNCTION public.analitica_fecha_venta_folio_mesa(timestamptz, uuid, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.analitica_fecha_venta_folio_mesa(timestamptz, uuid, timestamptz) FROM anon;

REVOKE ALL ON FUNCTION public.analitica_venta_neta_folio_mesa(numeric, numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.analitica_venta_neta_folio_mesa(numeric, numeric) FROM anon;

-- ---------------------------------------------------------------------------
-- Mes en curso
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.obtener_analitica_ventas_mes(
  p_negocio_id uuid,
  p_mes date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_zona text := 'America/Merida';
  v_hoy date;
  v_mes date;
  v_fin date;
  v_dias_en_mes integer;
  v_dia_actual integer;
  v_meta numeric;
  v_total_vendido numeric;
  v_total_pedidos bigint;
  v_por_canal jsonb;
BEGIN
  IF p_negocio_id IS NULL
    OR p_negocio_id IS DISTINCT FROM public.usuario_negocio_id()
    OR coalesce(public.usuario_actual_es_admin_o_dueno(), false) IS NOT TRUE
  THEN
    RAISE EXCEPTION 'Acceso denegado al negocio solicitado'
      USING ERRCODE = '42501';
  END IF;

  v_hoy := (now() AT TIME ZONE v_zona)::date;

  IF p_mes IS NULL THEN
    v_mes := date_trunc('month', v_hoy::timestamp)::date;
  ELSE
    v_mes := date_trunc('month', p_mes::timestamp)::date;
  END IF;

  v_fin := (v_mes + interval '1 month')::date - 1;
  v_dias_en_mes := (v_fin - v_mes) + 1;

  IF v_mes = date_trunc('month', v_hoy::timestamp)::date THEN
    v_dia_actual := extract(day FROM v_hoy)::integer;
  ELSE
    v_dia_actual := NULL;
  END IF;

  SELECT mv.monto
  INTO v_meta
  FROM public.metas_ventas mv
  WHERE mv.negocio_id = p_negocio_id
    AND mv.mes = v_mes;

  WITH pedidos_del_mes AS (
    SELECT
      p.total,
      p.tipo,
      p.tipo_entrega
    FROM public.pedidos p
    LEFT JOIN public.jornadas j
      ON j.id = p.jornada_id
     AND j.negocio_id = p.negocio_id
    WHERE p.negocio_id = p_negocio_id
      AND p.deleted_at IS NULL
      AND coalesce(btrim(p.tipo), '') <> 'mesa'
      AND (
        CASE
          WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE v_zona)::date
          ELSE (p.created_at AT TIME ZONE v_zona)::date
        END
      ) BETWEEN v_mes AND v_fin
  ),
  folios_del_mes AS (
    SELECT
      public.analitica_venta_neta_folio_mesa(f.total_cobrado, f.propina_monto_aplicado) AS total
    FROM public.mesas_folios f
    LEFT JOIN public.jornadas j
      ON j.id = f.jornada_id
     AND j.negocio_id = f.negocio_id
    WHERE f.negocio_id = p_negocio_id
      AND f.estado = 'cerrada'
      AND public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)
        BETWEEN v_mes AND v_fin
  ),
  clasificados AS (
    SELECT
      CASE
        WHEN public.reporte_ventas_coincide_filtro(pm.tipo, pm.tipo_entrega, 'caja') THEN 'caja'
        WHEN public.reporte_ventas_coincide_filtro(pm.tipo, pm.tipo_entrega, 'mostrador') THEN 'mostrador'
        WHEN public.reporte_ventas_coincide_filtro(pm.tipo, pm.tipo_entrega, 'whatsapp_sucursal') THEN 'whatsapp_sucursal'
        WHEN public.reporte_ventas_coincide_filtro(pm.tipo, pm.tipo_entrega, 'whatsapp_domicilio') THEN 'whatsapp_domicilio'
        ELSE NULL
      END AS canal,
      pm.total
    FROM pedidos_del_mes pm
  ),
  sumas_pedidos AS (
    SELECT
      cl.canal,
      count(*)::bigint AS pedidos,
      coalesce(sum(coalesce(cl.total, 0)), 0)::numeric AS total
    FROM clasificados cl
    WHERE cl.canal IS NOT NULL
    GROUP BY cl.canal
  ),
  suma_folios_mesas AS (
    SELECT
      count(*)::bigint AS pedidos,
      coalesce(sum(fd.total), 0)::numeric AS total
    FROM folios_del_mes fd
  ),
  sumas AS (
    SELECT sp.canal, sp.pedidos, sp.total
    FROM sumas_pedidos sp

    UNION ALL

    SELECT
      'mesas'::text AS canal,
      sf.pedidos,
      sf.total
    FROM suma_folios_mesas sf
    WHERE sf.pedidos > 0 OR sf.total <> 0
  ),
  canales AS (
    SELECT *
    FROM (
      VALUES
        ('caja'::text, 1),
        ('mostrador'::text, 2),
        ('whatsapp_domicilio'::text, 3),
        ('whatsapp_sucursal'::text, 4),
        ('mesas'::text, 5)
    ) AS lista(canal, orden)
  )
  SELECT
    coalesce((SELECT count(*)::bigint FROM pedidos_del_mes), 0)
      + coalesce((SELECT count(*)::bigint FROM folios_del_mes), 0),
    public.reporte_ventas_redondear_moneda(
      coalesce((SELECT sum(coalesce(pm.total, 0)) FROM pedidos_del_mes pm), 0)
      + coalesce((SELECT sum(fd.total) FROM folios_del_mes fd), 0)
    ),
    coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'canal', c.canal,
          'total', public.reporte_ventas_redondear_moneda(coalesce(s.total, 0)),
          'pedidos', coalesce(s.pedidos, 0)
        )
        ORDER BY c.orden
      )
      FROM canales c
      LEFT JOIN sumas s ON s.canal = c.canal
    ), '[]'::jsonb)
  INTO v_total_pedidos, v_total_vendido, v_por_canal;

  RETURN jsonb_build_object(
    'mes', v_mes,
    'hoy', v_hoy,
    'dias_en_mes', v_dias_en_mes,
    'dia_actual', v_dia_actual,
    'meta', v_meta,
    'total_vendido', coalesce(v_total_vendido, 0),
    'total_pedidos', coalesce(v_total_pedidos, 0),
    'por_canal', coalesce(v_por_canal, '[]'::jsonb)
  );
END;
$function$;

COMMENT ON FUNCTION public.obtener_analitica_ventas_mes(uuid, date) IS
  'Ventas del mes por fecha de negocio. Mesas: folios cerrados netos (1 folio = 1 pedido). Sin rondas tipo mesa. Solo dueño/admin.';

-- ---------------------------------------------------------------------------
-- Días del mes
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.obtener_analitica_ventas_dias_mes(
  p_negocio_id uuid,
  p_mes date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_zona text := 'America/Merida';
  v_hoy date;
  v_mes date;
  v_mes_actual date;
  v_fin date;
  v_dia_tope date;
  v_dias_en_mes integer;
  v_dia_actual integer;
  v_dias jsonb;
BEGIN
  IF p_negocio_id IS NULL
    OR p_negocio_id IS DISTINCT FROM public.usuario_negocio_id()
    OR coalesce(public.usuario_actual_es_admin_o_dueno(), false) IS NOT TRUE
  THEN
    RAISE EXCEPTION 'Acceso denegado al negocio solicitado'
      USING ERRCODE = '42501';
  END IF;

  v_hoy := (now() AT TIME ZONE v_zona)::date;
  v_mes_actual := date_trunc('month', v_hoy::timestamp)::date;

  IF p_mes IS NULL THEN
    v_mes := v_mes_actual;
  ELSE
    v_mes := date_trunc('month', p_mes::timestamp)::date;
  END IF;

  v_fin := (v_mes + interval '1 month')::date - 1;
  v_dias_en_mes := (v_fin - v_mes) + 1;

  IF v_mes = v_mes_actual THEN
    v_dia_actual := extract(day FROM v_hoy)::integer;
    v_dia_tope := v_hoy;
  ELSE
    v_dia_actual := NULL;
    v_dia_tope := v_fin;
  END IF;

  IF v_mes > v_mes_actual THEN
    RETURN jsonb_build_object(
      'mes', v_mes,
      'dia_actual', v_dia_actual,
      'dias_en_mes', v_dias_en_mes,
      'dias', '[]'::jsonb
    );
  END IF;

  WITH pedidos_del_mes AS (
    SELECT
      (
        CASE
          WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE v_zona)::date
          ELSE (p.created_at AT TIME ZONE v_zona)::date
        END
      ) AS fecha,
      p.total
    FROM public.pedidos p
    LEFT JOIN public.jornadas j
      ON j.id = p.jornada_id
     AND j.negocio_id = p.negocio_id
    WHERE p.negocio_id = p_negocio_id
      AND p.deleted_at IS NULL
      AND coalesce(btrim(p.tipo), '') <> 'mesa'
      AND (
        CASE
          WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE v_zona)::date
          ELSE (p.created_at AT TIME ZONE v_zona)::date
        END
      ) BETWEEN v_mes AND v_dia_tope
  ),
  folios_del_mes AS (
    SELECT
      public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en) AS fecha,
      public.analitica_venta_neta_folio_mesa(f.total_cobrado, f.propina_monto_aplicado) AS total
    FROM public.mesas_folios f
    LEFT JOIN public.jornadas j
      ON j.id = f.jornada_id
     AND j.negocio_id = f.negocio_id
    WHERE f.negocio_id = p_negocio_id
      AND f.estado = 'cerrada'
      AND public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)
        BETWEEN v_mes AND v_dia_tope
  ),
  ventas_por_dia AS (
    SELECT pm.fecha, pm.total
    FROM pedidos_del_mes pm
    WHERE pm.fecha IS NOT NULL

    UNION ALL

    SELECT fm.fecha, fm.total
    FROM folios_del_mes fm
    WHERE fm.fecha IS NOT NULL
  ),
  sumas AS (
    SELECT
      v.fecha,
      coalesce(sum(coalesce(v.total, 0)), 0)::numeric AS total
    FROM ventas_por_dia v
    GROUP BY v.fecha
  ),
  arranque AS (
    SELECT
      exists(SELECT 1 FROM pedidos_del_mes)
      OR exists(SELECT 1 FROM folios_del_mes) AS tiene_pedidos
  )
  SELECT
    CASE
      WHEN NOT a.tiene_pedidos THEN '[]'::jsonb
      ELSE coalesce((
        SELECT jsonb_agg(
          jsonb_build_object(
            'dia', extract(day FROM calendario.fecha)::integer,
            'fecha', calendario.fecha::date,
            'dow', extract(isodow FROM calendario.fecha)::integer,
            'total', public.reporte_ventas_redondear_moneda(coalesce(s.total, 0))
          )
          ORDER BY calendario.fecha
        )
        FROM generate_series(
          v_mes::timestamp,
          v_dia_tope::timestamp,
          interval '1 day'
        ) AS calendario(fecha)
        LEFT JOIN sumas s ON s.fecha = calendario.fecha::date
      ), '[]'::jsonb)
    END
  INTO v_dias
  FROM arranque a;

  RETURN jsonb_build_object(
    'mes', v_mes,
    'dia_actual', v_dia_actual,
    'dias_en_mes', v_dias_en_mes,
    'dias', coalesce(v_dias, '[]'::jsonb)
  );
END;
$function$;

COMMENT ON FUNCTION public.obtener_analitica_ventas_dias_mes(uuid, date) IS
  'Totales diarios del mes (pedidos sin rondas mesa + folios cerrados netos). Solo dueño/admin.';

-- ---------------------------------------------------------------------------
-- Año
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.obtener_analitica_ventas_anio(
  p_negocio_id uuid,
  p_anio int DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_zona text := 'America/Merida';
  v_hoy date;
  v_anio int;
  v_mes_actual date;
  v_mes_tope date;
  v_inicio_anio date;
  v_fin_rango date;
  v_meses jsonb;
BEGIN
  IF p_negocio_id IS NULL
    OR p_negocio_id IS DISTINCT FROM public.usuario_negocio_id()
    OR coalesce(public.usuario_actual_es_admin_o_dueno(), false) IS NOT TRUE
  THEN
    RAISE EXCEPTION 'Acceso denegado al negocio solicitado'
      USING ERRCODE = '42501';
  END IF;

  v_hoy := (now() AT TIME ZONE v_zona)::date;
  v_anio := coalesce(p_anio, extract(year FROM v_hoy)::int);

  IF v_anio = extract(year FROM v_hoy)::int THEN
    v_mes_actual := date_trunc('month', v_hoy::timestamp)::date;
    v_mes_tope := v_mes_actual;
  ELSE
    v_mes_actual := NULL;
    v_mes_tope := make_date(v_anio, 12, 1);
  END IF;

  v_inicio_anio := make_date(v_anio, 1, 1);
  v_fin_rango := (v_mes_tope + interval '1 month')::date - 1;

  WITH pedidos_del_rango AS (
    SELECT
      date_trunc(
        'month',
        (
          CASE
            WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE v_zona)::date
            ELSE (p.created_at AT TIME ZONE v_zona)::date
          END
        )::timestamp
      )::date AS mes,
      p.total
    FROM public.pedidos p
    LEFT JOIN public.jornadas j
      ON j.id = p.jornada_id
     AND j.negocio_id = p.negocio_id
    WHERE p.negocio_id = p_negocio_id
      AND p.deleted_at IS NULL
      AND coalesce(btrim(p.tipo), '') <> 'mesa'
      AND (
        CASE
          WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE v_zona)::date
          ELSE (p.created_at AT TIME ZONE v_zona)::date
        END
      ) BETWEEN v_inicio_anio AND v_fin_rango
  ),
  folios_del_rango AS (
    SELECT
      date_trunc(
        'month',
        public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)::timestamp
      )::date AS mes,
      public.analitica_venta_neta_folio_mesa(f.total_cobrado, f.propina_monto_aplicado) AS total
    FROM public.mesas_folios f
    LEFT JOIN public.jornadas j
      ON j.id = f.jornada_id
     AND j.negocio_id = f.negocio_id
    WHERE f.negocio_id = p_negocio_id
      AND f.estado = 'cerrada'
      AND public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)
        BETWEEN v_inicio_anio AND v_fin_rango
  ),
  ventas_por_mes AS (
    SELECT pr.mes, pr.total
    FROM pedidos_del_rango pr
  ),
  ventas_folios AS (
    SELECT fr.mes, fr.total
    FROM folios_del_rango fr
    WHERE fr.mes IS NOT NULL
  ),
  combinado AS (
    SELECT mes, total FROM ventas_por_mes
    UNION ALL
    SELECT mes, total FROM ventas_folios
  ),
  sumas AS (
    SELECT
      c.mes,
      coalesce(sum(coalesce(c.total, 0)), 0)::numeric AS total
    FROM combinado c
    GROUP BY c.mes
  ),
  arranque AS (
    SELECT min(s.mes) AS mes_inicio
    FROM sumas s
  )
  SELECT
    CASE
      WHEN a.mes_inicio IS NULL OR a.mes_inicio > v_mes_tope THEN '[]'::jsonb
      ELSE coalesce((
        SELECT jsonb_agg(
          jsonb_build_object(
            'mes', calendario.mes::date,
            'total', public.reporte_ventas_redondear_moneda(coalesce(s.total, 0))
          )
          ORDER BY calendario.mes
        )
        FROM generate_series(
          a.mes_inicio::timestamp,
          v_mes_tope::timestamp,
          interval '1 month'
        ) AS calendario(mes)
        LEFT JOIN sumas s ON s.mes = calendario.mes::date
      ), '[]'::jsonb)
    END
  INTO v_meses
  FROM arranque a;

  RETURN jsonb_build_object(
    'anio', v_anio,
    'mes_actual', v_mes_actual,
    'meses', coalesce(v_meses, '[]'::jsonb)
  );
END;
$function$;

COMMENT ON FUNCTION public.obtener_analitica_ventas_anio(uuid, int) IS
  'Totales mensuales del año (pedidos sin rondas mesa + folios cerrados netos). Solo dueño/admin.';

REVOKE ALL ON FUNCTION public.obtener_analitica_ventas_mes(uuid, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.obtener_analitica_ventas_mes(uuid, date) FROM anon;
GRANT EXECUTE ON FUNCTION public.obtener_analitica_ventas_mes(uuid, date) TO authenticated;

REVOKE ALL ON FUNCTION public.obtener_analitica_ventas_dias_mes(uuid, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.obtener_analitica_ventas_dias_mes(uuid, date) FROM anon;
GRANT EXECUTE ON FUNCTION public.obtener_analitica_ventas_dias_mes(uuid, date) TO authenticated;

REVOKE ALL ON FUNCTION public.obtener_analitica_ventas_anio(uuid, int) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.obtener_analitica_ventas_anio(uuid, int) FROM anon;
GRANT EXECUTE ON FUNCTION public.obtener_analitica_ventas_anio(uuid, int) TO authenticated;

COMMIT;