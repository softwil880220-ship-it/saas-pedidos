-- Reportes > Ventas: categoría/producto alineados con mesas por folios cerrados (fase 1c-4e).
-- Reemplaza SOLO public.obtener_reporte_ventas_jornada (misma firma; JSON agrega promociones,
-- descuentos_manuales, total_bruto_lineas).
--
-- Regla Mesas: rondas (pedidos.tipo='mesa') solo si están ligadas a un folio estado='cerrada'
-- en el rango (misma ventana que MesaFoliosCobradosConsulta.cargarRondasFolioMesa).
-- Rondas huérfanas (mesa abierta, nunca cobrada, histórico sin folio) NO entran en
-- categoría/producto ni en el bruto del RPC; el resumen cuenta folios netos sin propina.
--
-- Aplicar manualmente en DEV y luego PROD antes de merge.

BEGIN;

CREATE OR REPLACE FUNCTION public.obtener_reporte_ventas_jornada(
  p_negocio_id uuid,
  p_fecha_desde date,
  p_fecha_hasta date,
  p_filtro_venta text DEFAULT 'todos'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_negocio_usuario uuid;
  v_total_pedidos bigint;
  v_monto_acumulado numeric;
  v_promociones numeric;
  v_descuentos_manuales numeric;
  v_total_bruto_lineas numeric;
  v_categorias jsonb;
  v_productos jsonb;
  v_incluye_mesas boolean;
BEGIN
  v_negocio_usuario := public.usuario_negocio_id();

  IF p_negocio_id IS NULL OR v_negocio_usuario IS NULL OR p_negocio_id <> v_negocio_usuario THEN
    RAISE EXCEPTION 'Acceso denegado al negocio solicitado'
      USING ERRCODE = '42501';
  END IF;

  v_incluye_mesas := coalesce(nullif(btrim(p_filtro_venta), ''), 'todos') IN ('todos', 'mesas');

  IF p_fecha_desde IS NULL OR p_fecha_hasta IS NULL THEN
    RETURN jsonb_build_object(
      'total_pedidos', 0,
      'monto_acumulado', 0,
      'promociones', 0,
      'descuentos_manuales', 0,
      'total_bruto_lineas', 0,
      'categorias', '[]'::jsonb,
      'productos', '[]'::jsonb
    );
  END IF;

  WITH folios_en_rango AS (
    SELECT
      f.id,
      f.numero_mesa,
      f.abierta_en,
      f.cerrada_en,
      f.subtotal,
      f.descuento_promocion,
      f.descuento_monto_aplicado,
      f.total_cobrado,
      f.propina_monto_aplicado
    FROM public.mesas_folios f
    LEFT JOIN public.jornadas j
      ON j.id = f.jornada_id
     AND j.negocio_id = f.negocio_id
    WHERE f.negocio_id = p_negocio_id
      AND f.estado = 'cerrada'
      AND public.analitica_fecha_venta_folio_mesa(f.cerrada_en, f.jornada_id, j.abierta_en)
        BETWEEN p_fecha_desde AND p_fecha_hasta
  ),
  pedidos_otros AS (
    SELECT
      p.id,
      p.total,
      p.producto,
      p.lineas_detalle,
      p.tipo,
      p.tipo_entrega,
      p.descuento_promocion
    FROM public.pedidos p
    LEFT JOIN public.jornadas j
      ON j.id = p.jornada_id
     AND j.negocio_id = p.negocio_id
    WHERE p.negocio_id = p_negocio_id
      AND p.deleted_at IS NULL
      AND coalesce(btrim(p.tipo), '') <> 'mesa'
      AND (
        CASE
          WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE 'America/Merida')::date
          ELSE (p.created_at AT TIME ZONE 'America/Merida')::date
        END
      ) BETWEEN p_fecha_desde AND p_fecha_hasta
      AND public.reporte_ventas_coincide_filtro(p.tipo, p.tipo_entrega, p_filtro_venta)
  ),
  rondas_mesa_validas AS (
    SELECT DISTINCT ON (p.id)
      p.id,
      p.total,
      p.producto,
      p.lineas_detalle,
      p.tipo,
      p.tipo_entrega,
      0::numeric AS descuento_promocion
    FROM public.pedidos p
    INNER JOIN folios_en_rango f
      ON f.numero_mesa IS NOT NULL
     AND p.negocio_id = p_negocio_id
     AND coalesce(btrim(p.tipo), '') = 'mesa'
     AND p.deleted_at IS NULL
     AND p.cliente = ('Mesa ' || f.numero_mesa::text)
     AND p.created_at >= f.abierta_en
     AND p.created_at <= f.cerrada_en
    WHERE v_incluye_mesas
    ORDER BY p.id, f.abierta_en DESC
  ),
  pedidos_para_lineas AS (
    SELECT
      po.id,
      po.total,
      po.producto,
      po.lineas_detalle
    FROM pedidos_otros po

    UNION ALL

    SELECT
      rm.id,
      rm.total,
      rm.producto,
      rm.lineas_detalle
    FROM rondas_mesa_validas rm
  ),
  resumen_pedidos AS (
    SELECT
      count(*)::bigint AS cnt,
      coalesce(sum(coalesce(po.total, 0)), 0)::numeric AS monto_neto
    FROM pedidos_otros po
  ),
  resumen_folios AS (
    SELECT
      count(*)::bigint AS cnt,
      coalesce(
        sum(
          public.analitica_venta_neta_folio_mesa(f.total_cobrado, f.propina_monto_aplicado)
        ),
        0
      )::numeric AS monto_neto,
      coalesce(sum(coalesce(f.descuento_promocion, 0)), 0)::numeric AS promos_folio,
      coalesce(sum(coalesce(f.descuento_monto_aplicado, 0)), 0)::numeric AS manuales_folio
    FROM folios_en_rango f
    WHERE v_incluye_mesas
  ),
  promos_pedidos AS (
    SELECT coalesce(sum(coalesce(p.descuento_promocion, 0)), 0)::numeric AS monto
    FROM public.pedidos p
    LEFT JOIN public.jornadas j
      ON j.id = p.jornada_id
     AND j.negocio_id = p.negocio_id
    WHERE p.negocio_id = p_negocio_id
      AND p.deleted_at IS NULL
      AND coalesce(btrim(p.tipo), '') <> 'mesa'
      AND (
        coalesce(btrim(p.tipo), '') = 'mostrador'
        OR coalesce(btrim(p.tipo), '') IN ('', 'whatsapp')
      )
      AND (
        CASE
          WHEN j.id IS NOT NULL THEN (j.abierta_en AT TIME ZONE 'America/Merida')::date
          ELSE (p.created_at AT TIME ZONE 'America/Merida')::date
        END
      ) BETWEEN p_fecha_desde AND p_fecha_hasta
      AND public.reporte_ventas_coincide_filtro(p.tipo, p.tipo_entrega, p_filtro_venta)
  ),
  lineas_expandidas AS (
    SELECT
      public.reporte_ventas_resolver_categoria_linea(linea.value, p_negocio_id) AS categoria,
      public.reporte_ventas_cantidad_linea(linea.value) AS cantidad,
      public.reporte_ventas_subtotal_linea(linea.value) AS subtotal
    FROM pedidos_para_lineas pf
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE
        WHEN jsonb_typeof(pf.lineas_detalle) = 'array' THEN pf.lineas_detalle
        ELSE '[]'::jsonb
      END
    ) AS linea(value)
  ),
  legacy_lineas AS (
    SELECT
      public.reporte_ventas_redondear_moneda(coalesce(pf.total, 0)) AS subtotal
    FROM pedidos_para_lineas pf
    WHERE (
      jsonb_typeof(pf.lineas_detalle) <> 'array'
      OR jsonb_array_length(pf.lineas_detalle) = 0
    )
      AND nullif(btrim(coalesce(pf.producto, '')), '') IS NOT NULL
  ),
  bruto_totales AS (
    SELECT
      coalesce(
        (SELECT sum(le.subtotal) FROM lineas_expandidas le),
        0
      )
      + coalesce(
        (SELECT sum(ll.subtotal) FROM legacy_lineas ll),
        0
      ) AS bruto_sin_redondear
  ),
  categorias AS (
    SELECT
      le.categoria AS nombre,
      sum(le.cantidad) AS cantidad_vendida,
      public.reporte_ventas_redondear_moneda(sum(le.subtotal)) AS total_facturado
    FROM lineas_expandidas le
    GROUP BY le.categoria
  ),
  lineas_producto AS (
    SELECT
      public.reporte_ventas_clave_producto_linea(linea.value) AS clave,
      public.reporte_ventas_nombre_base_producto_linea(linea.value) AS nombre,
      public.reporte_ventas_cantidad_linea(linea.value) AS cantidad,
      public.reporte_ventas_subtotal_linea(linea.value) AS subtotal
    FROM pedidos_para_lineas pf
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE
        WHEN jsonb_typeof(pf.lineas_detalle) = 'array' THEN pf.lineas_detalle
        ELSE '[]'::jsonb
      END
    ) AS linea(value)
  ),
  legacy_producto AS (
    SELECT
      'resumen:' || btrim(pf.producto) AS clave,
      btrim(pf.producto) AS nombre,
      1::numeric AS cantidad,
      public.reporte_ventas_redondear_moneda(coalesce(pf.total, 0)) AS subtotal
    FROM pedidos_para_lineas pf
    WHERE (
      jsonb_typeof(pf.lineas_detalle) <> 'array'
      OR jsonb_array_length(pf.lineas_detalle) = 0
    )
      AND nullif(btrim(coalesce(pf.producto, '')), '') IS NOT NULL
  ),
  lineas_agregadas AS (
    SELECT lp.clave, lp.nombre, lp.cantidad, lp.subtotal
    FROM lineas_producto lp

    UNION ALL

    SELECT lg.clave, lg.nombre, lg.cantidad, lg.subtotal
    FROM legacy_producto lg
  ),
  productos AS (
    SELECT
      min(la.nombre) AS nombre,
      sum(la.cantidad) AS cantidad_vendida,
      public.reporte_ventas_redondear_moneda(sum(la.subtotal)) AS total_facturado
    FROM lineas_agregadas la
    GROUP BY la.clave
  ),
  totales_finales AS (
    SELECT
      CASE
        WHEN coalesce(nullif(btrim(p_filtro_venta), ''), 'todos') = 'mesas' THEN rf.cnt
        ELSE rp.cnt + CASE WHEN v_incluye_mesas THEN rf.cnt ELSE 0 END
      END AS total_pedidos,
      CASE
        WHEN coalesce(nullif(btrim(p_filtro_venta), ''), 'todos') = 'mesas' THEN rf.monto_neto
        ELSE rp.monto_neto + CASE WHEN v_incluye_mesas THEN rf.monto_neto ELSE 0 END
      END AS monto_neto_resumen,
      public.reporte_ventas_redondear_moneda(bt.bruto_sin_redondear) AS total_bruto_lineas,
      public.reporte_ventas_redondear_moneda(
        coalesce((SELECT monto FROM promos_pedidos), 0)
        + CASE WHEN v_incluye_mesas THEN coalesce(rf.promos_folio, 0) ELSE 0 END
      ) AS promociones,
      public.reporte_ventas_redondear_moneda(
        CASE WHEN v_incluye_mesas THEN coalesce(rf.manuales_folio, 0) ELSE 0 END
      ) AS descuentos_manuales
    FROM resumen_pedidos rp
    CROSS JOIN resumen_folios rf
    CROSS JOIN bruto_totales bt
  )
  SELECT
    tf.total_pedidos,
    public.reporte_ventas_redondear_moneda(
      tf.total_bruto_lineas - tf.promociones - tf.descuentos_manuales
    ),
    tf.promociones,
    tf.descuentos_manuales,
    tf.total_bruto_lineas,
    coalesce(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'nombre', c.nombre,
            'cantidad_vendida', c.cantidad_vendida,
            'total_facturado', c.total_facturado
          )
          ORDER BY lower(c.nombre)
        )
        FROM categorias c
      ),
      '[]'::jsonb
    ),
    coalesce(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'nombre', p.nombre,
            'cantidad_vendida', p.cantidad_vendida,
            'total_facturado', p.total_facturado
          )
          ORDER BY lower(p.nombre)
        )
        FROM productos p
      ),
      '[]'::jsonb
    )
  INTO
    v_total_pedidos,
    v_monto_acumulado,
    v_promociones,
    v_descuentos_manuales,
    v_total_bruto_lineas,
    v_categorias,
    v_productos
  FROM totales_finales tf;

  RETURN jsonb_build_object(
    'total_pedidos', coalesce(v_total_pedidos, 0),
    'monto_acumulado', coalesce(v_monto_acumulado, 0),
    'promociones', coalesce(v_promociones, 0),
    'descuentos_manuales', coalesce(v_descuentos_manuales, 0),
    'total_bruto_lineas', coalesce(v_total_bruto_lineas, 0),
    'categorias', coalesce(v_categorias, '[]'::jsonb),
    'productos', coalesce(v_productos, '[]'::jsonb)
  );
END;
$function$;

COMMENT ON FUNCTION public.obtener_reporte_ventas_jornada(uuid, date, date, text) IS
  'Reporte de ventas por fecha de negocio: pedidos (sin rondas mesa) + folios cerrados netos; '
  'categoría/producto en bruto de línea; promociones y descuentos manuales desglosados (1c-4e).';

REVOKE ALL ON FUNCTION public.obtener_reporte_ventas_jornada(uuid, date, date, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.obtener_reporte_ventas_jornada(uuid, date, date, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.obtener_reporte_ventas_jornada(uuid, date, date, text) TO authenticated;

COMMIT;