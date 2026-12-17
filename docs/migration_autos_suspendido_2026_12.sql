-- ============================================================================
-- autos.suspendido — distinguir "lo apagó el sistema" de "lo pausó la concesionaria"
-- 2026-12-16
--
-- Problema: al aprobar una concesionaria (alta nueva o vuelta de una suspensión),
-- admin-actions ponía activo = true en TODOS sus autos, incluidos los que la
-- concesionaria había pausado a propósito.
--
-- Arreglo:
--   - Columna nueva autos.suspendido (true = lo apagó el sistema, no la agencia).
--   - El trigger trg_autos_solo_aprobadas, cuando fuerza activo = false porque la
--     concesionaria no está aprobada, ahora marca también suspendido = true.
--   - admin-actions: "suspender" marca suspendido sólo en los autos publicados;
--     "aprobar" reactiva sólo los autos con suspendido = true.
--
-- ORDEN: correr este SQL ANTES de desplegar el código de admin-actions que usa
-- la columna (si no, aprobar/suspender fallan con "column does not exist").
-- Es idempotente: se puede correr más de una vez.
-- ============================================================================

-- 1) Columna nueva
ALTER TABLE public.autos ADD COLUMN IF NOT EXISTS suspendido boolean NOT NULL DEFAULT false;

-- 2) Datos existentes: los autos apagados de concesionarias hoy no aprobadas
--    (pendientes o suspendidas) los apagó el sistema → vuelven al aprobar.
--    (Igual que el comportamiento anterior para esas agencias.)
UPDATE public.autos a
SET suspendido = true
FROM public.concesionarias c
WHERE a.concesionaria_id = c.id
  AND c.aprobada IS NOT TRUE
  AND a.activo IS FALSE
  AND a.suspendido IS FALSE;

-- 3) Trigger: mismo comportamiento que antes + marca suspendido
CREATE OR REPLACE FUNCTION public.autos_solo_concesionarias_aprobadas()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF coalesce(auth.role(), '') = 'service_role' THEN
    RETURN NEW;
  END IF;
  IF NEW.concesionaria_id IS NOT NULL AND NEW.activo IS TRUE AND NOT EXISTS (
    SELECT 1 FROM concesionarias WHERE id = NEW.concesionaria_id AND aprobada IS TRUE
  ) THEN
    NEW.activo := false;
    NEW.suspendido := true;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.autos_solo_concesionarias_aprobadas() FROM PUBLIC, anon, authenticated;
-- El trigger trg_autos_solo_aprobadas ya existe y apunta a esta función: no hace falta recrearlo.

-- 4) Verificación (sólo lectura)
-- SELECT column_name, data_type, column_default FROM information_schema.columns
--   WHERE table_name = 'autos' AND column_name = 'suspendido';
-- SELECT c.nombre, c.aprobada, count(*) FILTER (WHERE a.suspendido) AS suspendidos, count(*) AS total
--   FROM autos a JOIN concesionarias c ON c.id = a.concesionaria_id GROUP BY 1, 2 ORDER BY 2, 1;
