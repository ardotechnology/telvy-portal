import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('PORTAL · enganche KYC en alta pública: prendido redirige a KYC sin aprovisionar servicio; apagado sigue el camino actual intacto', async () => {
  const libPath = path.join(process.cwd(), 'app/src/lib/sentinel_kyc.ts');
  assert.equal(
    fs.existsSync(libPath),
    true,
    'Debe existir app/src/lib/sentinel_kyc.ts'
  );

  const mod = await import(libPath);

  // 1) Con el interruptor APAGADO -> modo 'alta_directa', 0 llamadas a crear sesión KYC
  let sesionCallsOff = 0;
  const resOff = await mod.resolverPasoPostConfirmacionCorreo(
    {
      authUserId: 'aaaaaaaa-1111-2222-3333-444444444444',
      correo: 'apagado@empresa.mx',
      portalOrigin: 'https://portal.telvy.net'
    },
    {
      sentinelUrl: 'https://sentinel.test',
      integracionKey: 'secret_test',
      fetcher: (async (url: string) => {
        if (url.includes('/api/integracion/kyc/config')) {
          return new Response(JSON.stringify({ ok: true, habilitado: false }), { status: 200 });
        }
        sesionCallsOff++;
        return new Response(JSON.stringify({ ok: false }), { status: 500 });
      }) as any
    }
  );
  assert.equal(resOff.ok, true);
  assert.equal(resOff.modo, 'alta_directa', 'Con KYC apagado el alta debe seguir el camino de hoy sin paso de KYC');
  assert.equal(sesionCallsOff, 0);

  // 2) Con el interruptor PRENDIDO -> crea sesión KYC en Sentinel y devuelve modo 'kyc_requerido' + URL Didit (NO aprovisiona)
  let bodyEnviado: any = null;
  const resOn = await mod.resolverPasoPostConfirmacionCorreo(
    {
      authUserId: 'bbbbbbbb-1111-2222-3333-444444444444',
      correo: 'prendido@empresa.mx',
      nombre: 'Carlos Prueba',
      telefono: '+528110001111',
      portalOrigin: 'https://portal.telvy.net'
    },
    {
      sentinelUrl: 'https://sentinel.test',
      integracionKey: 'secret_test',
      fetcher: (async (url: string, init?: RequestInit) => {
        if (url.includes('/api/integracion/kyc/config')) {
          return new Response(JSON.stringify({ ok: true, habilitado: true }), { status: 200 });
        }
        if (url.includes('/api/integracion/kyc/sesion')) {
          bodyEnviado = JSON.parse(String(init?.body || '{}'));
          return new Response(
            JSON.stringify({
              ok: true,
              session_id: 'didit-portal-1',
              url: 'https://verify.didit.me/session/didit-portal-1',
              estado: 'pendiente',
              correlacion: 'bbbbbbbb-1111-2222-3333-444444444444'
            }),
            { status: 201 }
          );
        }
        return new Response(JSON.stringify({ ok: false }), { status: 404 });
      }) as any
    }
  );
  assert.equal(resOn.ok, true);
  assert.equal(resOn.modo, 'kyc_requerido');
  assert.equal(resOn.kycUrl, 'https://verify.didit.me/session/didit-portal-1');
  assert.equal(bodyEnviado.auth_user_id, 'bbbbbbbb-1111-2222-3333-444444444444');
  assert.equal(bodyEnviado.correo, 'prendido@empresa.mx');
  assert.ok(
    String(bodyEnviado.callback || '').startsWith('https://portal.telvy.net/verificacion-identidad?ref='),
    'El callback debe apuntar a /verificacion-identidad con token firmado'
  );

  // 3) Contrato de archivos del portal: confirmar.ts, verificacion-identidad.astro y middleware.ts
  const confirmarSrc = fs.readFileSync(
    path.join(process.cwd(), 'app/src/pages/api/publico/alta/confirmar.ts'),
    'utf8'
  );
  assert.ok(
    confirmarSrc.includes('resolverPasoPostConfirmacionCorreo'),
    'confirmar.ts debe consultar resolverPasoPostConfirmacionCorreo antes de llamar al motor'
  );
  assert.equal(
    fs.existsSync(path.join(process.cwd(), 'app/src/pages/verificacion-identidad.astro')),
    true,
    'Debe existir la página pública app/src/pages/verificacion-identidad.astro'
  );
  const mwSrc = fs.readFileSync(
    path.join(process.cwd(), 'app/src/middleware.ts'),
    'utf8'
  );
  assert.ok(
    mwSrc.includes("'/verificacion-identidad'"),
    'middleware.ts debe permitir /verificacion-identidad como ruta pública'
  );
});
