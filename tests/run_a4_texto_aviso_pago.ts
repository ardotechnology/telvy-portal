import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolverEstadoPagoPortal } from '../app/src/lib/estado_pago_portal.ts';

const root = process.cwd();
const srcPath = path.join(root, 'app/src/pages/index.astro');
const distPath = path.join(root, 'app/dist/server/pages/index.astro.mjs');

const TEXTO_VIEJO = 'En cuanto se acredite el pago, tu servicio queda activo.';
const TEXTO_NUEVO =
  'En cuanto confirmemos tu pago (tarjeta, transferencia, efectivo o voucher), este aviso desaparece y tu servicio queda activo.';

const src = fs.readFileSync(srcPath, 'utf8');
assert.equal(src.includes(TEXTO_VIEJO), false, 'El texto viejo no debe existir en index.astro');
assert.equal(src.includes(TEXTO_NUEVO), true, 'El texto nuevo debe existir en index.astro');

if (fs.existsSync(distPath)) {
  const dist = fs.readFileSync(distPath, 'utf8');
  assert.equal(dist.includes(TEXTO_VIEJO), false, 'El texto viejo no debe aparecer en el build servido');
  assert.equal(dist.includes(TEXTO_NUEVO), true, 'El texto nuevo debe aparecer en el build servido');
}

// Positivo: pago acreditado (incl. tarjeta) -> el aviso desaparece
const resPagado = resolverEstadoPagoPortal({
  registroAlta: {
    estado_pago_alta: 'pagado',
    paquete_nombre: 'Plan Básico',
    plan_slug: 'plan-basico',
    paquete_precio: 299,
    paquete_moneda: 'MXN',
  },
  facturaPendiente: null,
  tieneLineaActiva: true,
});
assert.equal(resPagado.pendienteDePago, false);

// Control: cuenta sin pagos -> el aviso se mantiene visible
const resPendiente = resolverEstadoPagoPortal({
  registroAlta: {
    estado_pago_alta: 'pendiente',
    paquete_nombre: 'Plan Básico',
    plan_slug: 'plan-basico',
    paquete_precio: 299,
    paquete_moneda: 'MXN',
  },
  facturaPendiente: {
    folio: 'TEL-001',
    descripcion: 'Plan Básico',
    total: 299,
    moneda: 'MXN',
    estado_pago: 'pendiente',
    ficha_pago_url: 'https://sentinel.ardo.group/factura/abc',
  },
  tieneLineaActiva: false,
});
assert.equal(resPendiente.pendienteDePago, true);

console.log('✅ A3 (telvy-portal): texto de aviso de no pago actualizado y verificado en código, build y lógica del portal.');
