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

async function withEnvCleared(keys: string[], fn: () => Promise<void> | void) {
  const prev = new Map<string, string | undefined>();
  for (const k of keys) {
    prev.set(k, process.env[k]);
    delete process.env[k];
  }
  try {
    await fn();
  } finally {
    for (const [k, v] of prev.entries()) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test('PORTAL · KYC fail-closed: sin secreto firmarTokenKycRef devuelve null', async () => {
  const libPath = path.join(process.cwd(), 'app/src/lib/sentinel_kyc.ts');
  const mod = await import(libPath);

  await withEnvCleared(['SENTINEL_INTEGRACION_KEY', 'CLIENT_API_INTERNAL_KEY'], () => {
    const token = mod.firmarTokenKycRef({
      correlacion: 'cccccccc-1111-2222-3333-444444444444',
      correo: 'sinsecreto@empresa.mx'
    });
    assert.equal(token, null, 'Sin secreto configurado, firmarTokenKycRef debe devolver null');
  });
});

test('PORTAL · KYC fail-closed: sin secreto verificarTokenKycRef rechaza token sin firma y con firma inventada', async () => {
  const libPath = path.join(process.cwd(), 'app/src/lib/sentinel_kyc.ts');
  const mod = await import(libPath);

  await withEnvCleared(['SENTINEL_INTEGRACION_KEY', 'CLIENT_API_INTERNAL_KEY'], () => {
    const payload = Buffer.from(
      JSON.stringify({
        correlacion: 'dddddddd-1111-2222-3333-444444444444',
        correo: 'ajeno@empresa.mx',
        exp: Date.now() + 60_000
      }),
      'utf8'
    ).toString('base64url');

    assert.equal(
      mod.verificarTokenKycRef(payload),
      null,
      'Sin secreto, verificarTokenKycRef debe rechazar un token sin firma'
    );
    assert.equal(
      mod.verificarTokenKycRef(`${payload}.firma_inventada_123`),
      null,
      'Sin secreto, verificarTokenKycRef debe rechazar un token con firma inventada'
    );
  });
});

test('PORTAL · KYC fail-closed: sin llave consultarKycHabilitadoSentinel devuelve ok:false con 503', async () => {
  const libPath = path.join(process.cwd(), 'app/src/lib/sentinel_kyc.ts');
  const mod = await import(libPath);

  await withEnvCleared(['SENTINEL_INTEGRACION_KEY'], async () => {
    let fetchCalled = false;
    const res = await mod.consultarKycHabilitadoSentinel({
      sentinelUrl: 'https://sentinel.test',
      integracionKey: '',
      fetcher: (async () => {
        fetchCalled = true;
        return new Response(JSON.stringify({ ok: true, habilitado: false }), { status: 200 });
      }) as any
    });
    assert.equal(fetchCalled, false, 'Sin llave no debe hacer petición a Sentinel');
    assert.equal(res.ok, false, 'Sin llave debe devolver ok:false y no habilitado:false');
    assert.equal(res.status, 503, 'Sin llave debe devolver status 503');
  });
});

test('PORTAL · alta escribe user_metadata.full_name y phone en Supabase y llegan a la sesión KYC', async () => {
  const supaMod = await import(path.join(process.cwd(), 'app/src/lib/supabase_admin.ts'));
  const kycMod = await import(path.join(process.cwd(), 'app/src/lib/sentinel_kyc.ts'));

  let createdUser: any = null;
  const fakeSupabase: any = {
    auth: {
      admin: {
        async createUser(payload: any) {
          createdUser = {
            id: 'eeeeeeee-1111-2222-3333-444444444444',
            email: payload.email,
            user_metadata: payload.user_metadata
          };
          return { data: { user: createdUser }, error: null };
        },
        async deleteUser() {
          return { data: null, error: null };
        }
      },
      async resend() {
        return { data: {}, error: null };
      },
      async verifyOtp() {
        return { data: { user: createdUser }, error: null };
      }
    }
  };

  const signupRes = await supaMod.createSupabaseUserWithConfirmation({
    email: 'cliente.meta@empresa.mx',
    password: 'PasswordSegura123!',
    nombre: 'Laura Méndez',
    telefono: '+524421112233',
    supabaseClient: fakeSupabase
  });
  assert.equal(signupRes.ok, true);
  assert.equal(createdUser.user_metadata.full_name, 'Laura Méndez');
  assert.equal(createdUser.user_metadata.phone, '+524421112233');

  const verified = await supaMod.verifySupabaseEmailToken({
    token_hash: 'tok_meta_1',
    type: 'signup',
    supabaseClient: fakeSupabase
  });
  assert.equal(verified.ok, true);
  assert.equal(verified.nombre, 'Laura Méndez');
  assert.equal(verified.telefono, '+524421112233');

  let bodyKyc: any = null;
  const pasoKyc = await kycMod.resolverPasoPostConfirmacionCorreo(
    {
      authUserId: verified.userId!,
      correo: verified.email,
      nombre: verified.nombre,
      telefono: verified.telefono,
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
          bodyKyc = JSON.parse(String(init?.body || '{}'));
          return new Response(
            JSON.stringify({
              ok: true,
              session_id: 'didit-meta-1',
              url: 'https://verify.didit.me/session/didit-meta-1'
            }),
            { status: 201 }
          );
        }
        return new Response(JSON.stringify({ ok: false }), { status: 404 });
      }) as any
    }
  );
  assert.equal(pasoKyc.ok, true);
  assert.equal(pasoKyc.modo, 'kyc_requerido');
  assert.equal(bodyKyc.nombre, 'Laura Méndez');
  assert.equal(bodyKyc.telefono, '+524421112233');
});
