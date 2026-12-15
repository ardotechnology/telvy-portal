import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as nodeModule from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');

// Mock minimal de dependencias externas para importar las rutas de Astro directamente en Node
(nodeModule as any).registerHooks({
  resolve(specifier: string, context: any, nextResolve: any) {
    if (specifier.endsWith('/supabase_admin') || specifier.endsWith('/supabase_admin.ts')) {
      return { url: 'virtual:supabaseAdmin', shortCircuit: true };
    }
    if (specifier.endsWith('/session_cleanup') || specifier.endsWith('/session_cleanup.ts')) {
      return { url: 'virtual:sessionCleanup', shortCircuit: true };
    }
    if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
      const base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
      for (const c of [base, `${base}.ts`, `${base}.js`]) {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) {
          return { url: pathToFileURL(c).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url: string, context: any, nextLoad: any) {
    if (url === 'virtual:supabaseAdmin') {
      return {
        format: 'module',
        source: `
          export async function createSupabaseUserWithConfirmation() {
            return { ok: true, userId: 'supa-user-mock' };
          }
          export function getPortalConfirmRedirectUrl() {
            return 'http://localhost/confirmar';
          }
        `,
        shortCircuit: true
      };
    }
    if (url === 'virtual:sessionCleanup') {
      return {
        format: 'module',
        source: `export async function cerrarSesionPortal() { return; }`,
        shortCircuit: true
      };
    }
    return nextLoad(url, context);
  }
});

const { POST: postReactivar } = await import('../app/src/pages/api/cuenta/reactivar.ts');
const { POST: postCancelar } = await import('../app/src/pages/api/cuenta/cancelar.ts');
const { POST: postExtPassword } = await import('../app/src/pages/api/cuenta/extensiones/password.ts');
const { POST: postAvisoRecibido } = await import('../app/src/pages/api/cuenta/avisos/recibido.ts');
const { POST: postCuentaAlta } = await import('../app/src/pages/api/cuenta/alta.ts');
const { POST: postPublicoAlta } = await import('../app/src/pages/api/publico/alta.ts');
const { createSignedPublicSession } = await import('../app/src/lib/public_did_proxy.ts');

let passed = 0;
let failed = 0;

async function runCheck(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err: any) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(`  ${err?.message || err}`);
  }
}

function makeMockGateFetch(opts?: { failFirst?: boolean; publicoAlta?: boolean }) {
  const seenKeys: string[] = [];
  const executedByKey = new Map<string, any>();
  let failOnce = Boolean(opts?.failFirst);

  const mockFetch = async (url: any, init: any) => {
    const urlStr = String(url || '');
    if (urlStr.includes('vincular-auth')) {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    const rawHeaders = init?.headers || {};
    const key =
      rawHeaders instanceof Headers
        ? String(rawHeaders.get('Idempotency-Key') || rawHeaders.get('idempotency-key') || '')
        : String(rawHeaders['Idempotency-Key'] || rawHeaders['idempotency-key'] || '');
    seenKeys.push(key);

    if (failOnce) {
      failOnce = false;
      return new Response(JSON.stringify({ ok: false, error: 'fallo temporal simulado' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const already = executedByKey.has(key);
    if (!already) {
      executedByKey.set(
        key,
        opts?.publicoAlta
          ? {
              ok: true,
              idempotente: false,
              alta: { id: `alta-${executedByKey.size + 1}`, estado: 'pendiente', auth_vinculado: true }
            }
          : { ok: true, orden_id: `ord-${executedByKey.size + 1}`, key }
      );
    }
    const respPayload = opts?.publicoAlta && already
      ? {
          ok: true,
          idempotente: true,
          alta: { ...executedByKey.get(key).alta, auth_vinculado: true }
        }
      : executedByKey.get(key);

    return new Response(JSON.stringify(respPayload), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  return { mockFetch, seenKeys, executedByKey };
}

function makeLocals(userId: string, cliente: string): any {
  return {
    user: { id: userId },
    portalCuenta: { cliente }
  };
}

const origFetch = globalThis.fetch;

try {
  // 1. reactivar.ts
  await runCheck('reactivar.ts: misma clave en reintento tras fallo, prefijo reactivar:, control datos distintos', async () => {
    const { mockFetch, seenKeys, executedByKey } = makeMockGateFetch({ failFirst: true });
    (globalThis as any).fetch = mockFetch;

    const rFail = await postReactivar({
      request: new Request('http://localhost/api/cuenta/reactivar', { method: 'POST', body: JSON.stringify({}) }),
      locals: makeLocals('u-react-1', 'cli-1001')
    } as any);
    assert.equal(rFail.status, 502);

    // Segundo intento (con otro userId para no pegar rate-limit en memoria, mismo cliente)
    const rOk1 = await postReactivar({
      request: new Request('http://localhost/api/cuenta/reactivar', { method: 'POST', body: JSON.stringify({}) }),
      locals: makeLocals('u-react-2', 'cli-1001')
    } as any);
    assert.equal(rOk1.status, 200);

    const rOk2 = await postReactivar({
      request: new Request('http://localhost/api/cuenta/reactivar', { method: 'POST', body: JSON.stringify({}) }),
      locals: makeLocals('u-react-3', 'cli-1001')
    } as any);
    assert.equal(rOk2.status, 200);

    assert.equal(seenKeys[0], seenKeys[1], 'Reintento tras fallo debe enviar la MISMA Idempotency-Key');
    assert.equal(seenKeys[1], seenKeys[2], 'Mismos datos deben producir la MISMA Idempotency-Key');
    assert.ok(seenKeys[0].startsWith('reactivar:'), `Debe iniciar con reactivar:, recibido: ${seenKeys[0]}`);
    assert.equal(executedByKey.size, 1, 'El gate debe ejecutar la operación una sola vez');

    // CONTROL: cliente distinto -> clave distinta
    await postReactivar({
      request: new Request('http://localhost/api/cuenta/reactivar', { method: 'POST', body: JSON.stringify({}) }),
      locals: makeLocals('u-react-4', 'cli-2002')
    } as any);
    assert.notEqual(seenKeys[3], seenKeys[0], 'Cliente distinto debe generar clave distinta');
  });

  // 2. cancelar.ts
  await runCheck('cancelar.ts: misma clave en reintento tras fallo, prefijo cancelar:, control datos distintos', async () => {
    const { mockFetch, seenKeys, executedByKey } = makeMockGateFetch({ failFirst: true });
    (globalThis as any).fetch = mockFetch;

    const rFail = await postCancelar({
      request: new Request('http://localhost/api/cuenta/cancelar', { method: 'POST', body: JSON.stringify({}) }),
      locals: makeLocals('u-canc-1', 'cli-3001')
    } as any);
    assert.equal(rFail.status, 502);

    const rOk1 = await postCancelar({
      request: new Request('http://localhost/api/cuenta/cancelar', { method: 'POST', body: JSON.stringify({}) }),
      locals: makeLocals('u-canc-2', 'cli-3001')
    } as any);
    assert.equal(rOk1.status, 200);

    const rOk2 = await postCancelar({
      request: new Request('http://localhost/api/cuenta/cancelar', { method: 'POST', body: JSON.stringify({}) }),
      locals: makeLocals('u-canc-3', 'cli-3001')
    } as any);
    assert.equal(rOk2.status, 200);

    assert.equal(seenKeys[0], seenKeys[1], 'Reintento tras fallo debe enviar la MISMA clave');
    assert.equal(seenKeys[1], seenKeys[2], 'Mismos datos deben producir la MISMA clave');
    assert.ok(seenKeys[0].startsWith('cancelar:'), `Debe iniciar con cancelar:, recibido: ${seenKeys[0]}`);
    assert.equal(executedByKey.size, 1, 'El gate debe ejecutar la cancelación una sola vez');

    // CONTROL: cliente distinto -> clave distinta
    await postCancelar({
      request: new Request('http://localhost/api/cuenta/cancelar', { method: 'POST', body: JSON.stringify({}) }),
      locals: makeLocals('u-canc-4', 'cli-3002')
    } as any);
    assert.notEqual(seenKeys[3], seenKeys[0], 'Datos distintos deben generar clave distinta');
  });

  // 3. extensiones/password.ts (sin incluir el password en la clave!)
  await runCheck('extensiones/password.ts: misma clave sin password dentro, prefijo password:, control extensión distinta', async () => {
    const { mockFetch, seenKeys, executedByKey } = makeMockGateFetch({ failFirst: true });
    (globalThis as any).fetch = mockFetch;
    const secretPassword = 'ClavePrueba#2026!';

    const makeBody = (ext: string) => JSON.stringify({ extension: ext, password: secretPassword });

    const rFail = await postExtPassword({
      request: new Request('http://localhost/api/cuenta/extensiones/password', { method: 'POST', body: makeBody('1001') }),
      locals: makeLocals('u-pwd-1', 'cli-4001')
    } as any);
    assert.equal(rFail.status, 502);

    const rOk1 = await postExtPassword({
      request: new Request('http://localhost/api/cuenta/extensiones/password', { method: 'POST', body: makeBody('1001') }),
      locals: makeLocals('u-pwd-2', 'cli-4001')
    } as any);
    assert.equal(rOk1.status, 200);

    const rOk2 = await postExtPassword({
      request: new Request('http://localhost/api/cuenta/extensiones/password', { method: 'POST', body: makeBody('1001') }),
      locals: makeLocals('u-pwd-3', 'cli-4001')
    } as any);
    assert.equal(rOk2.status, 200);

    assert.equal(seenKeys[0], seenKeys[1], 'Reintento tras fallo debe enviar la MISMA clave');
    assert.equal(seenKeys[1], seenKeys[2], 'Mismos datos deben producir la MISMA clave');
    assert.ok(seenKeys[0].startsWith('password:'), `Debe iniciar con password:, recibido: ${seenKeys[0]}`);
    assert.ok(!seenKeys[0].includes(secretPassword), 'La clave NUNCA debe contener el valor de la contraseña');
    assert.equal(executedByKey.size, 1);

    // CONTROL: otra extensión -> clave distinta
    await postExtPassword({
      request: new Request('http://localhost/api/cuenta/extensiones/password', { method: 'POST', body: makeBody('1002') }),
      locals: makeLocals('u-pwd-4', 'cli-4001')
    } as any);
    assert.notEqual(seenKeys[3], seenKeys[0], 'Otra extensión debe generar clave distinta');
  });

  // 4. avisos/recibido.ts
  await runCheck('avisos/recibido.ts: misma clave en reintento tras fallo, prefijo aviso-recibido:, control aviso distinto', async () => {
    const { mockFetch, seenKeys, executedByKey } = makeMockGateFetch({ failFirst: true });
    (globalThis as any).fetch = mockFetch;

    const rFail = await postAvisoRecibido({
      request: new Request('http://localhost/api/cuenta/avisos/recibido', {
        method: 'POST',
        body: JSON.stringify({ aviso_id: 'av-101' })
      }),
      locals: makeLocals('u-av-1', 'cli-5001')
    } as any);
    assert.equal(rFail.status, 502);

    const rOk1 = await postAvisoRecibido({
      request: new Request('http://localhost/api/cuenta/avisos/recibido', {
        method: 'POST',
        body: JSON.stringify({ aviso_id: 'av-101' })
      }),
      locals: makeLocals('u-av-2', 'cli-5001')
    } as any);
    assert.equal(rOk1.status, 200);

    const rOk2 = await postAvisoRecibido({
      request: new Request('http://localhost/api/cuenta/avisos/recibido', {
        method: 'POST',
        body: JSON.stringify({ aviso_id: 'av-101' })
      }),
      locals: makeLocals('u-av-3', 'cli-5001')
    } as any);
    assert.equal(rOk2.status, 200);

    assert.equal(seenKeys[0], seenKeys[1], 'Reintento tras fallo debe enviar la MISMA clave');
    assert.equal(seenKeys[1], seenKeys[2], 'Mismos datos deben producir la MISMA clave');
    assert.ok(seenKeys[0].startsWith('aviso-recibido:'), `Debe iniciar con aviso-recibido:, recibido: ${seenKeys[0]}`);
    assert.equal(executedByKey.size, 1);

    // CONTROL: otro aviso -> clave distinta
    await postAvisoRecibido({
      request: new Request('http://localhost/api/cuenta/avisos/recibido', {
        method: 'POST',
        body: JSON.stringify({ aviso_id: 'av-202' })
      }),
      locals: makeLocals('u-av-4', 'cli-5001')
    } as any);
    assert.notEqual(seenKeys[3], seenKeys[0], 'Otro aviso debe generar clave distinta');
  });

  // 5. cuenta/alta.ts sin idempotency_key en el cuerpo
  await runCheck('cuenta/alta.ts: fallback determinista sin UUID aleatorio, control datos distintos', async () => {
    const { mockFetch, seenKeys, executedByKey } = makeMockGateFetch({ failFirst: true });
    (globalThis as any).fetch = mockFetch;

    const payload1 = { plan_id: 'plan-basico', did: '5512345678' };
    const rFail = await postCuentaAlta({
      request: new Request('http://localhost/api/cuenta/alta', { method: 'POST', body: JSON.stringify(payload1) }),
      locals: makeLocals('u-alta-1', 'cli-6001')
    } as any);
    assert.equal(rFail.status, 502);

    const rOk1 = await postCuentaAlta({
      request: new Request('http://localhost/api/cuenta/alta', { method: 'POST', body: JSON.stringify(payload1) }),
      locals: makeLocals('u-alta-1', 'cli-6001')
    } as any);
    assert.equal(rOk1.status, 200);

    assert.equal(seenKeys[0], seenKeys[1], 'Sin idempotency_key explícita, el fallback debe ser determinista');
    assert.ok(seenKeys[0].startsWith('alta-cuenta:'), `Debe iniciar con alta-cuenta:, recibido: ${seenKeys[0]}`);
    assert.equal(executedByKey.size, 1);

    // CONTROL: otro plan/DID -> clave distinta
    await postCuentaAlta({
      request: new Request('http://localhost/api/cuenta/alta', {
        method: 'POST',
        body: JSON.stringify({ plan_id: 'plan-pro', did: '5599998888' })
      }),
      locals: makeLocals('u-alta-1', 'cli-6001')
    } as any);
    assert.notEqual(seenKeys[2], seenKeys[0], 'Datos distintos en alta deben producir clave distinta');
  });

  // 6. publico/alta.ts sin idempotency_key en el cuerpo
  await runCheck('publico/alta.ts: fallback determinista sin UUID aleatorio ni password, control correo distinto', async () => {
    const { mockFetch, seenKeys, executedByKey } = makeMockGateFetch({ failFirst: true, publicoAlta: true });
    (globalThis as any).fetch = mockFetch;

    const { setCookieHeader } = createSignedPublicSession();
    const cookiePair = setCookieHeader.split(';')[0];
    const pw = 'SecretoAlta#2026';

    const makeReq = (correo: string) =>
      new Request('http://localhost/api/publico/alta', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: cookiePair
        },
        body: JSON.stringify({
          correo,
          password: pw,
          nombre: 'Usuario Prueba'
        })
      });

    const rFail = await postPublicoAlta({ request: makeReq('uno@ejemplo.test'), clientAddress: '10.0.0.1' } as any);
    assert.equal(rFail.status, 502);

    const rOk = await postPublicoAlta({ request: makeReq('uno@ejemplo.test'), clientAddress: '10.0.0.2' } as any);
    assert.equal(rOk.status, 202);

    assert.equal(seenKeys[0], seenKeys[1], 'Reintento en publico/alta debe usar la MISMA clave determinista');
    assert.ok(seenKeys[0].startsWith('alta-publica:'), `Debe iniciar con alta-publica:, recibido: ${seenKeys[0]}`);
    assert.ok(!seenKeys[0].includes(pw), 'La clave de publico/alta NUNCA debe contener la contraseña');
    assert.equal(executedByKey.size, 1);

    // CONTROL: correo distinto -> clave distinta
    await postPublicoAlta({ request: makeReq('dos@ejemplo.test'), clientAddress: '10.0.0.3' } as any);
    assert.notEqual(seenKeys[2], seenKeys[0], 'Otro correo debe generar clave distinta');
  });

  // 7. Guardia de texto + CONTROL NEGATIVO del barrido en todo app/src/
  await runCheck('Guardia de texto: crypto.randomUUID eliminado de las 6 rutas y presente SÓLO en public_did_proxy.ts', () => {
    const rutasSinRandomUuid = [
      'app/src/pages/api/cuenta/reactivar.ts',
      'app/src/pages/api/cuenta/cancelar.ts',
      'app/src/pages/api/cuenta/extensiones/password.ts',
      'app/src/pages/api/cuenta/avisos/recibido.ts',
      'app/src/pages/api/cuenta/alta.ts',
      'app/src/pages/api/publico/alta.ts'
    ];
    for (const rel of rutasSinRandomUuid) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.ok(!src.includes('crypto.randomUUID'), `${rel} todavía contiene crypto.randomUUID`);
    }

    // Barrido completo de app/src/
    const hits: string[] = [];
    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile() && /\.(ts|tsx|js|mjs|astro)$/.test(entry.name)) {
          const content = fs.readFileSync(full, 'utf8');
          if (content.includes('crypto.randomUUID')) {
            hits.push(path.relative(ROOT, full));
          }
        }
      }
    }
    walk(path.join(ROOT, 'app/src'));
    assert.deepEqual(
      hits,
      ['app/src/lib/public_did_proxy.ts'],
      `crypto.randomUUID debe aparecer ÚNICAMENTE en app/src/lib/public_did_proxy.ts, encontrado en: ${JSON.stringify(hits)}`
    );
  });
} finally {
  globalThis.fetch = origFetch;
}

console.log(`\nResumen: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
