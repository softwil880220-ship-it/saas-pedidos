-- Verificación solo lectura: analítica vs suma manual (folios + pedidos sin rondas mesa).
-- Ejecutar en Supabase SQL Editor como usuario authenticated del negocio (dueño/admin).
-- Sustituir los literales marcados con -- REEMPLAZAR.

-- =============================================================================
-- 1) Mes: obtener_analitica_ventas_mes vs manual
-- =============================================================================

WITH params AS (
  SELECT
    '00000000-0000-0000-0000-000000000001'::uuid AS negocio_id, -- REEMPLAZAR: UUID del negocio
    '2026-12-01'::date AS mes -- REEMPLAZAR: primer día del mes a contrastar
),
zona AS (SELECT 'America/Merida'::text AS z),
fin AS (
  SELECT mes, ((mes + interval '1 month')::date - 1) AS fin
  FROM params
),
pedidos_neto AS (
  SELECT coalesce(sum(p.total), 0) AS monto, count(*)::bigint AS cnt
  FROM public.pedidos p
  LEFT JOIN public.jornadas j ON j.id = p.jornada_id AND j.negocio_id = p.negocio_id
  CROSS JOIN params par
  CROSS JOIN fin f
  CROSS JOIN zona
  WHERE p.negocio_id = par.negocio_id
    AND p.deleted_at IS NULL
    AND coalesce(btrim(p.tipo), '') <> 'mesa'
    AND (
      CASE WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE zona.z)::date
           ELSE (p.created_at AT TIME ZONE zona.z)::date END
    ) BETWEEN f.mes AND f.fin
),
folios_neto AS (
  SELECT
    coalesce(sum(public.analitica_venta_neta_folio_mesa(f.total_cobrado, f.propina_monto_aplicado)), 0) AS monto,
    count(*)::bigint AS cnt
  FROM public.mesas_folios f
  LEFT JOIN public.jornadas j ON j.id = f.jornada_id AND j.negocio_id = f.negocio_id
  CROSS JOIN params par
  CROSS JOIN fin f
  WHERE f.negocio_id = par.negocio_id
    AND f.estado = 'cerrada'
    AND public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)
      BETWEEN f.mes AND f.fin
),
manual AS (
  SELECT
    (SELECT monto FROM pedidos_neto) + (SELECT monto FROM folios_neto) AS total_vendido,
    (SELECT cnt FROM pedidos_neto) + (SELECT cnt FROM folios_neto) AS total_pedidos
),
rpc AS (
  SELECT
    (r->>'total_vendido')::numeric AS total_vendido,
    (r->>'total_pedidos')::bigint AS total_pedidos
  FROM params par,
       LATERAL public.obtener_analitica_ventas_mes(par.negocio_id, par.mes) AS r
)
SELECT
  'mes' AS prueba,
  manual.total_vendido AS esperado_monto,
  rpc.total_vendido AS analitica_monto,
  manual.total_vendido - rpc.total_vendido AS diff_monto,
  manual.total_pedidos AS esperado_pedidos,
  rpc.total_pedidos AS analitica_pedidos,
  manual.total_pedidos - rpc.total_pedidos AS diff_pedidos
FROM manual, rpc;

-- =============================================================================
-- 2) Días del mes: cada día de obtener_analitica_ventas_dias_mes vs manual
-- =============================================================================

WITH params AS (
  SELECT
    '00000000-0000-0000-0000-000000000001'::uuid AS negocio_id, -- REEMPLAZAR
    '2026-12-01'::date AS mes -- REEMPLAZAR
),
zona AS (SELECT 'America/Merida'::text AS z),
rango AS (
  SELECT
    mes,
    ((mes + interval '1 month')::date - 1) AS fin_mes,
    least(
      ((mes + interval '1 month')::date - 1),
      (now() AT TIME ZONE zona.z)::date
    ) AS dia_tope
  FROM params
  CROSS JOIN zona
),
pedidos_dia AS (
  SELECT
    (
      CASE WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE zona.z)::date
           ELSE (p.created_at AT TIME ZONE zona.z)::date END
    ) AS fecha,
    sum(p.total) AS total
  FROM public.pedidos p
  LEFT JOIN public.jornadas j ON j.id = p.jornada_id AND j.negocio_id = p.negocio_id
  CROSS JOIN params par
  CROSS JOIN rango r
  CROSS JOIN zona
  WHERE p.negocio_id = par.negocio_id
    AND p.deleted_at IS NULL
    AND coalesce(btrim(p.tipo), '') <> 'mesa'
    AND (
      CASE WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE zona.z)::date
           ELSE (p.created_at AT TIME ZONE zona.z)::date END
    ) BETWEEN r.mes AND r.dia_tope
  GROUP BY 1
),
folios_dia AS (
  SELECT
    public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en) AS fecha,
    sum(public.analitica_venta_neta_folio_mesa(f.total_cobrado, f.propina_monto_aplicado)) AS total
  FROM public.mesas_folios f
  LEFT JOIN public.jornadas j ON j.id = f.jornada_id AND j.negocio_id = f.negocio_id
  CROSS JOIN params par
  CROSS JOIN rango r
  WHERE f.negocio_id = par.negocio_id
    AND f.estado = 'cerrada'
    AND public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)
      BETWEEN r.mes AND r.dia_tope
  GROUP BY 1
),
manual_dia AS (
  SELECT fecha, sum(total) AS total
  FROM (
    SELECT fecha, total FROM pedidos_dia
    UNION ALL
    SELECT fecha, total FROM folios_dia WHERE fecha IS NOT NULL
  ) u
  GROUP BY fecha
),
rpc_dias AS (
  SELECT
    (elem->>'fecha')::date AS fecha,
    (elem->>'total')::numeric AS total
  FROM params par,
       LATERAL public.obtener_analitica_ventas_dias_mes(par.negocio_id, par.mes) AS r,
       LATERAL jsonb_array_elements(coalesce(r->'dias', '[]'::jsonb)) AS elem
)
SELECT
  coalesce(m.fecha, d.fecha) AS fecha,
  public.reporte_ventas_redondear_moneda(coalesce(m.total, 0)) AS manual_total,
  coalesce(d.total, 0) AS analitica_total,
  public.reporte_ventas_redondear_moneda(coalesce(m.total, 0)) - coalesce(d.total, 0) AS diff
FROM manual_dia m
FULL OUTER JOIN rpc_dias d ON d.fecha = m.fecha
ORDER BY 1;

-- =============================================================================
-- 3) Año: cada mes de obtener_analitica_ventas_anio vs manual
-- =============================================================================

WITH params AS (
  SELECT
    '00000000-0000-0000-0000-000000000001'::uuid AS negocio_id, -- REEMPLAZAR
    2026::int AS anio -- REEMPLAZAR
),
zona AS (SELECT 'America/Merida'::text AS z),
rango AS (
  SELECT
    anio,
    make_date(anio, 1, 1) AS inicio,
    (
      least(
        make_date(anio, 12, 31),
        (now() AT TIME ZONE zona.z)::date
      )
    ) AS fin_rango,
    CASE
      WHEN anio = extract(year FROM (now() AT TIME ZONE zona.z)::date)::int
        THEN date_trunc('month', (now() AT TIME ZONE zona.z)::date)::date
      ELSE make_date(anio, 12, 1)
    END AS mes_tope
  FROM params
  CROSS JOIN zona
),
pedidos_mes AS (
  SELECT
    date_trunc(
      'month',
      (
        CASE WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE zona.z)::date
             ELSE (p.created_at AT TIME ZONE zona.z)::date END
      )::timestamp
    )::date AS mes,
    sum(p.total) AS total
  FROM public.pedidos p
  LEFT JOIN public.jornadas j ON j.id = p.jornada_id AND j.negocio_id = p.negocio_id
  CROSS JOIN params par
  CROSS JOIN rango r
  CROSS JOIN zona
  WHERE p.negocio_id = par.negocio_id
    AND p.deleted_at IS NULL
    AND coalesce(btrim(p.tipo), '') <> 'mesa'
    AND (
      CASE WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE zona.z)::date
           ELSE (p.created_at AT TIME ZONE zona.z)::date END
    ) BETWEEN r.inicio AND r.fin_rango
  GROUP BY 1
),
folios_mes AS (
  SELECT
    date_trunc(
      'month',
      public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)::timestamp
    )::date AS mes,
    sum(public.analitica_venta_neta_folio_mesa(f.total_cobrado, f.propina_monto_aplicado)) AS total
  FROM public.mesas_folios f
  LEFT JOIN public.jornadas j ON j.id = f.jornada_id AND j.negocio_id = f.negocio_id
  CROSS JOIN params par
  CROSS JOIN rango r
  WHERE f.negocio_id = par.negocio_id
    AND f.estado = 'cerrada'
    AND public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)
      BETWEEN r.inicio AND r.fin_rango
  GROUP BY 1
),
manual_mes AS (
  SELECT mes, sum(total) AS total
  FROM (
    SELECT mes, total FROM pedidos_mes
    UNION ALL
    SELECT mes, total FROM folios_mes WHERE mes IS NOT NULL
  ) u
  GROUP BY mes
),
rpc_meses AS (
  SELECT
    (elem->>'mes')::date AS mes,
    (elem->>'total')::numeric AS total
  FROM params par,
       LATERAL public.obtener_analitica_ventas_anio(par.negocio_id, par.anio) AS r,
       LATERAL jsonb_array_elements(coalesce(r->'meses', '[]'::jsonb)) AS elem
)
SELECT
  coalesce(m.mes, d.mes) AS mes,
  public.reporte_ventas_redondear_moneda(coalesce(m.total, 0)) AS manual_total,
  coalesce(d.total, 0) AS analitica_total,
  public.reporte_ventas_redondear_moneda(coalesce(m.total, 0)) - coalesce(d.total, 0) AS diff
FROM manual_mes m
FULL OUTER JOIN rpc_meses d ON d.mes = m.mes
ORDER BY 1;

-- =============================================================================
-- 4) Rondas mesa excluidas (diagnóstico): filas que ya no entran a analítica
-- =============================================================================

WITH params AS (
  SELECT
    '00000000-0000-0000-0000-000000000001'::uuid AS negocio_id, -- REEMPLAZAR
    '2026-12-01'::date AS mes -- REEMPLAZAR
),
zona AS (SELECT 'America/Merida'::text AS z),
fin AS (
  SELECT mes, ((mes + interval '1 month')::date - 1) AS fin
  FROM params
)
SELECT count(*) AS rondas_mesa_excluidas,
       coalesce(sum(p.total), 0) AS monto_bruto_rondas_excluidas
FROM public.pedidos p
LEFT JOIN public.jornadas j ON j.id = p.jornada_id AND j.negocio_id = p.negocio_id
CROSS JOIN params par
CROSS JOIN fin f
CROSS JOIN zona
WHERE p.negocio_id = par.negocio_id
  AND p.deleted_at IS NULL
  AND coalesce(btrim(p.tipo), '') = 'mesa'
  AND (
    CASE WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE zona.z)::date
         ELSE (p.created_at AT TIME ZONE zona.z)::date END
  ) BETWEEN f.mes AND f.fin;