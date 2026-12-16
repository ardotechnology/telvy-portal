import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(REPO_ROOT, 'app');
const DIST_SERVER_ENTRY = path.join(APP_DIR, 'dist', 'server', 'entry.mjs');
const CUENTAS_ROUTE_PATH = path.join(APP_DIR, 'src', 'pages', 'api', 'interno', 'cuentas.ts');
const CREAR_CUENTA_ROUTE_PATH = path.join(APP_DIR, 'src', 'pages', 'api', 'interno', 'crear-cuenta.ts');

async function invokeAstroHandler(
  handler: (req: any, res: any) => void,
  opts: { method?: string; url: string; host?: string; headers?: Record<string, string>; body?: string }
): Promise<{ status: number; headers: Record<string, any>; body: string }> {
  const reqStream: any = new PassThrough();
  reqStream.method = opts.method || 'GET';
  reqStream.url = opts.url;
  reqStream.headers = { host: opts.host || 'portal.telvy.net', ...(opts.headers || {}) };
  reqStream.socket = { encrypted: true, remoteAddress: '127.0.0.1' };
  if (opts.body !== undefined) {
    reqStream.end(opts.body);
  } else {
    reqStream.end();
  }

  return await new Promise((resolve, reject) => {
    const resObj: any = new PassThrough();
    const chunks: Buffer[] = [];
    const resHeaders: Record<string, any> = {};
    resObj.statusCode = 200;
    resObj.setHeader = (k: string, v: any) => {
      resHeaders[k.toLowerCase()] = v;
    };
    resObj.getHeader = (k: string) => resHeaders[k.toLowerCase()];
    resObj.getHeaders = () => resHeaders;
    resObj.hasHeader = (k: string) => k.toLowerCase() in resHeaders;
    resObj.removeHeader = (k: string) => {
      delete resHeaders[k.toLowerCase()];
    };
    resObj.writeHead = (status: number, hdrs?: Record<string, any>) => {
      resObj.statusCode = status;
      if (hdrs && typeof hdrs === 'object') {
        for (const [k, v] of Object.entries(hdrs)) {
          resHeaders[k.toLowerCase()] = v;
        }
      }
      return resObj;
    };
    resObj.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    resObj.on('finish', () => {
      resolve({
        status: resObj.statusCode,
        headers: resHeaders,
        body: Buffer.concat(chunks).toString('utf8')
      });
    });
    resObj.on('error', reject);
    try {
      handler(reqStream, resObj);
    } catch (err) {
      reject(err);
    }
  });
}

function createFakeSupabaseAdmin(initial: {
  cuentas?: Array<{ auth_user_id: string; cliente: string; email: string; estado: string; extra_privado?: string }>;
  authUsers?: Array<{ id: string; email: string }>;
}) {
  const cuentas = [...(initial.cuentas || [])];
  const authUsers = [...(initial.authUsers || [])];
  const calls = {
    createUser: 0,
    generateLink: 0,
    inserts: [] as any[],
    generateLinkArgs: [] as any[]
  };

  const supabase: any = {
    from(table: string) {
      assert.equal(table, 'portal_cuenta_usuario');
      const filters: Array<{ col: string; val: any }> = [];
      const chain: any = {
        select(_cols?: string) {
          return chain;
        },
        eq(col: string, val: any) {
          filters.push({ col, val });
          return chain;
        },
        maybeSingle: async () => {
          const matched = cuentas.filter((row) => filters.every((f) => (row as any)[f.col] === f.val));
          return { data: matched[0] ?? null, error: null };
        },
        then(resolve: any, reject: any) {
          const matched = cuentas.filter((row) => filters.every((f) => (row as any)[f.col] === f.val));
          return Promise.resolve({ data: matched, error: null }).then(resolve, reject);
        },
        insert: async (payload: any) => {
          assert.equal('id' in payload, false, 'portal_cuenta_usuario NO tiene columna id');
          const dup = cuentas.find((row) => row.cliente === payload.cliente);
          if (dup) {
            return {
              data: null,
              error: {
                code: '23505',
                message: 'duplicate key value violates unique constraint "portal_cuenta_usuario_cliente_key"'
              }
            };
          }
          calls.inserts.push(payload);
          cuentas.push({ ...payload });
          return { data: [payload], error: null };
        }
      };
      return chain;
    },
    auth: {
      admin: {
        getUserById: async (id: string) => {
          const found = authUsers.find((u) => u.id === id);
          if (!found) return { data: { user: null }, error: { message: 'User not found', status: 404 } };
          return { data: { user: found }, error: null };
        },
        listUsers: async ({ page = 1, perPage = 200 }: { page?: number; perPage?: number } = {}) => {
          const start = (page - 1) * perPage;
          return { data: { users: authUsers.slice(start, start + perPage) }, error: null };
        },
        createUser: async (payload: any) => {
          calls.createUser++;
          const newUser = { id: `auth-${authUsers.length + 1}`, email: payload.email };
          authUsers.push(newUser);
          return { data: { user: newUser }, error: null };
        },
        deleteUser: async (id: string) => {
          const idx = authUsers.findIndex((u) => u.id === id);
          if (idx >= 0) authUsers.splice(idx, 1);
          return { data: {}, error: null };
        },
        generateLink: async (args: any) => {
          calls.generateLink++;
          calls.generateLinkArgs.push(args);
          return {
            data: {
              properties: {
                action_link: `https://portal.telvy.net/restablecer?token=tok_${calls.generateLink}&email=${encodeURIComponent(args.email)}`
              }
            },
            error: null
          };
        }
      }
    }
  };

  return { supabase, cuentas, authUsers, calls };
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
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  process.env.SUPABASE_ANON_KEY ||= 'dummy-anon-key-for-local-test';
  process.env.SENTINEL_INTEGRACION_KEY = 'clave-secreta-integracion-test-123';

  await runTest('1. Archivos de ruta existen y usan timingSafeEqual con SENTINEL_INTEGRACION_KEY', () => {
    assert.ok(fs.existsSync(CUENTAS_ROUTE_PATH), 'Falta app/src/pages/api/interno/cuentas.ts');
    assert.ok(fs.existsSync(CREAR_CUENTA_ROUTE_PATH), 'Falta app/src/pages/api/interno/crear-cuenta.ts');

    const cuentasSrc = fs.readFileSync(CUENTAS_ROUTE_PATH, 'utf8');
    const crearSrc = fs.readFileSync(CREAR_CUENTA_ROUTE_PATH, 'utf8');
    for (const [label, src] of [
      ['cuentas.ts', cuentasSrc],
      ['crear-cuenta.ts', crearSrc]
    ] as const) {
      assert.ok(src.includes('SENTINEL_INTEGRACION_KEY'), `${label} debe leer SENTINEL_INTEGRACION_KEY`);
      assert.ok(src.includes('timingSafeEqual'), `${label} debe comparar la llave con timingSafeEqual`);
    }
  });

  await runTest('2. GUARDIA 401 y CERO 301 en runtime HTTP (GET /api/interno/cuentas y POST /api/interno/crear-cuenta)', async () => {
    const entryMod = await import(pathToFileURL(DIST_SERVER_ENTRY).href);
    const handler = entryMod.handler as (req: any, res: any) => void;

    for (const req of [
      { method: 'GET', url: '/api/interno/cuentas?cliente=cli_1' },
      { method: 'POST', url: '/api/interno/crear-cuenta', body: JSON.stringify({ cliente: 'cli_1', email: 'a@b.com' }) },
      { method: 'POST', url: '/api/interno/limpiar-cuenta', body: JSON.stringify({ cliente: 'cli_1' }) }
    ]) {
      const sinLlave = await invokeAstroHandler(handler, { ...req, host: 'portal.telvy.net' });
      assert.equal(sinLlave.status, 401, `${req.method} ${req.url} sin llave debe responder 401 (dio ${sinLlave.status})`);
      assert.notEqual(sinLlave.status, 301, `${req.method} ${req.url} nunca debe dar 301`);

      const llaveMala = await invokeAstroHandler(handler, {
        ...req,
        host: 'portal.telvy.net',
        headers: { authorization: 'Bearer llave-incorrecta' }
      });
      assert.equal(llaveMala.status, 401, `${req.method} ${req.url} con llave mala debe responder 401`);
    }
  });

  await runTest('3. GET /api/interno/cuentas devuelve auth_user_id, email, estado y auth_existe sin exponer campos extra; CONTROL: sin cliente -> 400', async () => {
    const mod = await import(pathToFileURL(CUENTAS_ROUTE_PATH).href);
    const fake = createFakeSupabaseAdmin({
      cuentas: [
        { auth_user_id: 'u-1', cliente: 'cli_100', email: 'uno@acme.mx', estado: 'activa', extra_privado: 'NO_EXPONER' },
        { auth_user_id: 'u-2', cliente: 'cli_100', email: 'dos@acme.mx', estado: 'suspendida', extra_privado: 'NO_EXPONER' }
      ],
      authUsers: [{ id: 'u-1', email: 'uno@acme.mx' }]
    });

    const authHeaders = { authorization: `Bearer ${process.env.SENTINEL_INTEGRACION_KEY}` };

    const resBad = await mod.GET({
      request: new Request('https://portal.telvy.net/api/interno/cuentas', { headers: authHeaders }),
      url: new URL('https://portal.telvy.net/api/interno/cuentas'),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    assert.equal(resBad.status, 400, 'Sin parámetro cliente debe responder 400');

    const resOk = await mod.GET({
      request: new Request('https://portal.telvy.net/api/interno/cuentas?cliente=cli_100', { headers: authHeaders }),
      url: new URL('https://portal.telvy.net/api/interno/cuentas?cliente=cli_100'),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    assert.equal(resOk.status, 200);
    const body = await resOk.json();
    assert.equal(body.ok, true);
    assert.equal(body.cliente, 'cli_100');
    assert.equal(body.cuentas.length, 2);
    assert.deepEqual(Object.keys(body.cuentas[0]).sort(), ['auth_existe', 'auth_user_id', 'email', 'estado']);
    assert.equal(body.cuentas[0].auth_existe, true);
    assert.equal(body.cuentas[1].auth_existe, false);
  });

  await runTest('4. POST /api/interno/crear-cuenta crea usuario nuevo (email normalizado), vincula estado activa y devuelve action_link con generateLink', async () => {
    const mod = await import(pathToFileURL(CREAR_CUENTA_ROUTE_PATH).href);
    const fake = createFakeSupabaseAdmin({ cuentas: [], authUsers: [] });
    const authHeaders = {
      authorization: `Bearer ${process.env.SENTINEL_INTEGRACION_KEY}`,
      'content-type': 'application/json'
    };

    const res = await mod.POST({
      request: new Request('https://portal.telvy.net/api/interno/crear-cuenta', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ cliente: 'cli_200', email: '  Admin@Empresa.MX ', nombre: 'Ana López' })
      }),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.ya_existia, false);
    assert.equal(body.email, 'admin@empresa.mx');
    assert.equal(body.estado, 'activa');
    assert.ok(typeof body.action_link === 'string' && body.action_link.startsWith('https://'));
    assert.equal(fake.calls.createUser, 1);
    assert.equal(fake.calls.generateLink, 1);
    assert.equal(fake.calls.inserts.length, 1);
    assert.equal(fake.calls.inserts[0].email, 'admin@empresa.mx');
    assert.equal(fake.calls.inserts[0].estado, 'activa');
    assert.equal(fake.calls.inserts[0].cliente, 'cli_200');
  });

  await runTest('5. POST /api/interno/crear-cuenta con usuario ya existente: NO duplica y devuelve estado + enlace de recuperación; CONTROL: otro cliente -> 409', async () => {
    const mod = await import(pathToFileURL(CREAR_CUENTA_ROUTE_PATH).href);
    const fake = createFakeSupabaseAdmin({
      cuentas: [
        { auth_user_id: 'u-exist', cliente: 'cli_300', email: 'ya@empresa.mx', estado: 'activa' },
        { auth_user_id: 'u-ajeno', cliente: 'cli_999', email: 'ajeno@empresa.mx', estado: 'activa' }
      ],
      authUsers: [
        { id: 'u-exist', email: 'ya@empresa.mx' },
        { id: 'u-ajeno', email: 'ajeno@empresa.mx' }
      ]
    });
    const authHeaders = {
      authorization: `Bearer ${process.env.SENTINEL_INTEGRACION_KEY}`,
      'content-type': 'application/json'
    };

    const resSame = await mod.POST({
      request: new Request('https://portal.telvy.net/api/interno/crear-cuenta', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ cliente: 'cli_300', email: 'YA@EMPRESA.MX' })
      }),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    assert.equal(resSame.status, 200);
    const bodySame = await resSame.json();
    assert.equal(bodySame.ok, true);
    assert.equal(bodySame.ya_existia, true);
    assert.equal(bodySame.estado, 'activa');
    assert.ok(typeof bodySame.action_link === 'string' && bodySame.action_link.length > 0);
    assert.equal(fake.calls.createUser, 0, 'NO debe llamar a createUser cuando el correo ya existe');

    const resOther = await mod.POST({
      request: new Request('https://portal.telvy.net/api/interno/crear-cuenta', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ cliente: 'cli_300', email: 'ajeno@empresa.mx' })
      }),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    assert.equal(resOther.status, 409, 'Correo vinculado a otro cliente debe responder 409');
    const bodyOther = await resOther.json();
    assert.equal(bodyOther.ok, false);
    assert.equal(bodyOther.ya_existia, true);
    assert.equal(bodyOther.action_link, undefined);
    assert.equal(fake.calls.createUser, 0);
  });

  await runTest('6. GUARDIA G1: cliente que YA tiene cuenta + correo distinto -> 409 con correo existente, 0 createUser y CERO texto crudo Postgres; CONTROL: cliente sin cuenta -> 201', async () => {
    const mod = await import(pathToFileURL(CREAR_CUENTA_ROUTE_PATH).href);
    const fake = createFakeSupabaseAdmin({
      cuentas: [
        { auth_user_id: 'u-1001', cliente: '1001', email: 'cristianxrdz@gmail.com', estado: 'activa' }
      ],
      authUsers: [{ id: 'u-1001', email: 'cristianxrdz@gmail.com' }]
    });
    const authHeaders = {
      authorization: `Bearer ${process.env.SENTINEL_INTEGRACION_KEY}`,
      'content-type': 'application/json'
    };

    const resDup = await mod.POST({
      request: new Request('https://portal.telvy.net/api/interno/crear-cuenta', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ cliente: '1001', email: 'cristian@ardo.group', nombre: 'Cristian' })
      }),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    const rawBody = await resDup.text();
    assert.equal(resDup.status, 409, `Cliente con cuenta existente y otro correo debe responder 409 (dio ${resDup.status}: ${rawBody})`);
    assert.equal(fake.calls.createUser, 0, 'NO debe llamar a createUser antes de comprobar si el cliente ya tiene cuenta');
    assert.equal(/duplicate key|23505|portal_cuenta_usuario_cliente_key/i.test(rawBody), false, `No debe filtrar texto crudo de Postgres: ${rawBody}`);

    const bodyDup = JSON.parse(rawBody);
    assert.equal(bodyDup.ok, false);
    assert.equal(bodyDup.email_existente, 'cristianxrdz@gmail.com');
    assert.ok(String(bodyDup.error || '').includes('cristianxrdz@gmail.com'), 'El mensaje debe indicar el correo existente');

    // CONTROL POSITIVO: cliente sin cuenta -> 201
    const resNuevo = await mod.POST({
      request: new Request('https://portal.telvy.net/api/interno/crear-cuenta', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ cliente: '18536', email: 'nuevo@ardo.group', nombre: 'Nuevo' })
      }),
      locals: { supabaseAdminOverride: fake.supabase }
    });
    assert.equal(resNuevo.status, 201, 'CONTROL: cliente sin cuenta debe responder 201');
  });

  await runTest('7. GUARDIA G3: crear-cuenta.ts NO devuelve mensajes crudos de Postgres/Supabase en el cuerpo HTTP', () => {
    const src = fs.readFileSync(CREAR_CUENTA_ROUTE_PATH, 'utf8');
    const prohibidos = [
      /error:\s*`[^`]*\$\{[^}]*insertErr\.message/,
      /error:\s*`[^`]*\$\{[^}]*createErr\??\.message/,
      /error:\s*`[^`]*\$\{[^}]*vinculoErr\.message/,
      /error:\s*`[^`]*\$\{[^}]*linkErr\??\.message/,
      /error:\s*`[^`]*\$\{[^}]*existente\.error/,
      /error:\s*err\??\.message/
    ];
    for (const rx of prohibidos) {
      assert.equal(rx.test(src), false, `crear-cuenta.ts no debe devolver mensajes crudos de Postgres/Supabase (${rx})`);
    }
  });

  console.log(`\nResumen Interno Cuentas Portal: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
