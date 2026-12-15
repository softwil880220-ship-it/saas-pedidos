-- Promociones por cantidad (paquete) por categoría de producto y canal de venta.
-- Aplicar a mano en Supabase.

BEGIN;

CREATE TABLE IF NOT EXISTS public.promociones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id uuid NOT NULL REFERENCES public.negocios (id) ON DELETE CASCADE,
  nombre text NOT NULL,
  categoria text NOT NULL,
  cantidad integer NOT NULL,
  precio_paquete numeric(10, 2) NOT NULL,
  dias_semana smallint[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}'::smallint[],
  hora_inicio time NULL,
  hora_fin time NULL,
  canales text[] NOT NULL DEFAULT '{mostrador,recoger_domicilio,mesas}'::text[],
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT promociones_cantidad_check CHECK (cantidad >= 2),
  CONSTRAINT promociones_precio_paquete_check CHECK (precio_paquete > 0),
  CONSTRAINT promociones_dias_semana_check CHECK (
    dias_semana <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[]
    AND cardinality(dias_semana) BETWEEN 1 AND 7
  ),
  CONSTRAINT promociones_horario_check CHECK (
    (hora_inicio IS NULL AND hora_fin IS NULL)
    OR (
      hora_inicio IS NOT NULL
      AND hora_fin IS NOT NULL
      AND hora_inicio <> hora_fin
    )
  ),
  CONSTRAINT promociones_canales_check CHECK (
    cardinality(canales) >= 1
    AND canales <@ ARRAY['mostrador', 'recoger_domicilio', 'mesas']::text[]
  )
);

COMMENT ON TABLE public.promociones IS
  'Promociones por cantidad sobre productos de una categoría (texto libre, igual que productos.categoria).';

COMMENT ON COLUMN public.promociones.categoria IS
  'Nombre de categoría de catálogo (mismo texto que productos.categoria).';

COMMENT ON COLUMN public.promociones.cantidad IS
  'Piezas incluidas en el paquete promocional (>= 2).';

COMMENT ON COLUMN public.promociones.precio_paquete IS
  'Precio fijo del paquete; las piezas sobrantes se cobran a precio base.';

COMMENT ON COLUMN public.promociones.dias_semana IS
  'Días ISO en los que aplica: 1=lunes … 7=domingo.';

COMMENT ON COLUMN public.promociones.hora_inicio IS
  'Inicio del horario (pared America/Merida en la app). NULL con hora_fin = todo el día.';

COMMENT ON COLUMN public.promociones.hora_fin IS
  'Fin exclusivo del horario. Si es menor que hora_inicio, cruza medianoche.';

COMMENT ON COLUMN public.promociones.canales IS
  'Canales restaurante: mostrador, recoger_domicilio, mesas (sin Caja/presencial).';

ALTER TABLE public.promociones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_select_promociones" ON public.promociones;
DROP POLICY IF EXISTS "tenant_insert_promociones" ON public.promociones;
DROP POLICY IF EXISTS "tenant_update_promociones" ON public.promociones;
DROP POLICY IF EXISTS "tenant_delete_promociones" ON public.promociones;

CREATE POLICY "tenant_select_promociones" ON public.promociones FOR SELECT TO authenticated
USING (negocio_id IS NOT NULL AND negocio_id = public.usuario_negocio_id());

CREATE POLICY "tenant_insert_promociones" ON public.promociones FOR INSERT TO authenticated
WITH CHECK (negocio_id = public.usuario_negocio_id());

CREATE POLICY "tenant_update_promociones" ON public.promociones FOR UPDATE TO authenticated
USING (negocio_id = public.usuario_negocio_id())
WITH CHECK (negocio_id = public.usuario_negocio_id());

CREATE POLICY "tenant_delete_promociones" ON public.promociones FOR DELETE TO authenticated
USING (negocio_id = public.usuario_negocio_id());

REVOKE ALL ON TABLE public.promociones FROM PUBLIC;
REVOKE ALL ON TABLE public.promociones FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.promociones TO authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLE public.promociones FROM authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'promociones'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.promociones;
  END IF;
END $$;

COMMIT;