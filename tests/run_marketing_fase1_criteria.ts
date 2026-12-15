import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(ROOT, 'app');
const DIST_CLIENT = path.join(APP_DIR, 'dist', 'client');

let passed = 0;
let failed = 0;

function check(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err: any) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(`  ${err?.message || err}`);
  }
}

// 1. astro.config.mjs configura trailingSlash: 'always'
check('astro.config.mjs configura trailingSlash: always y site https://telvy.net', () => {
  const cfg = fs.readFileSync(path.join(APP_DIR, 'astro.config.mjs'), 'utf8');
  assert.ok(/trailingSlash\s*:\s*['"]always['"]/.test(cfg), "astro.config.mjs debe configurar trailingSlash: 'always'");
  assert.ok(cfg.includes('https://telvy.net'), 'astro.config.mjs debe configurar site https://telvy.net');
});

// 2. Las dos páginas existen y se compilaron en dist/client/<ruta>/index.html (URL con barra final)
check('Páginas /cobertura/ y /conmutador/ construyen como HTML estático con barra final', () => {
  const cobHtmlPath = path.join(DIST_CLIENT, 'cobertura', 'index.html');
  const conHtmlPath = path.join(DIST_CLIENT, 'conmutador', 'index.html');
  assert.ok(fs.existsSync(cobHtmlPath), `No existe ${cobHtmlPath}`);
  assert.ok(fs.existsSync(conHtmlPath), `No existe ${conHtmlPath}`);
  // GUARDIA NEGATIVA: no existen archivos planos cobertura.html ni conmutador.html sin barra final
  assert.ok(!fs.existsSync(path.join(DIST_CLIENT, 'cobertura.html')), 'No debe generarse cobertura.html sin barra final');
  assert.ok(!fs.existsSync(path.join(DIST_CLIENT, 'conmutador.html')), 'No debe generarse conmutador.html sin barra final');
});

// 3. GUARDIA exacta de title, meta description, canonical con barra final y Open Graph en /cobertura/
check('GUARDIA /cobertura/: title y meta description idénticos al PHP + canonical/ + Open Graph + look Vetric (sin cian)', () => {
  const html = fs.readFileSync(path.join(DIST_CLIENT, 'cobertura', 'index.html'), 'utf8');
  assert.ok(
    html.includes('<title>Mapa de Cobertura | Telvy</title>'),
    'El <title> de /cobertura/ debe ser exactamente "Mapa de Cobertura | Telvy"'
  );
  assert.ok(
    html.includes(
      '<meta name="description" content="Telvy mantiene una cobertura en más de 90 ciudades en México a través de infraestructura propia.">'
    ),
    'La meta description de /cobertura/ debe coincidir exactamente con $pageDescription del PHP'
  );
  assert.ok(
    html.includes('<link rel="canonical" href="https://telvy.net/cobertura/">'),
    'Canonical de /cobertura/ debe terminar con barra final'
  );
  assert.ok(html.includes('property="og:title"'), 'Falta og:title en /cobertura/');
  assert.ok(html.includes('property="og:description"'), 'Falta og:description en /cobertura/');
  assert.ok(html.includes('property="og:url" content="https://telvy.net/cobertura/"'), 'og:url debe terminar con /');
  assert.ok(html.includes('property="og:image"'), 'Falta og:image en /cobertura/');
  assert.ok(html.includes('cdn.lineicons.com/4.0/lineicons.css'), 'Debe usar LineIcons 4.0 de la home');
  assert.ok(!html.includes('design_system.css'), 'NO debe cargar design_system.css');
  assert.ok(!html.includes('#00F0FF'), 'NO debe contener el cian #00F0FF');
  assert.ok(html.includes('/cobertura-mapa/map.html'), 'Debe incrustar el mapa de cobertura en iframe');
});

// 4. /conmutador/ canonical con barra final, Open Graph y contenido real del PHP
check('/conmutador/: canonical con barra final, Open Graph y contenido real del PHP', () => {
  const html = fs.readFileSync(path.join(DIST_CLIENT, 'conmutador', 'index.html'), 'utf8');
  assert.ok(
    html.includes('<link rel="canonical" href="https://telvy.net/conmutador/">'),
    'Canonical de /conmutador/ debe terminar con barra final'
  );
  assert.ok(html.includes('property="og:url" content="https://telvy.net/conmutador/"'), 'og:url debe terminar con /');
  assert.ok(html.includes('property="og:title"'), 'Falta og:title en /conmutador/');
  assert.ok(html.includes('Cada llamada perdida'), 'Debe incluir el contenido real de conmutador/index.php');
  assert.ok(html.includes('Telvy TBX'), 'Debe incluir la tarjeta Telvy TBX del PHP');
  assert.ok(html.includes('$669'), 'Debe incluir el precio $669 del PHP');
});

// 5. Enlaces de las ~94 ciudades con slugs idénticos al PHP y barra final
check('Footer incluye las 94 ciudades con slugs idénticos a includes/city_links.php y barra final', () => {
  const cobHtml = fs.readFileSync(path.join(DIST_CLIENT, 'cobertura', 'index.html'), 'utf8');
  const conHtml = fs.readFileSync(path.join(DIST_CLIENT, 'conmutador', 'index.html'), 'utf8');

  const sampleSlugs = [
    'acapulco',
    'agua-prieta',
    'cdmx',
    'ciudad-juarez',
    'loscabos',
    'puerto-vallarta',
    'queretaro',
    'san-miguel-de-allende',
    'tuxtla-gutierrez',
    'zihuatanejo'
  ];
  for (const slug of sampleSlugs) {
    assert.ok(cobHtml.includes(`href="/telefonia/${slug}/"`), `Falta /telefonia/${slug}/ en /cobertura/`);
    assert.ok(conHtml.includes(`href="/conmutador/${slug}/"`), `Falta /conmutador/${slug}/ en /conmutador/`);
  }
  const cityMatches = cobHtml.match(/href="\/telefonia\/[a-z0-9-]+\/"/g) || [];
  assert.equal(cityMatches.length, 94, `Deben existir exactamente 94 enlaces de ciudad, encontrados: ${cityMatches.length}`);
});

// 6. GUARDIA: las variables --color-* de styles.css están presentes en el CSS final compilado
check('GUARDIA CSS: variables --color-* del sistema Vetric (styles.css) presentes en el CSS final', () => {
  const astroDir = path.join(DIST_CLIENT, '_astro');
  assert.ok(fs.existsSync(astroDir), 'No existe dist/client/_astro');
  const cssFiles = fs.readdirSync(astroDir).filter((f) => f.endsWith('.css'));
  assert.ok(cssFiles.length > 0, 'Debe existir al menos un archivo CSS compilado en dist/client/_astro');
  const allCss = cssFiles.map((f) => fs.readFileSync(path.join(astroDir, f), 'utf8')).join('\n');
  for (const token of ['--color-midnight-ink', '--color-arctic-canvas', '--color-deep-slate', '--color-purple-accent', '--color-sky-flow']) {
    assert.ok(allCss.includes(token), `Falta la variable Vetric ${token} en el CSS final`);
  }
  assert.ok(
    allCss.includes('Manrope') && (allCss.includes('Space+Grotesk') || allCss.includes('Space Grotesk')),
    'Deben importarse Manrope y Space Grotesk'
  );
});

// 7. GUARDIA NEGATIVA: ningún canonical ni enlace de ciudad/legal de marketing termina sin barra final
check('GUARDIA NEGATIVA: ninguna URL de las páginas nuevas ni sus canonicals/enlaces de ruta terminan sin barra final', () => {
  for (const page of ['cobertura', 'conmutador']) {
    const html = fs.readFileSync(path.join(DIST_CLIENT, page, 'index.html'), 'utf8');
    const canonicalMatch = html.match(/<link rel="canonical" href="([^"]+)">/);
    assert.ok(canonicalMatch, `Falta canonical en /${page}/`);
    assert.ok(canonicalMatch[1].endsWith('/'), `Canonical sin barra final: ${canonicalMatch[1]}`);

    const ogUrlMatch = html.match(/<meta property="og:url" content="([^"]+)">/);
    assert.ok(ogUrlMatch, `Falta og:url en /${page}/`);
    assert.ok(ogUrlMatch[1].endsWith('/'), `og:url sin barra final: ${ogUrlMatch[1]}`);

    const badCityLinks = html.match(/href="\/(?:telefonia|conmutador)\/[a-z0-9-]+"/g) || [];
    assert.deepEqual(badCityLinks, [], `Enlaces de ciudad sin barra final: ${JSON.stringify(badCityLinks)}`);
  }
});

console.log(`\nResumen marketing fase 1: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
