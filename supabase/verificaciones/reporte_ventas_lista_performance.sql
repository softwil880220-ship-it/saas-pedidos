-- =============================================================================
-- ██████  SOLO DEV. NUNCA EJECUTAR EN PRODUCCIÓN  ██████
-- =============================================================================
-- Medición de listar_pedidos_reporte_ventas_jornada (antes/después de migración
-- 20261210120000_reporte_ventas_lista_definer.sql).
--
-- Ejecutar cada parte por separado en Supabase SQL Editor (DEV).
-- Reemplazar en todas las partes:
--   • <NEGOCIO_ID>     — UUID del tenant de prueba
--   • <UUID_USUARIO_DEV> — sub de auth.users dueño del negocio (JWT)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Parte A — Siembra (~900 pedidos mes actual + ~5000 históricos)
-- ---------------------------------------------------------------------------
BEGIN;

DO $parte_a$
DECLARE
  v_negocio uuid := '<NEGOCIO_ID>'::uuid;
  v_jornada uuid;
  v_desde date := date_trunc('month', current_date)::date;
  v_hasta date := current_date;
  v_abierta timestamptz;
  i int;
  v_tipo text;
  v_dia int;
BEGIN
  v_abierta := (v_desde::timestamp AT TIME ZONE 'America/Merida');

  INSERT INTO public.jornadas (negocio_id, estado, abierta_en)
  VALUES (v_negocio, 'cerrada', v_abierta)
  RETURNING id INTO v_jornada;

  FOR i IN 1..900 LOOP
    v_tipo := (ARRAY['presencial', 'mostrador', 'whatsapp', 'mesa'])[1 + (i % 4)];
    v_dia := (i % GREATEST(1, (v_hasta - v_desde + 1)))::int;

    INSERT INTO public.pedidos (
      negocio_id,
      jornada_id,
      tipo,
      tipo_entrega,
      status,
      cliente,
      total,
      producto,
      lineas_detalle,
      created_at
    ) VALUES (
      v_negocio,
      v_jornada,
      v_tipo,
      'domicilio',
      'entregado',
      'perf-mes-' || i,
      100 + (i % 50),
      'Producto perf ' || i,
      jsonb_build_array(
        jsonb_build_object('nombre', 'Item perf', 'cantidad', 1, 'subtotal', 100)
      ),
      ((v_desde + v_dia)::timestamp AT TIME ZONE 'America/Merida')
    );
  END LOOP;

  FOR i IN 1..5000 LOOP
  INSERT INTO public.pedidos (
      negocio_id,
      tipo,
      tipo_entrega,
      status,
      cliente,
      total,
      producto,
      created_at
    ) VALUES (
      v_negocio,
      'presencial',
      'domicilio',
      'entregado',
      'perf-hist-' || i,
      50,
      'Hist perf',
      timestamptz '2024-01-01 12:00:00+00' + (i || ' hours')::interval
    );
  END LOOP;

  RAISE NOTICE 'Parte A: jornada sembrada id=% (mes % a %)', v_jornada, v_desde, v_hasta;
END;
$parte_a$;

COMMIT;

-- ---------------------------------------------------------------------------
-- Parte B — Medición EXPLAIN (correr ANTES y DESPUÉS de la migración)
-- ---------------------------------------------------------------------------
BEGIN;

SET LOCAL ROLE authenticated;
SELECT set_config(
  'request.jwt.claims',
  '{"sub":"<UUID_USUARIO_DEV>","role":"authenticated"}',
  true
);

EXPLAIN (ANALYZE, BUFFERS)
SELECT count(*)
FROM public.listar_pedidos_reporte_ventas_jornada(
  '<NEGOCIO_ID>'::uuid,
  date_trunc('month', current_date)::date,
  current_date
);

ROLLBACK;

-- ---------------------------------------------------------------------------
-- Parte C — Limpieza
-- Borra solo pedidos perf-* y la jornada sembrada; no toca otras jornadas del negocio.
-- ---------------------------------------------------------------------------
BEGIN;

CREATE TEMP TABLE _perf_jornadas ON COMMIT DROP AS
SELECT DISTINCT jornada_id AS id
FROM public.pedidos
WHERE negocio_id = '<NEGOCIO_ID>'::uuid
  AND cliente LIKE 'perf-mes-%'
  AND jornada_id IS NOT NULL;

DELETE FROM public.pedidos
WHERE negocio_id = '<NEGOCIO_ID>'::uuid
  AND (cliente LIKE 'perf-mes-%' OR cliente LIKE 'perf-hist-%');

DELETE FROM public.jornadas j
WHERE j.negocio_id = '<NEGOCIO_ID>'::uuid
  AND j.id IN (SELECT id FROM _perf_jornadas)
  AND NOT EXISTS (SELECT 1 FROM public.pedidos p WHERE p.jornada_id = j.id);

COMMIT;