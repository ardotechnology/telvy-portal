import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const INDEX_PATH = path.join(ROOT, 'app/src/pages/index.astro');
const LAYOUT_PATH = path.join(ROOT, 'app/src/layouts/PortalLayout.astro');

const indexSrc = fs.readFileSync(INDEX_PATH, 'utf8');
const layoutSrc = fs.readFileSync(LAYOUT_PATH, 'utf8');

function extraerBloquePorClase(html: string, clase: string, tag: string): string {
  const marcador = `<${tag} class="${clase}"`;
  const inicio = html.indexOf(marcador);
  assert.notEqual(
    inicio,
    -1,
    `No se encontró <${tag} class="${clase}">`
  );
  const openRe = new RegExp(`<${tag}\\b`, 'g');
  const closeRe = new RegExp(`</${tag}>`, 'g');
  let depth = 0;
  let pos = inicio;
  while (pos < html.length) {
    openRe.lastIndex = pos;
    closeRe.lastIndex = pos;
    const nextOpen = openRe.exec(html);
    const nextClose = closeRe.exec(html);
    assert.ok(nextClose, `No se encontró cierre </${tag}> para .${clase}`);
    if (nextOpen && nextOpen.index < nextClose.index) {
      depth += 1;
      pos = nextOpen.index + nextOpen[0].length;
    } else {
      depth -= 1;
      pos = nextClose.index + nextClose[0].length;
      if (depth === 0) return html.slice(inicio, pos);
    }
  }
  throw new Error(`No se pudo delimitar .${clase}`);
}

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

check('1. FASE ROJA (Parte 1): el banner verde se pinta con mostrarAvisoPago (pagoAltaAcreditado && !yaVioAviso) y la cookie se escribe SOLO dentro de if (mostrarAvisoPago)', () => {
  assert.match(
    indexSrc,
    /const\s+yaVioAviso\s*=\s*Astro\.cookies\.get\(['"]telvy_aviso_pago_visto['"]\)\?\.value\s*===\s*['"]1['"]/,
    'index.astro debe leer la cookie telvy_aviso_pago_visto'
  );
  assert.match(
    indexSrc,
    /const\s+mostrarAvisoPago\s*=\s*pagoAltaAcreditado\s*&&\s*!yaVioAviso/,
    'mostrarAvisoPago debe calcularse como pagoAltaAcreditado && !yaVioAviso'
  );
  assert.match(
    indexSrc,
    /if\s*\(\s*mostrarAvisoPago\s*\)\s*\{?[\s\S]*?Astro\.cookies\.set\(\s*['"]telvy_aviso_pago_visto['"]\s*,\s*['"]1['"]/,
    'La cookie telvy_aviso_pago_visto debe escribirse SOLO dentro de if (mostrarAvisoPago)'
  );
  assert.match(
    indexSrc,
    /\{mostrarAvisoPago\s*&&\s*\(\s*<div[^>]*id="bannerLineaActiva"/,
    'El banner verde (#bannerLineaActiva) debe pintarse con mostrarAvisoPago en vez de mostrarLineaActiva'
  );
  assert.doesNotMatch(
    indexSrc,
    /\{mostrarLineaActiva\s*&&\s*\(\s*<div[^>]*id="bannerLineaActiva"/,
    'El banner verde ya no debe pintarse con mostrarLineaActiva'
  );
});

check('2. FASE ROJA (Parte 2): el semáforo de línea existe en .portal-sidebar-footer ENCIMA del enlace de ayuda, con texto, role="status", title y aria-label (no enlace ni botón)', () => {
  const footerHtml = extraerBloquePorClase(layoutSrc, 'portal-sidebar-footer', 'div');

  assert.match(
    footerHtml,
    /class=\{`portal-linea-semaforo\s+\$\{semaforoLinea\.clase\}`\}/,
    'El pie del menú debe renderizar el semáforo con clase portal-linea-semaforo y semaforoLinea.clase'
  );
  assert.match(footerHtml, /role="status"/, 'El semáforo debe tener role="status"');
  assert.match(footerHtml, /title=\{semaforoLinea\.detalle\}/, 'El semáforo debe tener title con la frase completa');
  assert.match(footerHtml, /aria-label=\{semaforoLinea\.detalle\}/, 'El semáforo debe tener aria-label con la frase completa');
  assert.match(footerHtml, /\{semaforoLinea\.texto\}/, 'El semáforo debe mostrar texto visible, no solo color');

  // ENCIMA del enlace de ayuda
  const idxSemaforo = footerHtml.indexOf('portal-linea-semaforo');
  const idxAyuda = footerHtml.indexOf('href="/soporte-tecnico"');
  assert.ok(
    idxSemaforo !== -1 && idxAyuda !== -1 && idxSemaforo < idxAyuda,
    'El semáforo debe ir ENCIMA del enlace de ayuda (/soporte-tecnico) en .portal-sidebar-footer'
  );

  // No es enlace ni botón
  assert.doesNotMatch(
    footerHtml,
    /<(a|button)[^>]*portal-linea-semaforo/,
    'El semáforo no debe ser enlace ni botón'
  );
});

check('3. El semáforo define los 3 estados activos (verde, amarillo, rojo) con su texto y clase .pill', () => {
  assert.match(layoutSrc, /activa:\s*\{[\s\S]*?pill-online[\s\S]*?Línea activa/, 'Estado activa -> pill-online + Línea activa');
  assert.match(layoutSrc, /desactivada:\s*\{[\s\S]*?pill-warn[\s\S]*?Línea desactivada/, 'Estado desactivada -> pill-warn + Línea desactivada');
  assert.match(layoutSrc, /error:\s*\{[\s\S]*?pill-danger[\s\S]*?Sin datos/, 'Estado error -> pill-danger + Sin datos');

  // index.astro deriva estadoLinea desde estadoNoDisponible y sinServiciosActivos y lo pasa al layout
  assert.match(
    indexSrc,
    /estadoNoDisponible\s*\?\s*['"]error['"]\s*:\s*sinServiciosActivos\s*\?\s*['"]desactivada['"]\s*:\s*['"]activa['"]/,
    'index.astro debe derivar estadoLinea desde estadoNoDisponible y sinServiciosActivos'
  );
  assert.match(
    indexSrc,
    /<PortalLayout[\s\S]*?estadoLinea=\{estadoLinea\}/,
    'index.astro debe pasar estadoLinea={estadoLinea} a PortalLayout'
  );
});

check('4. CONTROL POSITIVO 1: sin la propiedad estadoLinea, el semáforo sale gris (pill-offline) con "Sin datos" y nunca verde por defecto', () => {
  assert.match(
    layoutSrc,
    /estadoLinea\?:\s*['"]activa['"]\s*\|\s*['"]desactivada['"]\s*\|\s*['"]error['"]/,
    'estadoLinea debe ser una propiedad opcional en PortalLayout Props'
  );
  assert.match(
    layoutSrc,
    /sin_datos:\s*\{[\s\S]*?pill-offline[\s\S]*?Sin datos/,
    'El estado por defecto sin_datos debe usar pill-offline (gris) y texto "Sin datos"'
  );
  assert.match(
    layoutSrc,
    /SEMAFORO_ESTADOS\.sin_datos/,
    'Cuando no llega estadoLinea, el fallback debe ser SEMAFORO_ESTADOS.sin_datos (nunca activa/verde)'
  );
  assert.doesNotMatch(
    layoutSrc,
    /estadoLinea\s*=\s*['"]activa['"]/,
    'estadoLinea NO debe tener default "activa"'
  );
});

check('5. CONTROL POSITIVO 2: los dos banners de alerta de arriba (estadoNoDisponible y sinServiciosActivos) conservan su condición original', () => {
  assert.match(
    indexSrc,
    /\{estadoNoDisponible\s*&&\s*\([\s\S]*?estado no disponible/,
    'CONTROL POSITIVO: el banner rojo de estado no disponible debe conservar su condición {estadoNoDisponible && (...)}'
  );
  assert.match(
    indexSrc,
    /\{sinServiciosActivos\s*&&\s*!pendienteDePago\s*&&\s*\([\s\S]*?cuenta sin servicios aprovisionados[\s\S]*?Reactivar Cuenta/,
    'CONTROL POSITIVO: el banner amarillo de cuenta sin servicios con botón Reactivar debe conservar su condición {sinServiciosActivos && !pendienteDePago && (...)}'
  );
});

check('6. El enlace de ayuda sigue en el pie del menú apuntando a /soporte-tecnico', () => {
  const footerHtml = extraerBloquePorClase(layoutSrc, 'portal-sidebar-footer', 'div');
  assert.match(footerHtml, /<a[^>]*href="\/soporte-tecnico"[^>]*>/, 'El enlace de ayuda a /soporte-tecnico debe seguir en .portal-sidebar-footer');
});

console.log(`\nResultado: ${passed} pass, ${failed} fail`);
if (failed > 0) {
  process.exit(1);
}
