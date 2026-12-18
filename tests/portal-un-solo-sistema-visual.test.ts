import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const APP_SRC = path.join(ROOT, 'app/src');
const PORTAL_CSS = path.join(APP_SRC, 'styles/portal.css');
const PORTAL_LAYOUT = path.join(APP_SRC, 'layouts/PortalLayout.astro');
const MARKETING_CSS = path.join(APP_SRC, 'styles/marketing.css');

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
  'pages/recuperar.astro',
  'pages/restablecer.astro'
];

function extraerTokensDeRoot(cssText: string): string[] {
  const tokens = new Set<string>();
  const rootBlocks = cssText.matchAll(/:root\s*\{([\s\S]*?)\}/g);
  for (const match of rootBlocks) {
    for (const decl of match[1].matchAll(/(--[a-z0-9-]+)\s*:/gi)) {
      tokens.add(decl[1]);
    }
  }
  return [...tokens];
}

function walkFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc);
    else if (/\.(astro|css|ts|tsx)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

test('1. GUARDIA: ningún archivo en app/src (salvo portal.css y marketing.css) declara :root con tokens del portal ni redeclara --color-highlighter-yellow', () => {
  assert.ok(fs.existsSync(PORTAL_CSS), 'Debe existir app/src/styles/portal.css');
  const portalCss = fs.readFileSync(PORTAL_CSS, 'utf8');
  const tokensPortal = extraerTokensDeRoot(portalCss);
  assert.ok(tokensPortal.length > 0, 'portal.css debe declarar tokens en :root');
  const tokenSet = new Set(tokensPortal);

  const files = walkFiles(APP_SRC);
  const violaciones: string[] = [];
  const declaracionesAmarillo: string[] = [];

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);

    const yellowMatches = src.match(/--color-highlighter-yellow\s*:/g);
    if (yellowMatches && yellowMatches.length > 0) {
      declaracionesAmarillo.push(`${rel} (${yellowMatches.length})`);
    }

    if (file === PORTAL_CSS || file === MARKETING_CSS) continue;

    const rootTokensEnArchivo = extraerTokensDeRoot(src).filter((t) => tokenSet.has(t));
    if (rootTokensEnArchivo.length > 0) {
      violaciones.push(`${rel}: ${rootTokensEnArchivo.join(', ')}`);
    }
  }

  assert.equal(
    declaracionesAmarillo.length,
    1,
    `--color-highlighter-yellow debe declararse exactamente UNA vez en app/src (en app/src/styles/portal.css); encontrado en: ${declaracionesAmarillo.join(', ')}`
  );
  assert.equal(
    declaracionesAmarillo[0],
    'app/src/styles/portal.css (1)',
    `La única declaración debe vivir en app/src/styles/portal.css; encontrado: ${declaracionesAmarillo[0]}`
  );
  assert.deepEqual(
    violaciones,
    [],
    `Ningún archivo de app/src (salvo portal.css y marketing.css) debe declarar un :root propio con tokens del portal:\n  ${violaciones.join('\n  ')}`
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
        src.includes('styles/portal.css') || src.includes('PortalLayout.astro'),
        `${rel} debe importar el archivo compartido styles/portal.css o montar PortalLayout`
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

const SIETE_PANTALLAS_CUENTA = [
  'pages/cuenta/alta.astro',
  'pages/cuenta/avisos.astro',
  'pages/cuenta/baja.astro',
  'pages/cuenta/comprar-did.astro',
  'pages/cuenta/extensiones.astro',
  'pages/cuenta/llamadas.astro',
  'pages/cuenta/recargas.astro'
] as const;

test('6. GUARDIA: cada una de las siete pantallas de cuenta importa PortalLayout y no contiene <html> ni <body>', () => {
  const incumplimientos: string[] = [];

  for (const rel of SIETE_PANTALLAS_CUENTA) {
    const src = fs.readFileSync(path.join(APP_SRC, rel), 'utf8');
    const problemas: string[] = [];

    if (!src.includes('PortalLayout.astro') || !/<PortalLayout[\s>]/.test(src)) {
      problemas.push('no importa/monta PortalLayout');
    }
    if (/<html[\s>]/i.test(src)) {
      problemas.push('contiene <html>');
    }
    if (/<body[\s>]/i.test(src)) {
      problemas.push('contiene <body>');
    }
    if (problemas.length > 0) {
      incumplimientos.push(`${rel}: ${problemas.join(', ')}`);
    }
  }

  assert.deepEqual(
    incumplimientos,
    [],
    `Las siete pantallas de cuenta deben montar PortalLayout sin <html> ni <body>:\n  ${incumplimientos.join('\n  ')}`
  );
});

test('7. GUARDIA: ninguna de las siete pantallas de cuenta contiene un enlace cuyo texto empiece por "Volver"', () => {
  const incumplimientos: string[] = [];

  for (const rel of SIETE_PANTALLAS_CUENTA) {
    const src = fs.readFileSync(path.join(APP_SRC, rel), 'utf8');
    const enlacesVolver: string[] = [];

    for (const match of src.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
      const texto = match[1].replace(/<[^>]+>/g, '').replace(/^[←→\s]+/, '').trim();
      if (/^volver\b/i.test(texto)) {
        enlacesVolver.push(`"${texto}"`);
      }
    }

    if (enlacesVolver.length > 0) {
      incumplimientos.push(`${rel}: ${enlacesVolver.join(', ')}`);
    }
  }

  assert.deepEqual(
    incumplimientos,
    [],
    `Ninguna pantalla de cuenta debe contener enlaces de regresar ("Volver..."):\n  ${incumplimientos.join('\n  ')}`
  );
});

test('8. CONTROL POSITIVO: index.astro sigue montando PortalLayout y conserva su <style slot="head">', () => {
  const indexSrc = fs.readFileSync(path.join(APP_SRC, 'pages/index.astro'), 'utf8');
  assert.ok(indexSrc.includes("PortalLayout.astro"), 'index.astro debe importar PortalLayout');
  assert.ok(/<PortalLayout[\s>]/.test(indexSrc), 'index.astro debe montar <PortalLayout>');
  assert.ok(indexSrc.includes('<style slot="head">'), 'index.astro debe conservar <style slot="head">');
});

test('9. CONTROL DE NO REGRESIÓN: las siete pantallas conservan sus consultas y sus títulos de sección', () => {
  const checks: Array<{ rel: string; consulta: string; titulo: string }> = [
    { rel: 'pages/cuenta/alta.astro', consulta: '/v1/publico/paquetes', titulo: 'Contratar Paquete' },
    { rel: 'pages/cuenta/avisos.astro', consulta: '/v1/cliente/avisos', titulo: 'Avisos y Notificaciones' },
    { rel: 'pages/cuenta/baja.astro', consulta: '/v1/cliente/saldo', titulo: 'Cancelación de Cuenta VoIP' },
    { rel: 'pages/cuenta/comprar-did.astro', consulta: '/v1/cliente/dids/disponibles', titulo: 'Comprar Número Directo (DID)' },
    { rel: 'pages/cuenta/extensiones.astro', consulta: '/v1/cliente/extensiones', titulo: 'Extensiones SIP' },
    { rel: 'pages/cuenta/llamadas.astro', consulta: '/api/cuenta/cdr/resumen', titulo: 'Llamadas de' },
    { rel: 'pages/cuenta/recargas.astro', consulta: 'obtenerCatalogoRecargasSentinel', titulo: 'Recargar saldo prepago' }
  ];

  for (const { rel, consulta, titulo } of checks) {
    const src = fs.readFileSync(path.join(APP_SRC, rel), 'utf8');
    assert.ok(src.includes(consulta), `${rel} debe conservar su consulta (${consulta})`);
    assert.ok(src.includes(titulo), `${rel} debe conservar su título de sección (${titulo})`);
  }
});

test('10. GUARDIA: portal.css declara .cdr-badge-in, .cdr-badge-out, .cdr-badge-ok, .cdr-badge-missed y .cdr-badge-fail', () => {
  const css = fs.readFileSync(PORTAL_CSS, 'utf8');
  const esperadas = [
    '.cdr-badge-in',
    '.cdr-badge-out',
    '.cdr-badge-ok',
    '.cdr-badge-missed',
    '.cdr-badge-fail'
  ];

  const faltantes = esperadas.filter((sel) => !new RegExp(`\\${sel}(?![a-z0-9-])`, 'i').test(css));
  assert.deepEqual(
    faltantes,
    [],
    `portal.css debe declarar todas las clases de badge CDR; faltan: ${faltantes.join(', ')}`
  );
});

test('11. GUARDIA: toda clase de badge que llamadas.astro inyecta por JS existe en portal.css (extraída dinámicamente)', () => {
  const llamadasSrc = fs.readFileSync(path.join(APP_SRC, 'pages/cuenta/llamadas.astro'), 'utf8');
  const scriptBlocks = [...llamadasSrc.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');
  assert.ok(scriptBlocks.length > 0, 'llamadas.astro debe contener su bloque <script>');

  const badgeClasses = new Set<string>();
  for (const m of scriptBlocks.matchAll(/\b(cdr-badge(?:-[a-z0-9-]+)?)\b/g)) {
    badgeClasses.add(m[1]);
  }
  assert.ok(badgeClasses.size > 0, 'Debe detectarse al menos una clase cdr-badge* inyectada en llamadas.astro');

  const css = fs.readFileSync(PORTAL_CSS, 'utf8');
  const faltantes: string[] = [];
  for (const cls of badgeClasses) {
    if (!new RegExp(`\\.${cls}(?![a-z0-9-])`).test(css)) {
      faltantes.push(`.${cls}`);
    }
  }

  assert.deepEqual(
    faltantes,
    [],
    `Toda clase de badge inyectada por llamadas.astro debe existir en portal.css; faltan: ${faltantes.join(', ')}`
  );
});

test('12. GUARDIA: los tokens --shadow-xs, --shadow-sm, --shadow-md, --shadow-lg y --ring-focus están declarados en portal.css', () => {
  const css = fs.readFileSync(PORTAL_CSS, 'utf8');
  const tokensRoot = new Set(extraerTokensDeRoot(css));
  const requeridos = ['--shadow-xs', '--shadow-sm', '--shadow-md', '--shadow-lg', '--ring-focus'];
  const faltantes = requeridos.filter((t) => !tokensRoot.has(t));

  assert.deepEqual(
    faltantes,
    [],
    `portal.css debe declarar en :root los tokens de elevación y foco; faltan: ${faltantes.join(', ')}`
  );
});

test('13. GUARDIA: el portal no depende de fonts.googleapis ni fonts.gstatic y usa /fonts/fonts.css local', () => {
  const archivosPortal = [
    'layouts/PortalLayout.astro',
    'pages/login.astro',
    'pages/recuperar.astro',
    'pages/restablecer.astro',
    'pages/cuenta-no-vinculada.astro'
  ];

  for (const rel of archivosPortal) {
    const src = fs.readFileSync(path.join(APP_SRC, rel), 'utf8');
    assert.equal(src.includes('fonts.googleapis'), false, `${rel} no debe mencionar fonts.googleapis`);
    assert.equal(src.includes('fonts.gstatic'), false, `${rel} no debe mencionar fonts.gstatic`);
    assert.ok(src.includes('/fonts/fonts.css'), `${rel} debe cargar /fonts/fonts.css`);
  }

  const fontsCssPath = path.join(ROOT, 'app/public/fonts/fonts.css');
  assert.ok(fs.existsSync(fontsCssPath), 'Debe existir app/public/fonts/fonts.css');
  const fontsCss = fs.readFileSync(fontsCssPath, 'utf8');
  assert.ok(fontsCss.includes('font-display: swap'), 'fonts.css debe conservar font-display: swap');
  assert.ok(fontsCss.includes('unicode-range:'), 'fonts.css debe conservar unicode-range exacto');
});
