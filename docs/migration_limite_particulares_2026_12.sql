-- ============================================================================
-- autos: tope de 4 publicaciones del particular + agencia propia
-- 2026-12-24
--
-- Problemas (los dos solo se controlaban en la pantalla):
--   1. Un particular podía tener más de 4 publicaciones activas escribiendo
--      directo a la API de Supabase.
--   2. autos_insert_own / autos_update_own aceptan la fila si user_id es el
--      propio, sin mirar concesionaria_id: se podía publicar un auto a nombre
--      de una agencia ajena (y de paso saltear el tope).
--   También: al insertar se podía mandar un renovado_at / created_at futuro, y
--   la publicación gratuita no vencía nunca a los 30 días.
--
-- Arreglo: un trigger BEFORE INSERT OR UPDATE. No afecta al webhook de pagos,
-- al admin ni a los crons (service_role), ni a las publicaciones que ya existen.
-- Es idempotente: se puede correr más de una vez.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.autos_reglas_publicacion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  -- Sin rol = SQL editor / postgres.
  IF coalesce(auth.role(), 'service_role') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
    NEW.renovado_at := now();
  END IF;

  -- Con agencia: tiene que ser la propia.
  IF NEW.concesionaria_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM concesionarias WHERE id = NEW.concesionaria_id AND user_id = auth.uid()
    ) THEN
      RAISE EXCEPTION 'La concesionaria no pertenece a tu cuenta' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Particular: hasta 4 activas. Solo se controla cuando una pasa a estar activa.
  IF NEW.activo IS TRUE AND (
    TG_OP = 'INSERT' OR OLD.activo IS NOT TRUE OR OLD.concesionaria_id IS NOT NULL
  ) THEN
    -- Evita que dos altas simultáneas pasen las dos.
    PERFORM pg_advisory_xact_lock(hashtext('autos_particular:' || auth.uid()::text));
    IF (
      SELECT count(*) FROM autos
      WHERE user_id = auth.uid() AND concesionaria_id IS NULL AND activo IS TRUE AND id IS DISTINCT FROM NEW.id
    ) >= 4 THEN
      RAISE EXCEPTION 'LIMITE_PUBLICACIONES' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.autos_reglas_publicacion() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_autos_reglas_publicacion ON public.autos;
CREATE TRIGGER trg_autos_reglas_publicacion
  BEFORE INSERT OR UPDATE ON public.autos
  FOR EACH ROW EXECUTE FUNCTION public.autos_reglas_publicacion();

-- Verificación (sólo lectura): tiene que devolver una fila con tgenabled = 'O'.
SELECT tgname, tgenabled FROM pg_trigger WHERE tgname = 'trg_autos_reglas_publicacion';
