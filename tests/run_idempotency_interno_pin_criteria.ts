import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as nodeModule from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');

// Mock astro:middleware para poder importar app/src/middleware.ts directamente en Node
(nodeModule as any).registerHooks({
  resolve(specifier: string, context: any, nextResolve: any) {
    if (specifier === 'astro:middleware') {
      return { url: 'virtual:astroMiddleware', shortCircuit: true };
    }
    if (specifier === '@supabase/ssr') {
      return { url: 'virtual:supabaseSsr', shortCircuit: true };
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
    if (url === 'virtual:astroMiddleware') {
      return { format: 'module', source: 'export function defineMiddleware(fn) { return fn; }', shortCircuit: true };
    }
    if (url === 'virtual:supabaseSsr') {
      return {
        format: 'module',
        source: `
          export function parseCookieHeader() { return []; }
          export function createServerClient() {
            return {
              auth: { async getUser() { return { data: { user: null } }; } },
              from() { return { select() { return this; }, eq() { return this; }, async single() { return { data: null }; } }; }
            };
          }
        `,
        shortCircuit: true
      };
    }
    return nextLoad(url, context);
  }
});

const { POST: postConfirmarDid } = await import('../app/src/pages/api/cuenta/dids/confirmar.ts');
const recargasLib = await import('../app/src/lib/sentinel_recargas.ts');
const { onRequest: middlewareOnRequest } = await import('../app/src/middleware.ts');

test('#22 confirmar DID genera Idempotency-Key determinista; CONTROL: datos distintos -> clave distinta; CONTROL: reintento tras fallo no duplica', async () => {
  const origFetch = globalThis.fetch;
  const seenKeys: string[] = [];
  const executedOrders = new Map<string, any>();
  let failOnce = true;

  (globalThis as any).fetch = async (_url: any, init: any) => {
    const key = String(init?.headers?.['Idempotency-Key'] || init?.headers?.['idempotency-key'] || '');
    seenKeys.push(key);
    if (failOnce) {
      failOnce = false;
      return new Response(JSON.stringify({ ok: false, error: 'timeout temporal' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (!executedOrders.has(key)) {
      executedOrders.set(key, { ok: true, order_id: `ord-${executedOrders.size + 1}`, key });
    }
    return new Response(JSON.stringify(executedOrders.get(key)), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  try {
    const makeCtx = (userId: string, bodyObj: Record<string, any>) =>
      ({
        request: new Request('http://localhost/api/cuenta/dids/confirmar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyObj)
        }),
        locals: {
          user: { id: userId },
          portalCuenta: { cliente: 'cli_1001' }
        }
      }) as any;

    const payloadA = {
      did: '528111111111',
      destino_tipo: 'extension',
      destino: '101',
      confirmacion: 'CONFIRMAR COMPRA'
    };

    // 1) Primer intento falla con 502
    const rFail = await postConfirmarDid(makeCtx('u-did-1', payloadA));
    assert.equal(rFail.status, 502);

    // 2) Reintento con los MISMOS datos -> misma Idempotency-Key
    const rRetry = await postConfirmarDid(makeCtx('u-did-2', payloadA));
    assert.equal(rRetry.status, 200);

    // 3) Tercer envío duplicado con los MISMOS datos -> misma clave, el motor no duplica
    const rDup = await postConfirmarDid(makeCtx('u-did-3', payloadA));
    assert.equal(rDup.status, 200);

    assert.equal(
      seenKeys[0],
      seenKeys[1],
      `Reintento tras fallo debe llevar la MISMA Idempotency-Key (${seenKeys[0]} vs ${seenKeys[1]})`
    );
    assert.equal(
      seenKeys[1],
      seenKeys[2],
      `Dos llamadas con los mismos datos deben llevar la MISMA Idempotency-Key (${seenKeys[1]} vs ${seenKeys[2]})`
    );
    assert.equal(executedOrders.size, 1, 'La operación NO debe duplicarse en reintentos');

    // CONTROL: datos distintos (otro DID) -> clave distinta
    const payloadB = {
      did: '528122222222',
      destino_tipo: 'extension',
      destino: '101',
      confirmacion: 'CONFIRMAR COMPRA'
    };
    const rOther = await postConfirmarDid(makeCtx('u-did-4', payloadB));
    assert.equal(rOther.status, 200);
    assert.notEqual(seenKeys[1], seenKeys[3], 'CONTROL: dos DIDs distintos deben generar Idempotency-Key distintas');
    assert.equal(executedOrders.size, 2);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('#43 venta de recarga envía Idempotency-Key determinista; CONTROL: datos/intento distintos -> clave distinta; reintento tras fallo no duplica', async () => {
  const construirKey = (recargasLib as any).construirIdempotencyKeyRecarga;
  assert.equal(
    typeof construirKey,
    'function',
    'sentinel_recargas.ts debe exportar construirIdempotencyKeyRecarga'
  );

  const k1 = construirKey({ clienteId: 'cli-1', denominacionId: 'den-200', intentoId: 'int-abc' });
  const k2 = construirKey({ clienteId: 'cli-1', denominacionId: 'den-200', intentoId: 'int-abc' });
  const kDiffDen = construirKey({ clienteId: 'cli-1', denominacionId: 'den-500', intentoId: 'int-abc' });
  const kDiffIntento = construirKey({ clienteId: 'cli-1', denominacionId: 'den-200', intentoId: 'int-xyz' });

  assert.equal(k1, k2, 'Mismos datos -> misma Idempotency-Key');
  assert.notEqual(k1, kDiffDen, 'CONTROL: distinta denominación -> clave distinta');
  assert.notEqual(k1, kDiffIntento, 'CONTROL: distinto intento_id -> clave distinta');

  // Probar reintento real en venderRecargaSentinel con doble deduplicando por Idempotency-Key
  const sentHeaders: string[] = [];
  const ventasPorClave = new Map<string, any>();
  let failOnce = true;

  const fakeFetch: any = async (_url: string, init: any) => {
    const key = String(init?.headers?.['Idempotency-Key'] || '');
    sentHeaders.push(key);
    if (failOnce) {
      failOnce = false;
      return new Response(JSON.stringify({ ok: false, error: '503 temporal' }), { status: 503 });
    }
    if (!ventasPorClave.has(key)) {
      ventasPorClave.set(key, { ok: true, factura_id: `fac-${ventasPorClave.size + 1}`, folio: 'F-1', total: 200 });
    }
    return new Response(JSON.stringify(ventasPorClave.get(key)), { status: 200 });
  };

  const r1 = await (recargasLib.venderRecargaSentinel as any)(
    { clienteId: 'cli-1', denominacionId: 'den-200', idempotencyKey: k1 },
    { sentinelUrl: 'http://sentinel.test', integracionKey: 'k-test', fetcher: fakeFetch }
  );
  assert.equal(r1.ok, false);

  const r2 = await (recargasLib.venderRecargaSentinel as any)(
    { clienteId: 'cli-1', denominacionId: 'den-200', idempotencyKey: k1 },
    { sentinelUrl: 'http://sentinel.test', integracionKey: 'k-test', fetcher: fakeFetch }
  );
  assert.equal(r2.ok, true);

  const r3 = await (recargasLib.venderRecargaSentinel as any)(
    { clienteId: 'cli-1', denominacionId: 'den-200', idempotencyKey: k1 },
    { sentinelUrl: 'http://sentinel.test', integracionKey: 'k-test', fetcher: fakeFetch }
  );
  assert.equal(r3.ok, true);

  assert.equal(sentHeaders[0], k1, 'venderRecargaSentinel debe enviar el header Idempotency-Key');
  assert.equal(sentHeaders[0], sentHeaders[1]);
  assert.equal(sentHeaders[1], sentHeaders[2]);
  assert.equal(ventasPorClave.size, 1, 'Reintento tras fallo con misma Idempotency-Key no duplica la recarga');
});

test('#44 middleware protege /api/interno/* con 401 JSON sin llave (no es ruta pública); CONTROL: con llave correcta pasa a next()', async () => {
  const prevKey = process.env.SENTINEL_INTEGRACION_KEY;
  process.env.SENTINEL_INTEGRACION_KEY = 'FAKE_INTERNAL_KEY_TEST_123';

  try {
    const mwSrc = fs.readFileSync(path.join(ROOT, 'app/src/middleware.ts'), 'utf8');
    // Verificar que /api/interno/ no está dentro de isPublicRoute
    const publicBlock = mwSrc.match(/const isPublicRoute\s*=[\s\S]*?;/)?.[0] || '';
    assert.equal(
      publicBlock.includes('/api/interno/'),
      false,
      'isPublicRoute NO debe listar /api/interno/ como ruta pública'
    );

    let nextCalled = 0;
    const makeMwCtx = (authHeader?: string) =>
      ({
        url: new URL('http://localhost/api/interno/cualquier-ruta-nueva'),
        request: new Request('http://localhost/api/interno/cualquier-ruta-nueva', {
          method: 'POST',
          headers: authHeader ? { Authorization: authHeader } : {}
        }),
        locals: {},
        cookies: { set() {} },
        redirect(to: string) {
          return new Response(null, { status: 302, headers: { Location: to } });
        }
      }) as any;

    const nextFn = async () => {
      nextCalled++;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    };

    // 1) Sin llave -> 401 JSON (NO 200, NO 302 HTML redirect)
    const rSinLlave = await (middlewareOnRequest as any)(makeMwCtx(), nextFn);
    assert.equal(rSinLlave.status, 401, 'Llamada a /api/interno/* sin llave debe responder 401');
    assert.match(rSinLlave.headers.get('content-type') || '', /application\/json/);
    assert.equal(nextCalled, 0, 'Sin llave NO debe ejecutar el handler interno');

    // 2) Llave incorrecta -> 401 JSON
    const rMala = await (middlewareOnRequest as any)(makeMwCtx('Bearer LLAVE_INCORRECTA'), nextFn);
    assert.equal(rMala.status, 401);
    assert.equal(nextCalled, 0);

    // 3) CONTROL: con llave correcta -> pasa a next() y responde 200
    const rOk = await (middlewareOnRequest as any)(makeMwCtx('Bearer FAKE_INTERNAL_KEY_TEST_123'), nextFn);
    assert.equal(rOk.status, 200, 'CONTROL: con la llave correcta debe continuar a next()');
    assert.equal(nextCalled, 1);
  } finally {
    if (prevKey === undefined) delete process.env.SENTINEL_INTEGRACION_KEY;
    else process.env.SENTINEL_INTEGRACION_KEY = prevKey;
  }
});

test('#47 app/package.json fija versiones exactas (sin ^ ni ~) en las 4 dependencias críticas', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'app/package.json'), 'utf8'));
  const deps = pkg.dependencies || {};
  assert.equal(deps.astro, '4.16.19', 'astro debe estar fijado a 4.16.19 (sin ^)');
  assert.equal(deps['@astrojs/node'], '8.3.4', '@astrojs/node debe estar fijado a 8.3.4 (sin ^)');
  assert.equal(deps['@supabase/ssr'], '0.12.7', '@supabase/ssr debe estar fijado a 0.12.7 (sin ^)');
  assert.equal(deps['@supabase/supabase-js'], '2.119.0', '@supabase/supabase-js debe estar fijado a 2.119.0 (sin ^)');
});
