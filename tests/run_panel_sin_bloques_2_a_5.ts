import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const INDEX_PATH = path.join(process.cwd(), 'app/src/pages/index.astro');
const src = fs.readFileSync(INDEX_PATH, 'utf8');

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

check('1. FASE ROJA: los bloques 2, 3, 4 y 5 ya NO existen en index.astro', () => {
  assert.doesNotMatch(src, /BLOQUE 2:|2\. Extensiones del Cliente/, 'Bloque 2 (Extensiones) no debe existir en index.astro');
  assert.doesNotMatch(src, /BLOQUE 3:|3\. Troncales del Cliente/, 'Bloque 3 (Troncales) no debe existir en index.astro');
  assert.doesNotMatch(src, /BLOQUE 4:|4\. DIDs Asignados/, 'Bloque 4 (DIDs) no debe existir en index.astro');
  assert.doesNotMatch(src, /BLOQUE 5:|5\. Avisos y Notificaciones/, 'Bloque 5 (Avisos) no debe existir en index.astro');
});

check('2. FASE ROJA: los 9 nodos del panel de contraseña de extensión y su manejador JS fueron eliminados sin dejar código muerto', () => {
  const nodosPanelExt = [
    'panelExtPasswordInicio',
    'inicioExtTarget',
    'btnCerrarPanelExtPass',
    'inicioExtPassConfirm',
    'btnConfirmarGenerarExtPass',
    'inicioExtPassEstado',
    'inicioExtPassResultado',
    'inicioExtPassValor',
    'btnCopiarInicioExtPass',
  ];

  for (const id of nodosPanelExt) {
    assert.ok(
      !src.includes(id),
      `El nodo/referencia "${id}" del panel de contraseña de extensión debe eliminarse de index.astro`
    );
  }

  assert.ok(!src.includes('btn-revelar-pass-ext'), 'La clase btn-revelar-pass-ext y su listener deben eliminarse de index.astro');
  assert.ok(!src.includes('/api/cuenta/extensiones/password'), 'El fetch a /api/cuenta/extensiones/password no debe quedar muerto en index.astro');
  assert.ok(!src.includes('btn-confirmar-aviso'), 'La clase btn-confirmar-aviso y su listener del bloque 5 deben eliminarse de index.astro');
  assert.ok(!src.includes('/api/cuenta/avisos/recibido'), 'El fetch a /api/cuenta/avisos/recibido no debe quedar muerto en index.astro');
});

check('3. CONTROL POSITIVO: Bloque 1 (Saldo + Canje) y la tarjeta compacta de Datos Fiscales siguen intactos', () => {
  assert.match(src, /BLOQUE 1: Saldo/, 'Bloque 1 (Saldo) debe seguir presente');
  assert.ok(src.includes('id="saldoValorActual"'), 'saldoValorActual debe seguir presente');
  assert.ok(src.includes('id="formCanjeVoucher"'), 'formCanjeVoucher debe seguir presente');
  assert.ok(src.includes('id="btnCanjearVoucher"'), 'btnCanjearVoucher debe seguir presente');
  assert.ok(src.includes('/api/cuenta/voucher/canjear'), 'El manejador de canje de voucher debe seguir presente');

  assert.ok(src.includes('id="seccion-datos-fiscales"'), 'La tarjeta compacta de datos fiscales debe seguir presente');
  assert.ok(src.includes('id="fiscalStatusPill"'), 'La píldora de estado fiscal debe seguir presente');
  assert.match(src, /<a[^>]*href="\/perfil"[^>]*>/, 'La tarjeta compacta debe enlazar a /perfil');
});

check('4. GUARDIA NUEVA: el formulario fiscal (10 campos, botón, feedback y manejador JS) ya NO está en index.astro', () => {
  const idsFormularioFiscal = [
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
  ];

  for (const id of idsFormularioFiscal) {
    assert.ok(!src.includes(id), `El nodo/referencia fiscal "${id}" ya no debe aparecer en index.astro`);
  }
  assert.ok(!src.includes('/api/cuenta/datos-fiscales'), 'El fetch a /api/cuenta/datos-fiscales no debe seguir en index.astro');
  assert.ok(!src.includes('sincronizarCamposTipoPersona'), 'El manejador JS del formulario fiscal no debe seguir en index.astro');
});

check('5. CONTROL POSITIVO: los banners de estado/alerta, reactivación y el semáforo de línea siguen intactos', () => {
  assert.match(src, /\{estadoNoDisponible\s*&&\s*\(/, 'Banner de estadoNoDisponible debe seguir presente');
  assert.match(src, /\{pendienteDePago\s*&&\s*\(/, 'Banner de pendienteDePago debe seguir presente');
  assert.match(src, /\{mostrarAvisoPago\s*&&\s*\(/, 'Banner de mostrarAvisoPago (Encargo Q) debe seguir presente');
  assert.match(src, /\{sinServiciosActivos\s*&&\s*!pendienteDePago\s*&&\s*\(/, 'Banner de sinServiciosActivos con Reactivar debe seguir presente');
  assert.ok(src.includes('id="btnReactivar"'), 'Botón Reactivar Cuenta debe seguir presente');
  assert.ok(src.includes('/api/cuenta/reactivar'), 'Manejador de reactivación debe seguir presente');
  assert.match(src, /estadoLinea=\{estadoLinea\}/, 'index.astro debe seguir pasando estadoLinea a PortalLayout');
});

console.log(`\nResultado: ${passed} pass, ${failed} fail`);
if (failed > 0) {
  process.exit(1);
}
