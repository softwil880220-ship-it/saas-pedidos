-- Disponibilidad por día ISO (1=lunes … 7=domingo) y rango horario opcional en zona de negocio.
-- Los productos existentes quedan con todos los días y sin límite de horas (todo el día).

BEGIN;

ALTER TABLE public.productos
  ADD COLUMN IF NOT EXISTS dias_disponibles smallint[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}'::smallint[],
  ADD COLUMN IF NOT EXISTS hora_desde time NULL,
  ADD COLUMN IF NOT EXISTS hora_hasta time NULL;

ALTER TABLE public.productos
  DROP CONSTRAINT IF EXISTS productos_dias_disponibles_check;

ALTER TABLE public.productos
  ADD CONSTRAINT productos_dias_disponibles_check CHECK (
    dias_disponibles <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[]
    AND cardinality(dias_disponibles) BETWEEN 1 AND 7
  );

ALTER TABLE public.productos
  DROP CONSTRAINT IF EXISTS productos_horario_disponibilidad_check;

ALTER TABLE public.productos
  ADD CONSTRAINT productos_horario_disponibilidad_check CHECK (
    (hora_desde IS NULL AND hora_hasta IS NULL)
    OR (
      hora_desde IS NOT NULL
      AND hora_hasta IS NOT NULL
      AND hora_desde <> hora_hasta
    )
  );

COMMENT ON COLUMN public.productos.dias_disponibles IS
  'Días ISO en los que el producto se puede vender: 1=lunes … 7=domingo.';

COMMENT ON COLUMN public.productos.hora_desde IS
  'Hora de inicio de venta (pared America/Merida en la app). NULL con hora_hasta = todo el día.';

COMMENT ON COLUMN public.productos.hora_hasta IS
  'Hora de fin exclusiva de venta. Si es menor que hora_desde, el rango cruza medianoche.';

COMMIT;