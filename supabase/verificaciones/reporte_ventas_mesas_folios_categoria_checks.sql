-- Verificación solo lectura: reporte ventas 1c-4e (categoría/producto + folios cerrados).
-- Ejecutar como usuario authenticated del negocio (sesión con usuario_negocio_id()).
-- Sustituir literales marcados -- REEMPLAZAR.
--
-- NOTA: bloques que llaman public.obtener_reporte_ventas_jornada pueden devolver 42501
-- si el Editor no tiene JWT de authenticated. Use las secciones "SQL plano" al final.

-- =============================================================================
-- Parámetros comunes
-- =============================================================================

-- REEMPLAZAR negocio_id, fechas y filtro ('todos' | 'mesas')
-- \set no está en SQL Editor; copie los valores en cada CTE params.

-- =============================================================================
-- A) Conciliación: Σ bruto − promos − manuales vs Σ netos (pedidos + folios)
--    Filtros: todos y mesas (ejecutar dos veces cambiando filtro_venta)
-- =============================================================================

WITH params AS (
  SELECT
    '00000000-0000-0000-0000-000000000001'::uuid AS negocio_id, -- REEMPLAZAR
    '2026-12-01'::date AS fecha_desde, -- REEMPLAZAR
    '2026-12-31'::date AS fecha_hasta, -- REEMPLAZAR
    'mesas'::text AS filtro_venta -- REEMPLAZAR: 'todos' | 'mesas'
),
incluye_mesas AS (
  SELECT coalesce(nullif(btrim(p.filtro_venta), ''), 'todos') IN ('todos', 'mesas') AS v
  FROM params p
),
folios_en_rango AS (
  SELECT
    f.*,
    j.abierta_en AS jornada_abierta_en
  FROM public.mesas_folios f
  LEFT JOIN public.jornadas j ON j.id = f.jornada_id AND j.negocio_id = f.negocio_id
  CROSS JOIN params par
  WHERE f.negocio_id = par.negocio_id
    AND f.estado = 'cerrada'
    AND public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)
      BETWEEN par.fecha_desde AND par.fecha_hasta
),
pedidos_otros AS (
  SELECT p.*
  FROM public.pedidos p
  LEFT JOIN public.jornadas j ON j.id = p.jornada_id AND j.negocio_id = p.negocio_id
  CROSS JOIN params par
  WHERE p.negocio_id = par.negocio_id
    AND p.deleted_at IS NULL
    AND coalesce(btrim(p.tipo), '') <> 'mesa'
    AND (
      CASE WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE 'America/Merida')::date
           ELSE (p.created_at AT TIME ZONE 'America/Merida')::date END
    ) BETWEEN par.fecha_desde AND par.fecha_hasta
    AND public.reporte_ventas_coincide_filtro(p.tipo, p.tipo_entrega, par.filtro_venta)
),
rondas_validas AS (
  SELECT DISTINCT ON (p.id) p.id, f.id AS folio_id
  FROM public.pedidos p
  INNER JOIN folios_en_rango f
    ON f.numero_mesa IS NOT NULL
   AND p.negocio_id = (SELECT negocio_id FROM params)
   AND coalesce(btrim(p.tipo), '') = 'mesa'
   AND p.deleted_at IS NULL
   AND p.cliente = ('Mesa ' || f.numero_mesa::text)
   AND p.created_at >= f.abierta_en
   AND p.created_at <= f.cerrada_en
  CROSS JOIN incluye_mesas im
  WHERE im.v
  ORDER BY p.id, f.abierta_en DESC
),
pedidos_lineas AS (
  SELECT po.id, po.total, po.producto, po.lineas_detalle, po.descuento_promocion
  FROM pedidos_otros po
  UNION ALL
  SELECT p.id, p.total, p.producto, p.lineas_detalle, 0::numeric
  FROM public.pedidos p
  INNER JOIN rondas_validas rv ON rv.id = p.id
),
lineas_bruto AS (
  SELECT public.reporte_ventas_subtotal_linea(linea.value) AS subtotal
  FROM pedidos_lineas pl
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(pl.lineas_detalle) = 'array' THEN pl.lineas_detalle ELSE '[]'::jsonb END
  ) AS linea(value)
  UNION ALL
  SELECT public.reporte_ventas_redondear_moneda(coalesce(pl.total, 0))
  FROM pedidos_lineas pl
  WHERE (jsonb_typeof(pl.lineas_detalle) <> 'array' OR jsonb_array_length(pl.lineas_detalle) = 0)
    AND nullif(btrim(coalesce(pl.producto, '')), '') IS NOT NULL
),
neto_esperado AS (
  SELECT
    CASE WHEN (SELECT filtro_venta FROM params) = 'mesas' THEN 0
         ELSE coalesce((SELECT sum(total) FROM pedidos_otros), 0) END
    + CASE WHEN (SELECT v FROM incluye_mesas) THEN
        coalesce((
          SELECT sum(public.analitica_venta_neta_folio_mesa(f.total_cobrado, f.propina_monto_aplicado))
          FROM folios_en_rango f
        ), 0)
      ELSE 0 END AS monto
),
promos_esperado AS (
  SELECT
    coalesce((
      SELECT sum(coalesce(po.descuento_promocion, 0))
      FROM pedidos_otros po
      WHERE coalesce(btrim(po.tipo), '') = 'mostrador'
         OR coalesce(btrim(po.tipo), '') IN ('', 'whatsapp')
    ), 0)
    + CASE WHEN (SELECT v FROM incluye_mesas) THEN
        coalesce((SELECT sum(coalesce(f.descuento_promocion, 0)) FROM folios_en_rango f), 0)
      ELSE 0 END AS monto
),
manuales_esperado AS (
  SELECT CASE WHEN (SELECT v FROM incluye_mesas) THEN
      coalesce((SELECT sum(coalesce(f.descuento_monto_aplicado, 0)) FROM folios_en_rango f), 0)
    ELSE 0 END AS monto
),
bruto_esperado AS (
  SELECT public.reporte_ventas_redondear_moneda(coalesce(sum(lb.subtotal), 0)) AS monto
  FROM lineas_bruto lb
),
conciliacion AS (
  SELECT
    (SELECT monto FROM bruto_esperado) AS total_bruto,
    public.reporte_ventas_redondear_moneda((SELECT monto FROM promos_esperado)) AS promociones,
    public.reporte_ventas_redondear_moneda((SELECT monto FROM manuales_esperado)) AS descuentos_manuales,
    public.reporte_ventas_redondear_moneda(
      (SELECT monto FROM bruto_esperado)
      - public.reporte_ventas_redondear_moneda((SELECT monto FROM promos_esperado))
      - public.reporte_ventas_redondear_moneda((SELECT monto FROM manuales_esperado))
    ) AS monto_desde_bruto,
    public.reporte_ventas_redondear_moneda((SELECT monto FROM neto_esperado)) AS monto_neto_canal
)
SELECT
  'conciliacion' AS prueba,
  (SELECT filtro_venta FROM params) AS filtro,
  c.total_bruto,
  c.promociones,
  c.descuentos_manuales,
  c.monto_desde_bruto,
  c.monto_neto_canal,
  c.monto_desde_bruto - c.monto_neto_canal AS diff_bruto_vs_neto
FROM conciliacion c;

-- RPC (puede fallar 42501 en Editor sin JWT):
-- SELECT public.obtener_reporte_ventas_jornada(
--   (SELECT negocio_id FROM params),
--   (SELECT fecha_desde FROM params),
--   (SELECT fecha_hasta FROM params),
--   (SELECT filtro_venta FROM params)
-- );

-- =============================================================================
-- B) Drift folio: Σ líneas rondas vs folio.subtotal (NO ocultar diferencias)
-- =============================================================================

WITH params AS (
  SELECT
    '00000000-0000-0000-0000-000000000001'::uuid AS negocio_id, -- REEMPLAZAR
    '2026-12-01'::date AS fecha_desde,
    '2026-12-31'::date AS fecha_hasta
),
folios_en_rango AS (
  SELECT f.id, f.folio, f.numero_mesa, f.subtotal, f.abierta_en, f.cerrada_en
  FROM public.mesas_folios f
  LEFT JOIN public.jornadas j ON j.id = f.jornada_id AND j.negocio_id = f.negocio_id
  CROSS JOIN params par
  WHERE f.negocio_id = par.negocio_id
    AND f.estado = 'cerrada'
    AND public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)
      BETWEEN par.fecha_desde AND par.fecha_hasta
),
lineas_por_ronda AS (
  SELECT
    f.id AS folio_id,
    public.reporte_ventas_subtotal_linea(linea.value) AS subtotal
  FROM folios_en_rango f
  INNER JOIN public.pedidos p
    ON p.negocio_id = (SELECT negocio_id FROM params)
   AND coalesce(btrim(p.tipo), '') = 'mesa'
   AND p.deleted_at IS NULL
   AND p.cliente = ('Mesa ' || f.numero_mesa::text)
   AND p.created_at >= f.abierta_en
   AND p.created_at <= f.cerrada_en
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(p.lineas_detalle) = 'array' THEN p.lineas_detalle ELSE '[]'::jsonb END
  ) AS linea(value)
),
rondas_por_folio AS (
  SELECT
    f.id AS folio_id,
    f.folio,
    f.numero_mesa,
    public.reporte_ventas_redondear_moneda(f.subtotal) AS subtotal_folio,
    public.reporte_ventas_redondear_moneda(coalesce(sum(lp.subtotal), 0)) AS bruto_rondas
  FROM folios_en_rango f
  LEFT JOIN lineas_por_ronda lp ON lp.folio_id = f.id
  GROUP BY f.id, f.folio, f.numero_mesa, f.subtotal
)
SELECT
  folio_id,
  folio,
  numero_mesa,
  subtotal_folio,
  bruto_rondas,
  bruto_rondas - subtotal_folio AS drift
FROM rondas_por_folio
WHERE bruto_rondas IS DISTINCT FROM subtotal_folio
ORDER BY abs(bruto_rondas - subtotal_folio) DESC;

-- =============================================================================
-- C) Diagnóstico rondas mesa excluidas (huérfanas, mesa abierta, doble folio)
-- =============================================================================

WITH params AS (
  SELECT
    '00000000-0000-0000-0000-000000000001'::uuid AS negocio_id, -- REEMPLAZAR
    '2026-12-01'::date AS fecha_desde,
    '2026-12-31'::date AS fecha_hasta
),
folios_cerrados_rango AS (
  SELECT f.*
  FROM public.mesas_folios f
  LEFT JOIN public.jornadas j ON j.id = f.jornada_id AND j.negocio_id = f.negocio_id
  CROSS JOIN params par
  WHERE f.negocio_id = par.negocio_id
    AND f.estado = 'cerrada'
    AND public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)
      BETWEEN par.fecha_desde AND par.fecha_hasta
),
rondas_en_ventana_fecha_pedido AS (
  SELECT p.id, p.cliente, p.created_at, p.total
  FROM public.pedidos p
  LEFT JOIN public.jornadas j ON j.id = p.jornada_id AND j.negocio_id = p.negocio_id
  CROSS JOIN params par
  WHERE p.negocio_id = par.negocio_id
    AND coalesce(btrim(p.tipo), '') = 'mesa'
    AND p.deleted_at IS NULL
    AND (
      CASE WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE 'America/Merida')::date
           ELSE (p.created_at AT TIME ZONE 'America/Merida')::date END
    ) BETWEEN par.fecha_desde AND par.fecha_hasta
),
asignacion_folios AS (
  SELECT
    p.id AS pedido_id,
    count(f.id)::int AS folios_coincidentes
  FROM rondas_en_ventana_fecha_pedido p
  LEFT JOIN public.mesas_folios f
    ON f.negocio_id = (SELECT negocio_id FROM params)
   AND f.estado = 'cerrada'
   AND f.numero_mesa IS NOT NULL
   AND p.cliente = ('Mesa ' || f.numero_mesa::text)
   AND p.created_at >= f.abierta_en
   AND p.created_at <= f.cerrada_en
   AND f.id IN (SELECT id FROM folios_cerrados_rango)
  GROUP BY p.id
),
clasificacion AS (
  SELECT
    r.id,
    r.cliente,
    r.created_at,
    r.total,
    coalesce(a.folios_coincidentes, 0) AS folios_en_rango,
    CASE
      WHEN coalesce(a.folios_coincidentes, 0) = 0 THEN 'excluida_huerfana_o_abierta'
      WHEN a.folios_coincidentes > 1 THEN 'doble_folio_posible'
      ELSE 'incluida'
    END AS estado_ronda
  FROM rondas_en_ventana_fecha_pedido r
  LEFT JOIN asignacion_folios a ON a.pedido_id = r.id
)
SELECT estado_ronda, count(*) AS cantidad, sum(total) AS suma_total_bruto_pedido
FROM clasificacion
WHERE estado_ronda <> 'incluida'
GROUP BY estado_ronda
ORDER BY estado_ronda;

-- Detalle opcional de excluidas:
-- SELECT * FROM clasificacion WHERE estado_ronda <> 'incluida' ORDER BY created_at DESC LIMIT 50;

-- =============================================================================
-- D) Comparar RPC vs SQL plano (solo si RPC no devuelve 42501)
-- =============================================================================

-- Repita params de (A) y ejecute en app autenticada:
-- SELECT
--   (r->>'monto_acumulado')::numeric AS rpc_monto,
--   (r->>'total_bruto_lineas')::numeric AS rpc_bruto,
--   (r->>'promociones')::numeric AS rpc_promos,
--   (r->>'descuentos_manuales')::numeric AS rpc_manuales
-- FROM (
--   SELECT public.obtener_reporte_ventas_jornada(...) AS r
-- ) x;