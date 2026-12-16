-- ==============================================================================
-- TELVY CLIENT PORTAL — MIGRACIÓN: portal_cuenta_usuario de 1:1 a muchos-a-muchos
-- ==============================================================================
-- OBJETIVO:
--   Permitir múltiples cuentas (contactos) por cliente y múltiples clientes por
--   usuario de Auth, pasando de:
--     PK (auth_user_id) + UNIQUE (cliente)
--   a:
--     PK (auth_user_id, cliente)
--
-- NOTA OPERATIVA:
--   El despliegue del portal NO corre `db push`. Esta migración se aplica A MANO
--   ANTES de desplegar el código nuevo, usando:
--     psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261216000000_portal_cuenta_usuario_muchos_a_muchos.sql
--   El panel de Migrations de Supabase sólo registra lo aplicado por CLI, por lo
--   que quedará como "pendiente" en ese historial aunque ya esté aplicada.
--
-- RESPALDO OBLIGATORIO ANTES DE APLICAR:
--   pg_dump "$DATABASE_URL" -t public.portal_cuenta_usuario --data-only --inserts > respaldo_portal_cuenta_usuario_$(date +%Y%m%d_%H%M%S).sql
--   psql "$DATABASE_URL" -c "SELECT * FROM public.portal_cuenta_usuario ORDER BY cliente, auth_user_id;"
-- ==============================================================================

BEGIN;

DO $$
DECLARE
  v_total_antes     INTEGER;
  v_users_antes     INTEGER;
  v_clientes_antes  INTEGER;
  v_total_despues   INTEGER;
  v_pk_name         TEXT;
  v_pk_cols         name[];
  v_uniq_rec        RECORD;
  v_tiene_uniq_cli  BOOLEAN;
  v_pk_nueva_cols   name[];
BEGIN
  -- 1. Conteo previo e impresión (si ya está en esquema 1:1 y hay duplicados inesperados, aborta)
  SELECT
    COUNT(*),
    COUNT(DISTINCT auth_user_id),
    COUNT(DISTINCT cliente)
  INTO v_total_antes, v_users_antes, v_clientes_antes
  FROM public.portal_cuenta_usuario;

  RAISE NOTICE '[migracion N:M] Conteo ANTES -> total_filas=%, auth_user_id_distintos=%, clientes_distintos=%',
    v_total_antes, v_users_antes, v_clientes_antes;

  -- Localizar PK actual por FORMA (contype = 'p'), no por nombre
  SELECT
    c.conname,
    ARRAY(
      SELECT a.attname
      FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
      JOIN pg_attribute a
        ON a.attrelid = c.conrelid AND a.attnum = k.attnum
      ORDER BY k.ord
    )
  INTO v_pk_name, v_pk_cols
  FROM pg_constraint c
  WHERE c.conrelid = 'public.portal_cuenta_usuario'::regclass
    AND c.contype = 'p';

  -- Si aún tiene la PK vieja (1 columna auth_user_id), verificar invariante 1:1 antes de migrar
  IF v_pk_cols = ARRAY['auth_user_id']::name[] THEN
    IF v_users_antes <> v_total_antes OR v_clientes_antes <> v_total_antes THEN
      RAISE EXCEPTION
        'Abortado: se encontraron filas duplicadas antes de migrar (total=%, users=%, clientes=%). Revisar datos antes de continuar.',
        v_total_antes, v_users_antes, v_clientes_antes;
    END IF;
  END IF;

  -- 2 y 3. Localizar y soltar cualquier UNIQUE sobre (cliente) por FORMA (contype = 'u'), no por nombre
  FOR v_uniq_rec IN
    SELECT
      c.conname,
      ARRAY(
        SELECT a.attname
        FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
        JOIN pg_attribute a
          ON a.attrelid = c.conrelid AND a.attnum = k.attnum
        ORDER BY k.ord
      ) AS cols
    FROM pg_constraint c
    WHERE c.conrelid = 'public.portal_cuenta_usuario'::regclass
      AND c.contype = 'u'
  LOOP
    IF v_uniq_rec.cols = ARRAY['cliente']::name[] THEN
      RAISE NOTICE '[migracion N:M] Soltando restricción UNIQUE(cliente): %', v_uniq_rec.conname;
      EXECUTE format(
        'ALTER TABLE public.portal_cuenta_usuario DROP CONSTRAINT %I',
        v_uniq_rec.conname
      );
    END IF;
  END LOOP;

  -- 4. Cambiar PK de (auth_user_id) a (auth_user_id, cliente) por FORMA (idempotente)
  IF v_pk_cols = ARRAY['auth_user_id', 'cliente']::name[] THEN
    RAISE NOTICE '[migracion N:M] La PK (auth_user_id, cliente) ya existe (%), sin cambios.', v_pk_name;
  ELSIF v_pk_cols = ARRAY['auth_user_id']::name[] THEN
    RAISE NOTICE '[migracion N:M] Reemplazando PK % (auth_user_id) por PRIMARY KEY (auth_user_id, cliente)', v_pk_name;
    EXECUTE format(
      'ALTER TABLE public.portal_cuenta_usuario DROP CONSTRAINT %I',
      v_pk_name
    );
    ALTER TABLE public.portal_cuenta_usuario
      ADD CONSTRAINT portal_cuenta_usuario_pkey PRIMARY KEY (auth_user_id, cliente);
  ELSE
    RAISE EXCEPTION
      'Abortado: forma de PK inesperada en portal_cuenta_usuario (nombre=%, columnas=%).',
      v_pk_name, v_pk_cols;
  END IF;

  -- 5. Conservar índices existentes
  CREATE INDEX IF NOT EXISTS idx_portal_cuenta_usuario_cliente
    ON public.portal_cuenta_usuario(cliente);
  CREATE INDEX IF NOT EXISTS idx_portal_cuenta_usuario_email
    ON public.portal_cuenta_usuario(email);

  -- 6. Verificación DENTRO de la misma transacción, antes del COMMIT
  SELECT EXISTS (
    SELECT 1
    FROM pg_constraint c
    WHERE c.conrelid = 'public.portal_cuenta_usuario'::regclass
      AND c.contype = 'u'
      AND ARRAY(
        SELECT a.attname
        FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
        JOIN pg_attribute a
          ON a.attrelid = c.conrelid AND a.attnum = k.attnum
        ORDER BY k.ord
      ) = ARRAY['cliente']::name[]
  ) INTO v_tiene_uniq_cli;

  IF v_tiene_uniq_cli THEN
    RAISE EXCEPTION 'Verificación fallida: todavía existe una restricción UNIQUE(cliente) en portal_cuenta_usuario.';
  END IF;

  SELECT ARRAY(
    SELECT a.attname
    FROM unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
    JOIN pg_attribute a
      ON a.attrelid = c.conrelid AND a.attnum = k.attnum
    ORDER BY k.ord
  )
  INTO v_pk_nueva_cols
  FROM pg_constraint c
  WHERE c.conrelid = 'public.portal_cuenta_usuario'::regclass
    AND c.contype = 'p';

  IF v_pk_nueva_cols IS DISTINCT FROM ARRAY['auth_user_id', 'cliente']::name[] THEN
    RAISE EXCEPTION 'Verificación fallida: la PK nueva es %, se esperaba {auth_user_id,cliente}.', v_pk_nueva_cols;
  END IF;

  SELECT COUNT(*) INTO v_total_despues FROM public.portal_cuenta_usuario;
  IF v_total_despues <> v_total_antes THEN
    RAISE EXCEPTION 'Verificación fallida: el conteo de filas cambió (antes=%, despues=%).', v_total_antes, v_total_despues;
  END IF;

  RAISE NOTICE '[migracion N:M] Verificación OK -> total_filas=%, pk_columnas=%', v_total_despues, v_pk_nueva_cols;
END $$;

COMMIT;

-- 7. Sonda de verificación como SELECT (legible en cualquier editor SQL o psql)
SELECT
  (SELECT COUNT(*) FROM public.portal_cuenta_usuario) AS total_filas,
  (SELECT COUNT(DISTINCT auth_user_id) FROM public.portal_cuenta_usuario) AS auth_user_id_distintos,
  (SELECT COUNT(DISTINCT cliente) FROM public.portal_cuenta_usuario) AS clientes_distintos,
  (
    SELECT ARRAY(
      SELECT a.attname
      FROM pg_constraint c
      CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
      JOIN pg_attribute a
        ON a.attrelid = c.conrelid AND a.attnum = k.attnum
      WHERE c.conrelid = 'public.portal_cuenta_usuario'::regclass
        AND c.contype = 'p'
      ORDER BY k.ord
    )
  ) AS pk_columnas,
  EXISTS (
    SELECT 1
    FROM pg_constraint c
    CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS k(attnum, ord)
    JOIN pg_attribute a
      ON a.attrelid = c.conrelid AND a.attnum = k.attnum
    WHERE c.conrelid = 'public.portal_cuenta_usuario'::regclass
      AND c.contype = 'u'
    GROUP BY c.oid
    HAVING ARRAY_AGG(a.attname ORDER BY k.ord) = ARRAY['cliente']::name[]
  ) AS tiene_unique_solo_cliente,
  (
    SELECT array_agg(indexname ORDER BY indexname)
    FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'portal_cuenta_usuario'
  ) AS indices;
