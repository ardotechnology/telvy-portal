import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const API_DIR = path.join(ROOT, 'app/src/pages/api');

function read(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

// 1. Contrato Sentinel -> /api/interno/*
for (const file of [
  'app/src/pages/api/interno/crear-cuenta.ts',
  'app/src/pages/api/interno/cuentas.ts',
  'app/src/pages/api/interno/limpiar-cuenta.ts',
]) {
  const src = read(file);
  assert.match(src, /request\.headers\.get\(['"]authorization['"]\)/i, `${file} debe leer Authorization`);
  assert.match(src, /Bearer/, `${file} debe exigir token Bearer`);
  assert.match(src, /status:\s*401/, `${file} debe responder 401 sin autorización`);
}
console.log('✔ Contrato 1: /api/interno/* exige Authorization Bearer y responde 401');

// 2. Aislamiento multitenant en /api/cuenta/*
for (const file of [
  'app/src/pages/api/cuenta/cancelar.ts',
  'app/src/pages/api/cuenta/reactivar.ts',
  'app/src/pages/api/cuenta/extensiones/password.ts',
  'app/src/pages/api/cuenta/voucher/canjear.ts',
  'app/src/pages/api/cuenta/dids/confirmar.ts',
]) {
  const src = read(file);
  assert.match(
    src,
    /locals\.portalCuenta\?\.cliente/,
    `${file} debe derivar cliente desde locals.portalCuenta?.cliente`
  );
  assert.match(src, /status:\s*401/, `${file} debe responder 401 sin sesión vinculada`);
  assert.match(src, /X-Authenticated-Client/i, `${file} debe propagar X-Authenticated-Client desde servidor`);
}
console.log('✔ Contrato 2: /api/cuenta/* deriva cliente desde sesión servidor y responde 401 sin vínculo');

// 3. Contrato telvy-portal -> client_gate (/v1/publico/* y /v1/cliente/saldo)
const indexSrc = read('app/src/pages/index.astro');
assert.ok(indexSrc.includes('/v1/cliente/saldo'), 'index.astro debe consultar /v1/cliente/saldo');
assert.ok(indexSrc.includes('X-Internal-Key'), 'index.astro debe enviar X-Internal-Key');
assert.ok(indexSrc.includes('X-Authenticated-Client'), 'index.astro debe enviar X-Authenticated-Client');

const publicoChecks: Array<[string, string]> = [
  ['app/src/pages/api/publico/paquetes.ts', '/v1/publico/paquetes'],
  ['app/src/pages/api/publico/dids/index.ts', '/v1/publico/dids'],
  ['app/src/pages/api/publico/dids/reservar.ts', '/v1/publico/dids/reservar'],
  ['app/src/pages/api/publico/alta.ts', '/v1/publico/alta'],
  ['app/src/pages/api/publico/alta/confirmar.ts', '/v1/publico/alta/confirmar'],
];

for (const [file, route] of publicoChecks) {
  assert.ok(fs.existsSync(path.join(API_DIR, '..', 'api', file.replace('app/src/pages/api/', ''))));
  const src = read(file);
  assert.ok(
    src.includes('TELVY_GATE_URL') || src.includes('forwardToMotor'),
    `${file} debe usar TELVY_GATE_URL o forwardToMotor`
  );
  assert.ok(src.includes(route), `${file} debe consumir ${route}`);
}
console.log('✔ Contrato 3: /api/publico/* e index.astro consumen client_gate con headers internos');

// 4. Endpoint de salud /api/health accesible sin sesión Supabase
const healthSrc = read('app/src/pages/api/health.ts');
assert.match(healthSrc, /export const prerender\s*=\s*false/, '/api/health debe ser dinámico (prerender = false)');
assert.match(healthSrc, /Cache-Control['"]?\s*:\s*['"]no-store['"]/i, '/api/health debe usar Cache-Control: no-store');
const middlewareSrc = read('app/src/middleware.ts');
assert.ok(
  middlewareSrc.includes("pathname === '/api/health'"),
  'middleware.ts debe exentar /api/health antes de instanciar Supabase'
);
console.log('✔ Contrato 4: /api/health expuesto sin sesión y con Cache-Control: no-store');
