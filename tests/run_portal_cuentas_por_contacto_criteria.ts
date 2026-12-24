import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(REPO_ROOT, 'app');
const BASE_MIGRATION_PATH = path.join(
  REPO_ROOT,
  'supabase',
  'migrations',
  '20261111000000_portal_cuenta_usuario.sql'
);
const MIGRATION_PATH = path.join(
  REPO_ROOT,
  'supabase',
  'migrations',
  '20261216000000_portal_cuenta_usuario_muchos_a_muchos.sql'
);
const MIDDLEWARE_PATH = path.join(APP_DIR, 'src', 'middleware.ts');
const HELPER_ACTIVA_PATH = path.join(APP_DIR, 'src', 'lib', 'portal_cuenta_activa.ts');
const PORTAL_LAYOUT_PATH = path.join(APP_DIR, 'src', 'layouts', 'PortalLayout.astro');
const SELECCIONAR_ROUTE_PATH = path.join(APP_DIR, 'src', 'pages', 'api', 'cuenta', 'seleccionar.ts');
const CREAR_CUENTA_PATH = path.join(APP_DIR, 'src', 'pages', 'api', 'interno', 'crear-cuenta.ts');
const LIMPIAR_CUENTA_PATH = path.join(APP_DIR, 'src', 'pages', 'api', 'interno', 'limpiar-cuenta.ts');

function createFakeSupabaseNM(initial: {
  cuentas?: Array<{ auth_user_id: string; cliente: string; email: string; estado: string }>;
  authUsers?: Array<{ id: string; email: string }>;
}) {
  const cuentas = [...(initial.cuentas || [])];
  const authUsers = [...(initial.authUsers || [])];
  const deletedAuthIds: string[] = [];
  let createUserCalls = 0;

  const supabase: any = {
    from(table: string) {
      assert.equal(table, 'portal_cuenta_usuario');
      const filters: Array<{ col: string; val: any }> = [];
      let isDelete = false;
      const chain: any = {
        select() {
          return chain;
        },
        delete() {
          isDelete = true;
          return chain;
        },
        eq(col: string, val: any) {
          filters.push({ col, val });
          return chain;
        },
        order() {
          return chain;
        },
        maybeSingle: async () => {
          const matched = cuentas.filter((row) => filters.every((f) => (row as any)[f.col] === f.val));
          return { data: matched[0] ?? null, error: null };
        },
        then(resolve: any, reject: any) {
          if (isDelete) {
            const toDelete = cuentas.filter((row) => filters.every((f) => (row as any)[f.col] === f.val));
            for (const item of toDelete) {
              const idx = cuentas.indexOf(item);
              if (idx >= 0) cuentas.splice(idx, 1);
            }
            return Promise.resolve({ data: toDelete, error: null }).then(resolve, reject);
          }
          const matched = cuentas.filter((row) => filters.every((f) => (row as any)[f.col] === f.val));
          return Promise.resolve({ data: matched, error: null }).then(resolve, reject);
        },
        insert: async (payload: any) => {
          assert.equal('id' in payload, false, 'portal_cuenta_usuario NO tiene columna id');
          // PK compuesta (auth_user_id, cliente) — permite múltiples filas por cliente y por auth_user_id
          const dupPk = cuentas.find(
            (r) => r.auth_user_id === payload.auth_user_id && r.cliente === payload.cliente
          );
          if (dupPk) {
            return {
              data: null,
              error: {
                code: '23505',
                message: 'duplicate key value violates unique constraint "portal_cuenta_usuario_pkey"'
              }
            };
          }
          cuentas.push({ ...payload });
          return { data: [payload], error: null };
        }
      };
      return chain;
    },
    auth: {
      admin: {
        listUsers: async ({ page = 1, perPage = 200 }: { page?: number; perPage?: number } = {}) => {
          const start = (page - 1) * perPage;
          return { data: { users: authUsers.slice(start, start + perPage) }, error: null };
        },
        createUser: async (payload: any) => {
          createUserCalls++;
          const u = { id: `auth-${authUsers.length + 1}`, email: payload.email };
          authUsers.push(u);
          return { data: { user: u }, error: null };
        },
        deleteUser: async (id: string) => {
          deletedAuthIds.push(id);
          const idx = authUsers.findIndex((u) => u.id === id);
          if (idx >= 0) authUsers.splice(idx, 1);
          return { data: {}, error: null };
        },
        generateLink: async (args: any) => ({
          data: {
            properties: {
              action_link: `https://portal.telvy.net/restablecer?email=${encodeURIComponent(args.email)}`
            }
          },
          error: null
        })
      }
    }
  };

  return {
    supabase,
    cuentas,
    authUsers,
    deletedAuthIds,
    getCreateUserCalls: () => createUserCalls
  };
}

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}`);
    console.error(`  ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  process.env.SENTINEL_INTEGRACION_KEY = 'clave-secreta-nm-test';
  const authHeaders = {
    authorization: `Bearer ${process.env.SENTINEL_INTEGRACION_KEY}`,
    'content-type': 'application/json'
  };

  await runTest('G1. Sesión multi-cuenta: middleware no usa .single(); usuario con DOS cuentas ve la activa determinista y puede cambiar; CONTROL: con UNA cuenta sin selector', async () => {
    const mwSrc = fs.readFileSync(MIDDLEWARE_PATH, 'utf8');
    assert.equal(mwSrc.includes('.single()'), false, 'middleware.ts NO debe usar .single() sobre portal_cuenta_usuario');
    assert.ok(fs.existsSync(HELPER_ACTIVA_PATH), 'Falta app/src/lib/portal_cuenta_activa.ts');
    assert.ok(fs.existsSync(SELECCIONAR_ROUTE_PATH), 'Falta app/src/pages/api/cuenta/seleccionar.ts');

    const { resolverCuentaActivaPortal } = await import(pathToFileURL(HELPER_ACTIVA_PATH).href);

    // Usuario con DOS cuentas activas (en orden inverso al llegar de Postgres)
    const dos = resolverCuentaActivaPortal(
      [
        { cliente: '18536', email: 'cristianxrdz@gmail.com', estado: 'activa' },
        { cliente: '1001', email: 'cristianxrdz@gmail.com', estado: 'activa' }
      ],
      null
    );
    assert.equal(dos.cuentasActivas.length, 2);
    assert.equal(dos.cuentaActiva?.cliente, '1001', 'Sin cookie el default debe ser determinista (1001 antes de 18536)');

    const conCookie = resolverCuentaActivaPortal(
      [
        { cliente: '18536', email: 'cristianxrdz@gmail.com', estado: 'activa' },
        { cliente: '1001', email: 'cristianxrdz@gmail.com', estado: 'activa' }
      ],
      '18536'
    );
    assert.equal(conCookie.cuentaActiva?.cliente, '18536', 'Con cookie válida debe activar la cuenta elegida');

    // CONTROL: usuario con UNA cuenta
    const una = resolverCuentaActivaPortal(
      [{ cliente: '1001', email: 'solo@acme.mx', estado: 'activa' }],
      null
    );
    assert.equal(una.cuentasActivas.length, 1);
    assert.equal(una.cuentaActiva?.cliente, '1001');

    // UI Fase 2: PortalLayout sólo muestra selector cuando cuentas.length > 1
    const layoutSrc = fs.readFileSync(PORTAL_LAYOUT_PATH, 'utf8');
    assert.ok(layoutSrc.includes('/api/cuenta/seleccionar'), 'PortalLayout debe permitir cambiar cuenta vía /api/cuenta/seleccionar');
    assert.ok(layoutSrc.includes('cuentas.length > 1'), 'Con 1 sola cuenta no debe renderizar selector ni hueco vacío');
  });

  await runTest('G2. Dos cuentas del MISMO cliente coexisten (Aida + Cristian en 1001); CONTROL: el MISMO correo repetido en el mismo cliente SÍ falla con 409', async () => {
    const mod = await import(pathToFileURL(CREAR_CUENTA_PATH).href);
    const fake = createFakeSupabaseNM({
      cuentas: [
        { auth_user_id: 'u-cris', cliente: '1001', email: 'cristianxrdz@gmail.com', estado: 'activa' }
      ],
      authUsers: [{ id: 'u-cris', email: 'cristianxrdz@gmail.com' }]
    });

    // Alta de segundo contacto (Aida) en el MISMO cliente 1001 -> 201
    const resAida = await mod.POST({
      request: new Request('https://portal.telvy.net/api/interno/crear-cuenta', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ cliente: '1001', email: 'aida@ardo.group', nombre: 'Aida Gamez' })
      }),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    assert.equal(resAida.status, 201, `Alta de segundo contacto del mismo cliente debe responder 201 (dio ${resAida.status})`);
    assert.equal(fake.cuentas.filter((c) => c.cliente === '1001').length, 2, 'Deben coexistir 2 cuentas para el cliente 1001');

    // CONTROL POSITIVO: el MISMO correo repetido en el MISMO cliente -> 409
    const resDup = await mod.POST({
      request: new Request('https://portal.telvy.net/api/interno/crear-cuenta', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ cliente: '1001', email: 'CRISTIANXRDZ@gmail.com', nombre: 'Cristian' })
      }),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    assert.equal(resDup.status, 409, `El mismo correo repetido en el mismo cliente debe responder 409 (dio ${resDup.status})`);

    // EXTRA: el mismo contacto (cristianxrdz@gmail.com) vinculado a un SEGUNDO cliente (18536) -> 201 sin duplicar Auth
    const createBefore = fake.getCreateUserCalls();
    const resSegundoCliente = await mod.POST({
      request: new Request('https://portal.telvy.net/api/interno/crear-cuenta', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ cliente: '18536', email: 'cristianxrdz@gmail.com', nombre: 'Cristian' })
      }),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    assert.equal(resSegundoCliente.status, 201, `Vincular un contacto existente a un segundo cliente debe responder 201 (dio ${resSegundoCliente.status})`);
    assert.equal(fake.getCreateUserCalls(), createBefore, 'NO debe duplicar el usuario en Auth al vincular a un segundo cliente');
    assert.equal(fake.cuentas.filter((c) => c.auth_user_id === 'u-cris').length, 2);
  });

  await runTest('G3. La baja selectiva borra UNA cuenta y deja intactas las demás del mismo cliente (y no borra Auth si el usuario tiene otro cliente)', async () => {
    const mod = await import(pathToFileURL(LIMPIAR_CUENTA_PATH).href);
    const fake = createFakeSupabaseNM({
      cuentas: [
        { auth_user_id: 'u-cris', cliente: '1001', email: 'cristianxrdz@gmail.com', estado: 'activa' },
        { auth_user_id: 'u-aida', cliente: '1001', email: 'aida@ardo.group', estado: 'activa' },
        { auth_user_id: 'u-cris', cliente: '18536', email: 'cristianxrdz@gmail.com', estado: 'activa' }
      ],
      authUsers: [
        { id: 'u-cris', email: 'cristianxrdz@gmail.com' },
        { id: 'u-aida', email: 'aida@ardo.group' }
      ]
    });

    assert.equal(fake.cuentas.length, 3);

    // Borrar SÓLO la cuenta de Aida en 1001
    const resBajaAida = await mod.POST({
      request: new Request('https://portal.telvy.net/api/interno/limpiar-cuenta', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ cliente_username: '1001', auth_user_id: 'u-aida', email: 'aida@ardo.group' })
      }),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    assert.equal(resBajaAida.status, 200);
    const bodyAida = await resBajaAida.json();
    assert.equal(bodyAida.filas_borradas, 1, 'Debe borrar exactamente 1 fila');
    assert.equal(fake.cuentas.length, 2, 'Deben quedar intactas las otras 2 filas');
    assert.ok(fake.cuentas.some((c) => c.cliente === '1001' && c.auth_user_id === 'u-cris'), 'La cuenta de Cristian en 1001 debe seguir intacta');
    assert.deepEqual(fake.deletedAuthIds, ['u-aida'], 'Aida no tenía otros clientes, así que su Auth sí se borra');

    // Borrar SÓLO la cuenta de Cristian en 1001 (aún tiene 18536 -> su Auth NO se borra!)
    const resBajaCris1001 = await mod.POST({
      request: new Request('https://portal.telvy.net/api/interno/limpiar-cuenta', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ cliente_username: '1001', auth_user_id: 'u-cris' })
      }),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    assert.equal(resBajaCris1001.status, 200);
    assert.equal(fake.cuentas.length, 1, 'Debe quedar la fila de Cristian en 18536');
    assert.equal(fake.deletedAuthIds.includes('u-cris'), false, 'NO debe borrar el usuario de Auth si aún está vinculado a otro cliente');
  });

  await runTest('G5. Migración N:M EJECUTADA contra PostgreSQL 16 real: PK nueva, sin UNIQUE(cliente), sonda OK, 2da cuenta entra, duplicado (user,cliente) falla e idempotencia 2x', () => {
    assert.ok(fs.existsSync(BASE_MIGRATION_PATH), `Falta migración base ${BASE_MIGRATION_PATH}`);
    assert.ok(fs.existsSync(MIGRATION_PATH), `Falta migración ${MIGRATION_PATH}`);

    const linuxPgBins = fs.existsSync('/usr/lib/postgresql')
      ? fs
          .readdirSync('/usr/lib/postgresql')
          .sort((a, b) => Number(b) - Number(a))
          .map((ver) => path.join('/usr/lib/postgresql', ver, 'bin'))
      : [];

    const pgBinCandidates = [
      process.env.PG_BIN_DIR,
      '/opt/homebrew/opt/postgresql@16/bin',
      '/usr/local/opt/postgresql@16/bin',
      ...linuxPgBins,
      '/usr/bin',
    ].filter((d): d is string => Boolean(d));
    const pgBin = pgBinCandidates.find(
      (dir) => fs.existsSync(path.join(dir, 'initdb')) && fs.existsSync(path.join(dir, 'pg_ctl'))
    );
    assert.ok(pgBin, 'Se requiere PostgreSQL (initdb/pg_ctl) para ejecutar la prueba real G5');

    const initdbBin = path.join(pgBin, 'initdb');
    const pgCtlBin = path.join(pgBin, 'pg_ctl');
    const psqlBin = fs.existsSync(path.join(pgBin, 'psql'))
      ? path.join(pgBin, 'psql')
      : fs.existsSync('/usr/bin/psql')
        ? '/usr/bin/psql'
        : 'psql';

    const ephemeralPgEnv: NodeJS.ProcessEnv = { ...process.env };
    delete ephemeralPgEnv.PGHOST;
    delete ephemeralPgEnv.PGPORT;
    delete ephemeralPgEnv.PGUSER;
    delete ephemeralPgEnv.PGPASSWORD;
    delete ephemeralPgEnv.PGDATABASE;
    delete ephemeralPgEnv.DATABASE_URL;

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pg_portal_nm_'));
    const dataDir = path.join(tmpRoot, 'data');
    const sockDir = path.join(tmpRoot, 'sock');
    const logFile = path.join(tmpRoot, 'postgres.log');
    fs.mkdirSync(sockDir, { recursive: true });

    const runPsql = (args: string[]) =>
      execFileSync(psqlBin, ['-h', sockDir, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', ...args], {
        encoding: 'utf8',
        env: ephemeralPgEnv,
        stdio: ['ignore', 'pipe', 'pipe']
      });

    try {
      execFileSync(initdbBin, ['-D', dataDir, '--auth=trust', '--no-locale', '--encoding=UTF8'], {
        encoding: 'utf8',
        env: ephemeralPgEnv,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      execFileSync(
        pgCtlBin,
        ['-D', dataDir, '-l', logFile, '-o', `-k ${sockDir} -h ''`, 'start'],
        { encoding: 'utf8', env: ephemeralPgEnv, stdio: ['ignore', 'pipe', 'pipe'] }
      );

      // 1. Esquema de partida: auth.users + rol authenticated + 20261111000000_portal_cuenta_usuario.sql tal cual + 1 fila
      runPsql([
        '-c',
        `
        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
            CREATE ROLE authenticated;
          END IF;
        END $$;
        CREATE SCHEMA IF NOT EXISTS auth;
        CREATE TABLE auth.users (id UUID PRIMARY KEY);
        CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql AS 'SELECT NULL::uuid';
        `
      ]);
      runPsql(['-f', BASE_MIGRATION_PATH]);
      runPsql([
        '-c',
        `
        INSERT INTO auth.users (id) VALUES
          ('11111111-1111-1111-1111-111111111111'),
          ('22222222-2222-2222-2222-222222222222');
        INSERT INTO public.portal_cuenta_usuario (auth_user_id, cliente, email, estado)
        VALUES ('11111111-1111-1111-1111-111111111111', '1001', 'cristianxrdz@gmail.com', 'activa');
        `
      ]);

      // 2. Ejecutar la migración N:M real (incluyendo la sonda final SELECT)
      const out1 = runPsql(['-t', '-A', '-F', '|', '-f', MIGRATION_PATH]);
      const sondaLine1 = out1
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.includes('|'))
        .pop();
      assert.ok(sondaLine1, `La sonda final debe devolver una fila de verificación; salida:\n${out1}`);
      const [total1, users1, clientes1, pkCols1, uniqCli1, indices1] = sondaLine1.split('|');
      assert.equal(total1, '1', `total_filas esperado 1, recibido ${total1}`);
      assert.equal(users1, '1', `auth_user_id_distintos esperado 1, recibido ${users1}`);
      assert.equal(clientes1, '1', `clientes_distintos esperado 1, recibido ${clientes1}`);
      assert.equal(pkCols1, '{auth_user_id,cliente}', `pk_columnas esperado {auth_user_id,cliente}, recibido ${pkCols1}`);
      assert.equal(uniqCli1, 'f', `tiene_unique_solo_cliente esperado f, recibido ${uniqCli1}`);
      assert.equal(
        indices1,
        '{idx_portal_cuenta_usuario_cliente,idx_portal_cuenta_usuario_email,portal_cuenta_usuario_pkey}',
        `indices inesperados: ${indices1}`
      );

      // 3. Una segunda cuenta del MISMO cliente SÍ entra (Aida en 1001)
      runPsql([
        '-c',
        `INSERT INTO public.portal_cuenta_usuario (auth_user_id, cliente, email, estado)
         VALUES ('22222222-2222-2222-2222-222222222222', '1001', 'aida@ardo.group', 'activa');`
      ]);

      // 4. El MISMO par (auth_user_id, cliente) repetido SÍ falla
      assert.throws(
        () =>
          runPsql([
            '-c',
            `INSERT INTO public.portal_cuenta_usuario (auth_user_id, cliente, email, estado)
             VALUES ('11111111-1111-1111-1111-111111111111', '1001', 'otra@ardo.group', 'activa');`
          ]),
        /duplicate key|portal_cuenta_usuario_pkey/i,
        'Insertar el mismo par (auth_user_id, cliente) debe fallar por la PK compuesta'
      );

      // 5. Idempotencia: aplicar la migración UNA SEGUNDA VEZ no rompe nada y la sonda devuelve 2 filas
      const out2 = runPsql(['-t', '-A', '-F', '|', '-f', MIGRATION_PATH]);
      const sondaLine2 = out2
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.includes('|'))
        .pop();
      assert.ok(sondaLine2, `La segunda ejecución debe devolver la sonda; salida:\n${out2}`);
      const [total2, users2, clientes2, pkCols2, uniqCli2] = sondaLine2.split('|');
      assert.equal(total2, '2', `total_filas en segunda ejecución esperado 2, recibido ${total2}`);
      assert.equal(users2, '2');
      assert.equal(clientes2, '1');
      assert.equal(pkCols2, '{auth_user_id,cliente}');
      assert.equal(uniqCli2, 'f');
    } finally {
      try {
        execFileSync(pgCtlBin, ['-D', dataDir, '-m', 'fast', 'stop'], {
          env: ephemeralPgEnv,
          stdio: 'ignore'
        });
      } catch {
        // ignorar si no llegó a arrancar
      }
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  console.log(`\nResumen Portal Cuentas por Contacto (G1/G2/G3/G5): ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
