import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const INDEX_PATH = path.join(process.cwd(), 'app/src/pages/index.astro');
const src = fs.readFileSync(INDEX_PATH, 'utf8');

const CAMPOS_ELIMINADOS = [
  'fiscal_tipo_persona',
  'fiscal_rfc',
  'fiscal_razon_social',
  'fiscal_nombres',
  'fiscal_apellidos',
  'fiscal_nombre_comercial',
  'fiscal_regimen_fiscal',
  'fiscal_codigo_postal',
  'fiscal_uso_cfdi_sat',
  'fiscal_correo_facturacion',
  'formDatosFiscales',
  'btnGuardarFiscales',
  'fiscalFeedback',
] as const;

let passed = 0;
let failed = 0;

function check(nombre: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`✔ ${nombre}`);
  } catch (err: any) {
    failed += 1;
    console.error(`✖ ${nombre}`);
    console.error(`  ${err?.message || err}`);
  }
}

check('1. FASE ROJA: ninguno de los 10 campos fiscales ni formDatosFiscales/btnGuardarFiscales/fiscalFeedback aparece en index.astro', () => {
  const encontrados: string[] = [];
  for (const id of CAMPOS_ELIMINADOS) {
    const enHtml = new RegExp(`id=["']${id}["']`).test(src);
    const enJs = new RegExp(`getElementById\\(\\s*["']${id}["']\\s*\\)`).test(src);
    const enSetVal = new RegExp(`setInputVal\\(\\s*["']${id}["']`).test(src);
    if (enHtml || enJs || enSetVal) {
      encontrados.push(id);
    }
  }
  assert.deepEqual(
    encontrados,
    [],
    `Siguen presentes en index.astro: ${encontrados.join(', ')}`
  );
  assert.doesNotMatch(src, /\/api\/cuenta\/datos-fiscales/, 'index.astro no debe conservar el fetch a /api/cuenta/datos-fiscales');
});

check('2. CONTROL POSITIVO 1: la sección #seccion-datos-fiscales sigue existiendo con su píldora de estado y su enlace a /perfil', () => {
  const match = src.match(/<section[^>]*id="seccion-datos-fiscales"[\s\S]*?<\/section>/);
  assert.ok(match, 'Debe existir <section id="seccion-datos-fiscales"> en index.astro');
  const sec = match[0];

  assert.match(sec, /Datos fiscales/, 'Debe mostrar el título "Datos fiscales"');
  assert.match(sec, /id="fiscalStatusPill"/, 'Debe conservar la píldora #fiscalStatusPill');
  assert.match(sec, /fiscalPendiente\s*\?\s*['"]pill-offline['"]\s*:\s*['"]pill-online['"]/, 'La píldora debe usar fiscalPendiente con pill-offline / pill-online');
  assert.match(sec, /<a[^>]*href="\/perfil"[^>]*>/, 'La tarjeta compacta debe incluir un enlace a /perfil');
  assert.match(sec, /fiscalPendiente/, 'Debe mostrar invitación cuando fiscalPendiente');
  assert.match(sec, /fiscalGenerico/, 'Debe mostrar aviso cuando fiscalGenerico');
  assert.match(sec, /errorFiscales\s*&&\s*!datosFiscales/, 'Debe mostrar aviso cuando errorFiscales && !datosFiscales');
  assert.doesNotMatch(sec, /<form\b/, 'La tarjeta compacta no debe contener un <form>');
});

check('3. CONTROL POSITIVO 2: la consulta obtenerDatosFiscalesSentinel y clienteNombre siguen intactos', () => {
  assert.match(src, /obtenerDatosFiscalesSentinel\(/, 'Debe conservar la consulta obtenerDatosFiscalesSentinel');
  assert.match(src, /const\s+clienteNombre\s*=/, 'Debe conservar clienteNombre');
  assert.match(src, /clienteNombre=\{clienteNombre\}/, 'Debe seguir pasando clienteNombre a PortalLayout');
});

check('4. CONTROL POSITIVO 3: el banner de factura pendiente y su JS siguen intactos', () => {
  assert.match(src, /id="bannerFacturaPendiente"/, 'Debe conservar #bannerFacturaPendiente');
  assert.match(src, /id="btnPagarFacturaInicial"/, 'Debe conservar #btnPagarFacturaInicial');
  assert.match(src, /id="btnGenerarProformaPortal"/, 'Debe conservar #btnGenerarProformaPortal');
  assert.match(src, /\/api\/publico\/alta\/pagar/, 'Debe conservar el JS de pago de factura pendiente');
});

check('5. CENSO: cada document.getElementById(...) de index.astro tiene su id="..." en el HTML', () => {
  const jsIds = [...src.matchAll(/document\.getElementById\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]);
  const unicos = [...new Set(jsIds)].sort();
  assert.ok(unicos.length > 0, 'Debe haber al menos un getElementById en index.astro (Saldo / Reactivar / Pago)');

  const huerfanos = unicos.filter((id) => !new RegExp(`id=["']${id}["']`).test(src));
  assert.deepEqual(
    huerfanos,
    [],
    `Hay getElementById sin id correspondiente en el HTML de index.astro: ${huerfanos.join(', ')}`
  );
  console.log(`   Censo OK (${unicos.length} IDs en JS, 0 huérfanos): ${unicos.join(', ')}`);
});

console.log(`\nResultado: ${passed} pass, ${failed} fail`);
if (failed > 0) {
  process.exit(1);
}
