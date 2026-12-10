import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatearLineaAltaLog,
  setAltaLogWriter
} from '../app/src/lib/alta_log.ts';
import { POST as confirmarPost } from '../app/src/pages/api/publico/alta/confirmar.ts';
import { POST as reenviarPost } from '../app/src/pages/api/publico/alta/reenviar.ts';
import { GET as fichaPagoGet } from '../app/src/pages/api/publico/alta/ficha-pago.ts';
import { POST as pagarPost } from '../app/src/pages/api/publico/alta/pagar.ts';
import { firmarTokenFichaAlta } from '../app/src/lib/sentinel_fiscales.ts';

process.env.SUPABASE_URL = 'https://mock-supabase.local';
process.env.SUPABASE_ANON_KEY = 'anon-key-secreta-no-loguear';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-secreta-no-loguear';
process.env.SENTINEL_URL = 'https://mock-sentinel.local';
process.env.SENTINEL_INTEGRACION_KEY = 'sentinel-key-secreta-no-loguear';
process.env.TELVY_GATE_URL = 'http://mock-motor.local';
process.env.VOIP_GATE_URL = 'http://mock-motor.local';

function crearContexto(urlStr: string, init: RequestInit = {}, extras: Record<string, any> = {}): any {
  const url = new URL(urlStr);
  const request = new Request(urlStr, init);
  return {
    request,
    url,
    clientAddress: '198.51.100.10',
    cookies: {
      delete: () => {}
    },
    locals: {},
    ...extras
  };
}

function withMockFetch(handler: (url: string, init?: RequestInit) => Promise<Response> | Response) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : String(input?.url || '');
    return handler(urlStr, init);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

test('a) Alta confirmada con éxito -> una línea plana con ruta, resultado=ok, correo y motor_status=200', async () => {
  const lineas: string[] = [];
  setAltaLogWriter((l) => lineas.push(l));

  const tokenAccesoSecreto = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c3ItMSJ9.firmaSecreta123456';
  const restoreFetch = withMockFetch(async (url) => {
    if (url.includes('/auth/v1/user')) {
      return new Response(
        JSON.stringify({
          id: 'usr-ok-1',
          email: 'Ana@Ejemplo.COM',
          user_metadata: { nombre: 'Ana Pérez', telefono: '5512345678' }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('/api/integracion/kyc/config')) {
      return new Response(JSON.stringify({ ok: true, habilitado: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (url.includes('/v1/publico/alta/confirmar')) {
      return new Response(
        JSON.stringify({ ok: true, cliente: '1200', servidor: 'MB-Edge-MTY', plan_slug: 'emprendedor' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ ok: false, error: `URL no esperada: ${url}` }), { status: 404 });
  });

  try {
    const ctx = crearContexto('https://portal.telvy.net/api/publico/alta/confirmar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer cabecera-secreta-no-loguear'
      },
      body: JSON.stringify({ access_token: tokenAccesoSecreto })
    });
    const res = await confirmarPost(ctx);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.cliente, '1200');

    assert.equal(lineas.length, 1);
    const linea = lineas[0];
    assert.equal(linea.includes('\n'), false);
    assert.match(linea, /^\[portal-alta\] /);
    assert.match(linea, /ruta=\/api\/publico\/alta\/confirmar/);
    assert.match(linea, /resultado=ok/);
    assert.match(linea, /status=200/);
    assert.match(linea, /correo=ana@ejemplo\.com/);
    assert.match(linea, /motor_status=200/);
    assert.equal(linea.includes(tokenAccesoSecreto), false);
    assert.equal(linea.includes('cabecera-secreta-no-loguear'), false);
  } finally {
    restoreFetch();
    setAltaLogWriter(null);
  }
});

test('b) El motor responde 4xx -> la línea incluye código y motivo exacto del motor', async () => {
  const lineas: string[] = [];
  setAltaLogWriter((l) => lineas.push(l));

  const restoreFetch = withMockFetch(async (url) => {
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'usr-409', email: 'cliente409@ejemplo.com' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (url.includes('/api/integracion/kyc/config')) {
      return new Response(JSON.stringify({ ok: true, habilitado: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    if (url.includes('/v1/publico/alta/confirmar')) {
      return new Response(
        JSON.stringify({ ok: false, error: 'El número reservado ya no está disponible' }),
        { status: 409, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  });

  try {
    const ctx = crearContexto('https://portal.telvy.net/api/publico/alta/confirmar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_token: 'tok-valido-test' })
    });
    const res = await confirmarPost(ctx);
    assert.equal(res.status, 409);

    assert.equal(lineas.length, 1);
    const linea = lineas[0];
    assert.match(linea, /ruta=\/api\/publico\/alta\/confirmar/);
    assert.match(linea, /resultado=error/);
    assert.match(linea, /motor_status=409/);
    assert.match(linea, /motivo=El número reservado ya no está disponible/);
    assert.match(linea, /correo=cliente409@ejemplo\.com/);
  } finally {
    restoreFetch();
    setAltaLogWriter(null);
  }
});

test('c) Cuerpo ilegible -> deja registro cuerpo_ilegible y las rutas responden exactamente lo mismo que antes', async () => {
  const lineas: string[] = [];
  setAltaLogWriter((l) => lineas.push(l));

  try {
    // 1) confirmar: cuerpo JSON roto -> registra cuerpo_ilegible y luego devuelve 400 (token ausente)
    const resConf = await confirmarPost(
      crearContexto('https://portal.telvy.net/api/publico/alta/confirmar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{json-roto'
      })
    );
    assert.equal(resConf.status, 400);
    const bodyConf = await resConf.json();
    assert.equal(bodyConf.ok, false);

    // 2) pagar: cuerpo JSON roto sin sesión -> registra cuerpo_ilegible y devuelve 401 igual que antes
    const resPag = await pagarPost(
      crearContexto('https://portal.telvy.net/api/publico/alta/pagar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{json-roto'
      })
    );
    assert.equal(resPag.status, 401);
    const bodyPag = await resPag.json();
    assert.equal(bodyPag.ok, false);

    // 3) reenviar: cuerpo JSON roto -> registra cuerpo_ilegible y devuelve 400 JSON inválido
    const resReenv = await reenviarPost(
      crearContexto('https://portal.telvy.net/api/publico/alta/reenviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{json-roto'
      })
    );
    assert.equal(resReenv.status, 400);
    const bodyReenv = await resReenv.json();
    assert.equal(bodyReenv.error, 'JSON inválido');

    const ilegibles = lineas.filter((l) => l.includes('resultado=cuerpo_ilegible'));
    assert.equal(ilegibles.length, 3);
    assert.ok(ilegibles.some((l) => l.includes('ruta=/api/publico/alta/confirmar')));
    assert.ok(ilegibles.some((l) => l.includes('ruta=/api/publico/alta/pagar')));
    assert.ok(ilegibles.some((l) => l.includes('ruta=/api/publico/alta/reenviar')));
  } finally {
    setAltaLogWriter(null);
  }
});

test('d) CONTROL: jamás aparece un token ni una cabecera de autorización en ninguna línea', async () => {
  const lineas: string[] = [];
  setAltaLogWriter((l) => lineas.push(l));

  const fichaTokenReal = firmarTokenFichaAlta({
    cliente: '1205',
    servidor: 'MB-Edge-MTY',
    plan_slug: 'emprendedor'
  });
  const jwtFalso = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTYifQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

  const restoreFetch = withMockFetch(async (url) => {
    if (url.includes('/api/integracion/datos-fiscales')) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: `Fallo con Authorization: Bearer ${jwtFalso} y ficha_token=${fichaTokenReal}`
        }),
        { status: 502, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  });

  try {
    // 1) ficha-pago con token inválido
    await fichaPagoGet(
      crearContexto(`https://portal.telvy.net/api/publico/alta/ficha-pago?token=token_invalido_secreto_999`)
    );
    // 2) ficha-pago con token válido cuyo upstream devuelve mensaje contaminado con Bearer + ficha_token
    await fichaPagoGet(
      crearContexto(`https://portal.telvy.net/api/publico/alta/ficha-pago?token=${encodeURIComponent(fichaTokenReal)}`)
    );
    // 3) formatearLineaAltaLog con saltos de línea y secretos
    const directa = formatearLineaAltaLog({
      ruta: '/api/publico/alta/pagar',
      resultado: 'error',
      status: 502,
      motivo: `Error\nBearer secreto_xyz\nref=tok_kyc_12345`
    });
    lineas.push(directa);

    assert.ok(lineas.length >= 3);
    for (const l of lineas) {
      assert.equal(l.includes('\n'), false);
      assert.equal(l.includes('\r'), false);
      assert.equal(l.includes(fichaTokenReal), false);
      assert.equal(l.includes(jwtFalso), false);
      assert.equal(l.includes('token_invalido_secreto_999'), false);
      assert.equal(l.includes('secreto_xyz'), false);
      assert.equal(l.includes('tok_kyc_12345'), false);
    }
  } finally {
    restoreFetch();
    setAltaLogWriter(null);
  }
});

test('e) Un fallo del propio registro NUNCA altera ni tumba la respuesta de las rutas', async () => {
  setAltaLogWriter(() => {
    throw new Error('EPIPE: stdout cerrado');
  });

  const restoreFetch = withMockFetch(async (url) => {
    if (url.includes('/api/integracion/proforma-alta')) {
      return new Response(
        JSON.stringify({
          ok: true,
          existente: false,
          factura_id: 'fac-99',
          folio: 'TEL-9999',
          total: 499,
          moneda: 'MXN',
          ficha_pago_url: 'https://sentinel.ardo.group/factura/fac-99'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  });

  try {
    const tokenValido = firmarTokenFichaAlta({
      cliente: '1210',
      servidor: 'MB-Edge-MTY',
      plan_slug: 'emprendedor'
    });
    const res = await pagarPost(
      crearContexto('https://portal.telvy.net/api/publico/alta/pagar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tokenValido })
      })
    );
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.folio, 'TEL-9999');
  } finally {
    restoreFetch();
    setAltaLogWriter(null);
  }
});

test('f) Las 4 rutas mantienen su comportamiento normal y dejan rastro en reenviar, ficha-pago y pagar', async () => {
  const lineas: string[] = [];
  setAltaLogWriter((l) => lineas.push(l));

  const tokenValido = firmarTokenFichaAlta({
    cliente: '1220',
    servidor: 'MB-Edge-MTY',
    plan_slug: 'emprendedor'
  });

  const restoreFetch = withMockFetch(async (url) => {
    if (url.includes('/auth/v1/resend')) {
      return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.includes('/api/integracion/datos-fiscales')) {
      return new Response(
        JSON.stringify({
          ok: true,
          cliente: { id: 'cli-1220', razon_social: 'Cliente Prueba' },
          registro_alta: { estado_pago_alta: 'pendiente', paquete_precio: 499, paquete_moneda: 'MXN', plan_slug: 'emprendedor' },
          factura_pendiente: {
            id: 'fac-1',
            folio: 'TEL-1001',
            total: 499,
            moneda: 'MXN',
            estado_pago: 'pendiente',
            ficha_pago_url: 'https://sentinel.ardo.group/factura/fac-1'
          }
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('/api/integracion/proforma-alta')) {
      return new Response(
        JSON.stringify({
          ok: true,
          existente: true,
          factura_id: 'fac-1',
          folio: 'TEL-1001',
          total: 499,
          moneda: 'MXN',
          ficha_pago_url: 'https://sentinel.ardo.group/factura/fac-1'
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  });

  try {
    // reenviar ok
    const r1 = await reenviarPost(
      crearContexto('https://portal.telvy.net/api/publico/alta/reenviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo: 'reenvio@ejemplo.com' })
      })
    );
    assert.equal(r1.status, 200);
    assert.equal((await r1.json()).ok, true);

    // ficha-pago ok
    const r2 = await fichaPagoGet(
      crearContexto(`https://portal.telvy.net/api/publico/alta/ficha-pago?token=${encodeURIComponent(tokenValido)}`)
    );
    assert.equal(r2.status, 200);
    assert.equal((await r2.json()).lista, true);

    // pagar ok
    const r3 = await pagarPost(
      crearContexto('https://portal.telvy.net/api/publico/alta/pagar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tokenValido })
      })
    );
    assert.equal(r3.status, 200);
    assert.equal((await r3.json()).ok, true);

    assert.equal(lineas.length, 3);
    assert.match(lineas[0], /ruta=\/api\/publico\/alta\/reenviar resultado=ok status=200 correo=reenvio@ejemplo\.com/);
    assert.match(lineas[1], /ruta=\/api\/publico\/alta\/ficha-pago resultado=ok status=200/);
    assert.match(lineas[2], /ruta=\/api\/publico\/alta\/pagar resultado=ok status=200/);
  } finally {
    restoreFetch();
    setAltaLogWriter(null);
  }
});
