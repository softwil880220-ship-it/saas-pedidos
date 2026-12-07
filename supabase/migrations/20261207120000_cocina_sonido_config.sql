-- Sonido de comandas nuevas en Vista Cocina (config por negocio + RPC admin).
-- Aplicar manualmente en DEV/PROD.

BEGIN;

ALTER TABLE public.negocios
  ADD COLUMN IF NOT EXISTS cocina_sonido_activo boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS cocina_sonido_volumen smallint NOT NULL DEFAULT 70;

ALTER TABLE public.negocios
  DROP CONSTRAINT IF EXISTS negocios_cocina_sonido_volumen_check;

ALTER TABLE public.negocios
  ADD CONSTRAINT negocios_cocina_sonido_volumen_check
  CHECK (cocina_sonido_volumen >= 0 AND cocina_sonido_volumen <= 100);

COMMENT ON COLUMN public.negocios.cocina_sonido_activo IS
  'Si true, Cocina puede reproducir sonido al entrar comandas nuevas en tiempo real.';

COMMENT ON COLUMN public.negocios.cocina_sonido_volumen IS
  'Volumen del sonido de Cocina (0–100).';

CREATE OR REPLACE FUNCTION public.actualizar_config_sonido_cocina(
  p_activo boolean,
  p_volumen integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_negocio_id uuid;
  v_volumen smallint;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF NOT public.usuario_actual_es_admin_o_dueno() THEN
    RAISE EXCEPTION 'No autorizado';
  END IF;

  v_negocio_id := public.usuario_negocio_id();
  IF v_negocio_id IS NULL THEN
    RAISE EXCEPTION 'Usuario sin negocio activo';
  END IF;

  v_volumen := GREATEST(0, LEAST(100, COALESCE(p_volumen, 0)))::smallint;

  UPDATE public.negocios
  SET
    cocina_sonido_activo = COALESCE(p_activo, true),
    cocina_sonido_volumen = v_volumen
  WHERE id = v_negocio_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Negocio no encontrado';
  END IF;
END;
$function$;

COMMENT ON FUNCTION public.actualizar_config_sonido_cocina(boolean, integer) IS
  'Actualiza cocina_sonido_activo y cocina_sonido_volumen del negocio del usuario (solo dueño/administrador).';

REVOKE ALL ON FUNCTION public.actualizar_config_sonido_cocina(boolean, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.actualizar_config_sonido_cocina(boolean, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.actualizar_config_sonido_cocina(boolean, integer) TO authenticated;

COMMIT;