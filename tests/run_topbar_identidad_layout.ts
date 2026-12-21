import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const LAYOUT_PATH = path.resolve(
  process.cwd(),
  'app/src/layouts/PortalLayout.astro'
);

const src = fs.readFileSync(LAYOUT_PATH, 'utf8');

function extraerBloquePorClase(html: string, clase: string, tag: string): string {
  const marcador = `<${tag} class="${clase}"`;
  const inicio = html.indexOf(marcador);
  assert.notEqual(
    inicio,
    -1,
    `No se encontró <${tag} class="${clase}"> en PortalLayout.astro`
  );

  // Recorremos etiquetas de apertura y cierre del mismo tag para encontrar el cierre exacto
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
      if (depth === 0) {
        return html.slice(inicio, pos);
      }
    }
  }

  throw new Error(`No se pudo delimitar el bloque .${clase}`);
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

const footerHtml = extraerBloquePorClase(src, 'portal-sidebar-footer', 'div');
const topbarRightHtml = extraerBloquePorClase(src, 'portal-topbar-right', 'div');

check('1. El bloque de identidad está DENTRO de .portal-topbar-right (antes de la hamburguesa) y NO en .portal-sidebar-footer', () => {
  // En .portal-topbar-right
  assert.match(topbarRightHtml, /\{initials\}/, 'El avatar ({initials}) debe estar en .portal-topbar-right');
  assert.match(topbarRightHtml, /\{displayName\}/, 'displayName debe estar en .portal-topbar-right');
  assert.match(topbarRightHtml, /ID:\s*\{clienteId\}/, 'ID: {clienteId} debe estar en .portal-topbar-right');
  assert.match(topbarRightHtml, /\/api\/auth\/logout/, 'El logout debe estar en .portal-topbar-right');

  // El avatar conserva title={displayName} y aria-label={displayName}
  assert.match(
    topbarRightHtml,
    /class="portal-topbar-avatar"[^>]*title=\{displayName\}[^>]*aria-label=\{displayName\}|class="portal-topbar-avatar"[^>]*aria-label=\{displayName\}[^>]*title=\{displayName\}/,
    'El avatar debe conservar title={displayName} y aria-label={displayName}'
  );

  // Debe ir ANTES del botón de hamburguesa
  const idxIdentidad = topbarRightHtml.indexOf('{initials}');
  const idxHamburguesa = topbarRightHtml.indexOf('id="portal-sidebar-toggle"');
  assert.ok(
    idxIdentidad !== -1 && idxHamburguesa !== -1 && idxIdentidad < idxHamburguesa,
    'El bloque de identidad debe aparecer ANTES del botón de hamburguesa en .portal-topbar-right'
  );

  // Ya NO está en .portal-sidebar-footer
  assert.doesNotMatch(footerHtml, /\{initials\}/, '.portal-sidebar-footer ya no debe contener el avatar');
  assert.doesNotMatch(footerHtml, /\{displayName\}/, '.portal-sidebar-footer ya no debe contener displayName');
  assert.doesNotMatch(footerHtml, /ID:\s*\{clienteId\}/, '.portal-sidebar-footer ya no debe contener ID: {clienteId}');
  assert.doesNotMatch(footerHtml, /\/api\/auth\/logout/, '.portal-sidebar-footer ya no debe contener el formulario de logout');
});

check('2. El logout sigue siendo un <form method="POST" action="/api/auth/logout"> con botón submit', () => {
  assert.match(
    topbarRightHtml,
    /<form[^>]*method="POST"[^>]*action="\/api\/auth\/logout"[^>]*>[\s\S]*?<button[^>]*type="submit"[^>]*>[\s\S]*?Cerrar sesión[\s\S]*?<\/button>[\s\S]*?<\/form>/,
    'El logout debe seguir siendo un form method="POST" a /api/auth/logout con botón submit'
  );
});

check('3. Existe el botón/enlace "Editar datos" apuntando a /perfil con aria-label dentro de .portal-topbar-right', () => {
  assert.match(
    topbarRightHtml,
    /<a[^>]*href="\/perfil"[^>]*aria-label="[^"]+"[^>]*>[\s\S]*?Editar datos[\s\S]*?<\/a>|<a[^>]*aria-label="[^"]+"[^>]*href="\/perfil"[^>]*>[\s\S]*?Editar datos[\s\S]*?<\/a>/,
    'Debe existir un enlace <a href="/perfil" aria-label="...">Editar datos</a> dentro de .portal-topbar-right'
  );
});

check('4. El pie del menú (.portal-sidebar-footer) solo contiene el enlace de ayuda a /soporte-tecnico', () => {
  assert.match(
    footerHtml,
    /<a[^>]*href="\/soporte-tecnico"[^>]*>/,
    '.portal-sidebar-footer debe contener un enlace a /soporte-tecnico'
  );
  const enlaces = footerHtml.match(/<a\b/g) || [];
  assert.equal(enlaces.length, 1, '.portal-sidebar-footer debe contener solo un enlace');
  assert.doesNotMatch(footerHtml, /<form\b/, '.portal-sidebar-footer no debe contener formularios');
  assert.doesNotMatch(footerHtml, /<button\b/, '.portal-sidebar-footer no debe contener botones');
});

check('5. En móvil (<= 960px) solo se oculta .portal-topbar-client y .portal-topbar-accion-texto; acciones con SVG + aria-label, avatar y hamburguesa siguen visibles', () => {
  const mediaIdx = src.indexOf('@media (max-width: 960px)');
  assert.notEqual(mediaIdx, -1, 'Debe existir @media (max-width: 960px)');
  const mediaCss = src.slice(mediaIdx, src.indexOf('</style>', mediaIdx));

  // Extraer bloques con display: none dentro de @media (max-width: 960px)
  const displayNoneMatches = [...mediaCss.matchAll(/([^{}]+)\{\s*display:\s*none\s*;?\s*\}/g)];
  const selectoresOcultos = displayNoneMatches.map((m) => m[1]).join('\n');

  assert.doesNotMatch(
    selectoresOcultos,
    /\.portal-topbar-edit\b/,
    'En móvil NO se debe ocultar .portal-topbar-edit con display: none'
  );
  assert.doesNotMatch(
    selectoresOcultos,
    /\.portal-topbar-logout-form\b/,
    'En móvil NO se debe ocultar .portal-topbar-logout-form con display: none'
  );
  assert.match(
    selectoresOcultos,
    /\.portal-topbar-accion-texto\b/,
    'En móvil debe ocultarse .portal-topbar-accion-texto con display: none'
  );

  // CONTROL POSITIVO: el nombre del cliente SIGUE oculto en móvil y el hamburger SIGUE visible
  assert.match(
    selectoresOcultos,
    /\.portal-topbar-client\b/,
    'CONTROL POSITIVO: .portal-topbar-client debe seguir oculto en móvil'
  );
  assert.match(
    mediaCss,
    /\.portal-menu-toggle\s*\{\s*display:\s*inline-flex;/,
    'CONTROL POSITIVO: .portal-menu-toggle debe seguir visible en móvil'
  );
  assert.doesNotMatch(
    selectoresOcultos,
    /\.portal-topbar-avatar\b/,
    'En móvil NO se debe ocultar el avatar (.portal-topbar-avatar)'
  );

  // Ambas acciones tienen <svg>, <span class="portal-topbar-accion-texto"> y aria-label
  assert.match(
    topbarRightHtml,
    /<a[^>]*href="\/perfil"[^>]*aria-label="[^"]+"[^>]*>[\s\S]*?<svg\b[\s\S]*?<span class="portal-topbar-accion-texto">Editar datos<\/span>[\s\S]*?<\/a>/,
    'El enlace Editar datos debe tener aria-label, <svg> y <span class="portal-topbar-accion-texto">'
  );
  assert.match(
    topbarRightHtml,
    /<button[^>]*type="submit"[^>]*aria-label="[^"]+"[^>]*>[\s\S]*?<svg\b[\s\S]*?<span class="portal-topbar-accion-texto">Cerrar sesión<\/span>[\s\S]*?<\/button>/,
    'El botón Cerrar sesión debe tener aria-label, <svg> y <span class="portal-topbar-accion-texto">'
  );
});

check('6. CONTROL POSITIVO: MENU_ITEMS, slot topbar-actions y botón de hamburguesa siguen intactos', () => {
  const itemsEsperados = [
    { label: 'Resumen', href: '/' },
    { label: 'Extensiones SIP', href: '/cuenta/extensiones/' },
    { label: 'Números Virtuales', href: '/cuenta/comprar-did/' },
    { label: 'Historial de llamadas', href: '/cuenta/llamadas/' },
    { label: 'Recargas y saldo', href: '/cuenta/recargas/' },
    { label: 'Avisos', href: '/cuenta/avisos/' },
    { label: 'Baja de servicio', href: '/cuenta/baja/' },
  ];

  for (const item of itemsEsperados) {
    assert.ok(
      src.includes(`label: '${item.label}'`) && src.includes(`href: '${item.href}'`),
      `MENU_ITEMS debe conservar ${item.label} -> ${item.href}`
    );
  }

  assert.match(
    topbarRightHtml,
    /<slot name="topbar-actions"\s*\/>/,
    '.portal-topbar-right debe conservar <slot name="topbar-actions" />'
  );

  assert.match(
    topbarRightHtml,
    /<button[^>]*id="portal-sidebar-toggle"[^>]*aria-controls="portal-sidebar"[^>]*aria-expanded="false"/,
    'El botón de hamburguesa debe conservar id="portal-sidebar-toggle", aria-controls="portal-sidebar" y aria-expanded="false"'
  );
});

console.log(`\nResultado: ${passed} pass, ${failed} fail`);
if (failed > 0) {
  process.exit(1);
}
