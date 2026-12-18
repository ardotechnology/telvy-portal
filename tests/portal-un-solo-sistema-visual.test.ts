import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const APP_SRC = path.join(ROOT, 'app/src');
const PORTAL_CSS = path.join(APP_SRC, 'styles/portal.css');
const PORTAL_LAYOUT = path.join(APP_SRC, 'layouts/PortalLayout.astro');

const PAGINAS_PORTAL = [
  'pages/cuenta/avisos.astro',
  'pages/cuenta/baja.astro',
  'pages/cuenta/comprar-did.astro',
  'pages/cuenta/extensiones.astro',
  'pages/cuenta/llamadas.astro',
  'pages/cuenta/recargas.astro',
  'pages/cuenta-no-vinculada.astro',
  'pages/index.astro',
  'pages/login.astro',
  'pages/recuperar.astro'
];

function walkFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc);
    else if (/\.(astro|css|ts|tsx)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

test('1. GUARDIA: el juego de tokens del portal (--color-highlighter-yellow) se declara UNA sola vez en todo app/src', () => {
  const files = walkFiles(APP_SRC);
  const declaraciones: string[] = [];

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const matches = src.match(/--color-highlighter-yellow\s*:/g);
    if (matches && matches.length > 0) {
      declaraciones.push(`${path.relative(ROOT, file)} (${matches.length})`);
    }
  }

  assert.equal(
    declaraciones.length,
    1,
    `--color-highlighter-yellow debe declararse exactamente UNA vez en app/src (en app/src/styles/portal.css); encontrado en: ${declaraciones.join(', ')}`
  );
  assert.equal(
    declaraciones[0],
    'app/src/styles/portal.css (1)',
    `La única declaración debe vivir en app/src/styles/portal.css; encontrado: ${declaraciones[0]}`
  );
});

test('2. GUARDIA: PortalLayout.astro no menciona --color-sky-flow ni --color-purple-accent ni declara tokens Vetric', () => {
  const layoutSrc = fs.readFileSync(PORTAL_LAYOUT, 'utf8');

  assert.equal(
    layoutSrc.includes('--color-sky-flow'),
    false,
    'PortalLayout.astro no debe mencionar --color-sky-flow'
  );
  assert.equal(
    layoutSrc.includes('--color-purple-accent'),
    false,
    'PortalLayout.astro no debe mencionar --color-purple-accent'
  );
  assert.equal(
    layoutSrc.includes('--color-midnight-ink'),
    false,
    'PortalLayout.astro no debe declarar ni usar --color-midnight-ink'
  );
  assert.equal(
    layoutSrc.includes('--color-arctic-canvas'),
    false,
    'PortalLayout.astro no debe declarar ni usar --color-arctic-canvas'
  );
  assert.equal(
    layoutSrc.includes('Space Grotesk'),
    false,
    'PortalLayout.astro no debe cargar la tipografía Vetric Space Grotesk'
  );
});

test('3. GUARDIA: ninguna página de cuenta ni pantalla del portal declara su propio :root con --color-highlighter-yellow', () => {
  for (const rel of PAGINAS_PORTAL) {
    const full = path.join(APP_SRC, rel);
    const src = fs.readFileSync(full, 'utf8');
    assert.equal(
      /--color-highlighter-yellow\s*:/.test(src),
      false,
      `${rel} no debe declarar su propia copia de --color-highlighter-yellow`
    );
    if (rel !== 'pages/index.astro') {
      assert.ok(
        src.includes('styles/portal.css'),
        `${rel} debe importar el archivo compartido styles/portal.css`
      );
    }
  }
});

test('4. CONTROL POSITIVO: app/src/styles/portal.css declara --color-highlighter-yellow #e4f222 y el armazón y al menos una pantalla de cuenta lo consumen', () => {
  assert.ok(fs.existsSync(PORTAL_CSS), 'Debe existir app/src/styles/portal.css');
  const css = fs.readFileSync(PORTAL_CSS, 'utf8');

  assert.match(
    css,
    /--color-highlighter-yellow\s*:\s*#e4f222\s*;/i,
    'portal.css debe declarar --color-highlighter-yellow: #e4f222;'
  );
  for (const token of [
    '--color-ink',
    '--color-obsidian',
    '--color-paper',
    '--color-bone',
    '--color-ash',
    '--color-hairline',
    '--color-smoke',
    '--color-danger',
    '--color-danger-bg',
    '--color-danger-border',
    '--color-success',
    '--color-success-bg',
    '--color-success-border',
    '--radius-card',
    '--radius-sm',
    '--font-portal'
  ]) {
    assert.ok(css.includes(`${token}:`), `portal.css debe declarar ${token}`);
  }

  const layoutSrc = fs.readFileSync(PORTAL_LAYOUT, 'utf8');
  assert.ok(
    layoutSrc.includes('../styles/portal.css'),
    'PortalLayout.astro debe importar ../styles/portal.css'
  );
  assert.ok(
    layoutSrc.includes('var(--color-highlighter-yellow)'),
    'PortalLayout.astro debe consumir var(--color-highlighter-yellow)'
  );

  const bajaSrc = fs.readFileSync(path.join(APP_SRC, 'pages/cuenta/baja.astro'), 'utf8');
  assert.ok(
    bajaSrc.includes('var(--color-highlighter-yellow)'),
    'Al menos una pantalla de cuenta (cuenta/baja.astro) debe consumir var(--color-highlighter-yellow)'
  );
});

test('5. CONTROL DE NO REGRESIÓN: las 7 entradas del menú lateral conservan exactamente su etiqueta y ruta', () => {
  const layoutSrc = fs.readFileSync(PORTAL_LAYOUT, 'utf8');
  const esperadas = [
    { label: 'Resumen', href: '/' },
    { label: 'Extensiones SIP', href: '/cuenta/extensiones/' },
    { label: 'Números Virtuales', href: '/cuenta/comprar-did/' },
    { label: 'Historial de llamadas', href: '/cuenta/llamadas/' },
    { label: 'Recargas y saldo', href: '/cuenta/recargas/' },
    { label: 'Avisos', href: '/cuenta/avisos/' },
    { label: 'Baja de servicio', href: '/cuenta/baja/' }
  ];

  const menuBlockMatch = layoutSrc.match(/const MENU_ITEMS = \[([\s\S]*?)\] as const;/);
  assert.ok(menuBlockMatch, 'Debe existir MENU_ITEMS en PortalLayout.astro');
  const entries = [...menuBlockMatch[1].matchAll(/label:\s*'([^']+)'\s*,\s*href:\s*'([^']+)'/g)].map(
    (m) => ({ label: m[1], href: m[2] })
  );

  assert.deepEqual(entries, esperadas, 'Las 7 entradas del menú deben conservar exactamente etiqueta y ruta');
});
