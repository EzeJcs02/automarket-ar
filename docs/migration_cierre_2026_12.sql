-- ============================================================================
-- CIERRE 2026-12-24 — FIORA MARKET. Un solo archivo con todo lo pendiente.
-- Pegar completo en el SQL Editor de Supabase y ejecutar. Se puede correr más de
-- una vez, y reemplaza a migration_limite_particulares_2026_12.sql si ya se corrió.
-- No borra datos ni toca publicaciones existentes.
--
--   1. autos: tope de 4 del particular y agencia propia.
--   2. Botón de arrepentimiento: faltan columnas y hoy todas las solicitudes fallan.
--   3. consultas: el particular no puede ver las que recibe ni las que envió.
--   4. Beneficios pagos: no se pueden autoasignar al registrarse ni volver eternos.
-- ============================================================================

BEGIN;

-- ─── 1. autos ───────────────────────────────────────────────────────────────
-- Hasta ahora sólo se controlaba en la pantalla: escribiendo directo a la API se
-- podían tener más de 4 activas, publicar a nombre de una agencia ajena o mandar
-- una fecha futura para que el aviso gratuito no venza. No afecta a service_role
-- (pagos, admin, crons).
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

  -- Con agencia: tiene que ser la propia. Se mira al crear o al cambiar de agencia, no en cada
  -- UPDATE: incrementar_vistas() actualiza el auto con el rol del visitante.
  IF NEW.concesionaria_id IS NOT NULL THEN
    IF (TG_OP = 'INSERT' OR NEW.concesionaria_id IS DISTINCT FROM OLD.concesionaria_id) AND NOT EXISTS (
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


-- ─── 2. arrepentimientos (Res. 424/2020) ────────────────────────────────────
-- Las columnas de migration_arrepentimientos_424.sql, que nunca se corrió. Sin la
-- vista de ese archivo: salteaba RLS y dejaba nombres y emails a la vista de todos.
ALTER TABLE public.arrepentimientos
  ADD COLUMN IF NOT EXISTS fecha_operacion         date,
  ADD COLUMN IF NOT EXISTS estado                  text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'en_proceso', 'resuelto', 'rechazado')),
  ADD COLUMN IF NOT EXISTS monto_pagado            numeric,
  ADD COLUMN IF NOT EXISTS ip_solicitante          text,
  ADD COLUMN IF NOT EXISTS fecha_limite_resolucion timestamptz,
  ADD COLUMN IF NOT EXISTS resuelto_at             timestamptz,
  ADD COLUMN IF NOT EXISTS notas_admin             text;

-- Sólo la escribe y la lee el servidor.
ALTER TABLE public.arrepentimientos ENABLE ROW LEVEL SECURITY;


-- ─── 3. consultas ───────────────────────────────────────────────────────────
-- Las policies que había sólo miran concesionaria_id, que en los autos de un
-- particular está vacío.
DROP POLICY IF EXISTS "consultas_select_particular" ON public.consultas;
CREATE POLICY "consultas_select_particular" ON public.consultas
  FOR SELECT TO authenticated USING (
    auto_id IN (SELECT id FROM public.autos WHERE user_id = auth.uid())
  );

DROP POLICY IF EXISTS "consultas_update_particular" ON public.consultas;
CREATE POLICY "consultas_update_particular" ON public.consultas
  FOR UPDATE TO authenticated
  USING (auto_id IN (SELECT id FROM public.autos WHERE user_id = auth.uid()))
  WITH CHECK (auto_id IN (SELECT id FROM public.autos WHERE user_id = auth.uid()));

-- El comprador ve las que mandó con el email de su cuenta.
DROP POLICY IF EXISTS "consultas_select_comprador" ON public.consultas;
CREATE POLICY "consultas_select_comprador" ON public.consultas
  FOR SELECT TO authenticated USING (
    lower(email_comprador) = lower(auth.jwt() ->> 'email')
  );


-- ─── 4. Beneficios pagos ────────────────────────────────────────────────────
-- Un trigger aparte de los que ya existen, para cubrir lo que les faltaba: al crear
-- la fila no reiniciaban plan/destacado/banner, y las fechas de vencimiento nuevas
-- se podían poner en NULL (= no vence nunca).
CREATE OR REPLACE FUNCTION public.guard_beneficios_pagos()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
  -- Sin rol = SQL editor / postgres.
  IF coalesce(auth.role(), 'service_role') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'autos' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.fijado_home_expira_at := NULL;
    ELSE
      NEW.fijado_home_expira_at := OLD.fijado_home_expira_at;
    END IF;

  ELSIF TG_TABLE_NAME = 'concesionarias' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.plan := 'free';
      NEW.destacada := false;
      NEW.banner_activo := false;
      NEW.banner_expira_at := NULL;
      NEW.cupos_destacados := 0;
      NEW.limite_vehiculos := 10;
    ELSE
      NEW.banner_expira_at := OLD.banner_expira_at;
    END IF;

  ELSIF TG_TABLE_NAME = 'profesionales' AND TG_OP = 'INSERT' THEN
    NEW.plan := 'base';
    NEW.plan_vence_at := NULL;
    NEW.destacado := false;
    NEW.verificado := false;
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.guard_beneficios_pagos() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_beneficios ON public.autos;
CREATE TRIGGER trg_guard_beneficios BEFORE INSERT OR UPDATE ON public.autos
  FOR EACH ROW EXECUTE FUNCTION public.guard_beneficios_pagos();

DROP TRIGGER IF EXISTS trg_guard_beneficios ON public.concesionarias;
CREATE TRIGGER trg_guard_beneficios BEFORE INSERT OR UPDATE ON public.concesionarias
  FOR EACH ROW EXECUTE FUNCTION public.guard_beneficios_pagos();

DROP TRIGGER IF EXISTS trg_guard_beneficios ON public.profesionales;
CREATE TRIGGER trg_guard_beneficios BEFORE INSERT OR UPDATE ON public.profesionales
  FOR EACH ROW EXECUTE FUNCTION public.guard_beneficios_pagos();

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Verificación (sólo lectura): tiene que dar 4, 3 y 7.
SELECT
  (SELECT count(*) FROM pg_trigger WHERE tgname IN ('trg_autos_reglas_publicacion', 'trg_guard_beneficios') AND tgenabled = 'O') AS triggers,
  (SELECT count(*) FROM pg_policies WHERE tablename = 'consultas' AND policyname IN ('consultas_select_particular', 'consultas_update_particular', 'consultas_select_comprador')) AS policies,
  (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'arrepentimientos' AND column_name IN ('fecha_operacion', 'estado', 'monto_pagado', 'ip_solicitante', 'fecha_limite_resolucion', 'resuelto_at', 'notas_admin')) AS columnas;
