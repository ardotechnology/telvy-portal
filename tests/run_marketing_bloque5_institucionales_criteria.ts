import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(REPO_ROOT, 'app');
const DIST_CLIENT = path.join(APP_DIR, 'dist', 'client');
const DIST_SERVER_ENTRY = path.join(APP_DIR, 'dist', 'server', 'entry.mjs');
const CITIES_FIXTURE_PATH = path.join(import.meta.dirname, 'fixtures', 'telefonia_expected_titles.json');

const FIVE_PAGES_BASELINE: Array<{ slug: string; title: string }> = [
  {
    slug: 'nosotros',
    title: 'Empresa de Tecnología y Consultoría TI en Querétaro | Telvy'
  },
  {
    slug: 'contacto',
    title: 'Contacto | Telvy - Soluciones TI en Querétaro'
  },
  {
    slug: 'sitemap',
    title: 'Mapa del Sitio: Navegación de Servicios y Cobertura | Telvy'
  },
  {
    slug: 'hazte-partner',
    title: 'Programa de Partners | Telvy'
  },
  {
    slug: 'soluciones-pyme',
    title: 'Telefonía VoIP y Conmutador Virtual para Pymes en México | Telvy'
  }
];

const COPIED_IMAGES = [
  'inicio.jpg',
  'cdmx.jpg',
  'usa.jpg',
  'consolidacion.jpg',
  'carrier.jpg',
  'contacto.jpg',
  'aws_white_small.png',
  'oracle_white_small.png',
  'RingQ-customer-centric-solutions.png',
  'ardo_partner_hero.png',
  'ardo_pyme_hero.png'
];

const SIX_CITY_ALIASES: Record<string, string> = {
  lapaz: 'la-paz',
  juarez: 'ciudad-juarez',
  'guadalupe-victoria-durango': 'guadalupe-victoria',
  sma: 'san-miguel-de-allende',
  vallarta: 'puerto-vallarta',
  loscabos: 'los-cabos'
};

const SEVENTEEN_PREVIOUS_ROUTES = [
  '/cobertura/',
  '/conmutador/',
  '/casos-de-estudio/',
  '/blog/',
  '/centralita-virtual/',
  '/pbx-en-la-nube/',
  '/servidor-en-la-nube/',
  '/comunicaciones-unificadas/',
  '/numeros-virtuales/',
  '/troncal-sip/',
  '/conectividad-global/',
  '/aviso-de-privacidad/',
  '/tyc/',
  '/politica-de-uso-justo/',
  '/colaboracion-con-la-justicia/',
  '/responsabilidad-social/',
  '/soporte-tecnico/'
];

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function collectGeneratedHtmlRoutes(dir: string, base = ''): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_') || entry.name === 'images') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectGeneratedHtmlRoutes(full, `${base}/${entry.name}`));
    } else if (entry.name === 'index.html') {
      results.push(base ? `${base}/` : '/');
    }
  }
  return results.sort();
}

async function invokeAstroHandler(
  handler: (req: any, res: any) => void,
  opts: { method?: string; url: string; headers?: Record<string, string>; body?: string }
): Promise<{ status: number; headers: Record<string, any>; body: string }> {
  const reqStream: any = new PassThrough();
  reqStream.method = opts.method || 'GET';
  reqStream.url = opts.url;
  reqStream.headers = { host: 'telvy.net', ...(opts.headers || {}) };
  reqStream.socket = { encrypted: true, remoteAddress: '127.0.0.1' };
  if (opts.body) reqStream.end(opts.body);
  else reqStream.end();

  return await new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const resHeaders: Record<string, any> = {};
    const resObj: any = new PassThrough();
    resObj.statusCode = 200;
    resObj.setHeader = (k: string, v: any) => {
      resHeaders[k.toLowerCase()] = v;
    };
    resObj.getHeader = (k: string) => resHeaders[k.toLowerCase()];
    resObj.getHeaders = () => resHeaders;
    resObj.hasHeader = (k: string) => k.toLowerCase() in resHeaders;
    resObj.removeHeader = (k: string) => {
      delete resHeaders[k.toLowerCase()];
    };
    resObj.writeHead = (status: number, hdrs?: Record<string, any>) => {
      resObj.statusCode = status;
      if (hdrs && typeof hdrs === 'object') {
        for (const [k, v] of Object.entries(hdrs)) {
          resHeaders[k.toLowerCase()] = v;
        }
      }
      return resObj;
    };
    resObj.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    resObj.on('finish', () => {
      resolve({
        status: resObj.statusCode,
        headers: resHeaders,
        body: Buffer.concat(chunks).toString('utf8')
      });
    });
    resObj.on('error', reject);

    try {
      handler(reqStream, resObj);
    } catch (err) {
      reject(err);
    }
  });
}

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}`);
    console.error(`  ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  const generatedRoutes = collectGeneratedHtmlRoutes(DIST_CLIENT);

  await runTest('1. Las 5 páginas nuevas se generan en dist/client/<slug>/index.html', () => {
    for (const { slug } of FIVE_PAGES_BASELINE) {
      const p = path.join(DIST_CLIENT, slug, 'index.html');
      assert.ok(fs.existsSync(p), `Falta página prerenderizada: ${p}`);
    }
  });

  await runTest('2. SEO exacto: las 5 páginas tienen su <title> y canonical con barra final (incluyendo /nosotros/, /hazte-partner/ y nuevo título de /soluciones-pyme/)', () => {
    for (const { slug, title } of FIVE_PAGES_BASELINE) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, slug, 'index.html'), 'utf8');
      const m = html.match(/<title>([^<]+)<\/title>/i);
      assert.ok(m, `Falta <title> en /${slug}/`);
      assert.equal(decodeHtmlEntities(m[1]).trim(), title, `Title incorrecto en /${slug}/`);

      const expectedCanonical = `https://telvy.net/${slug}/`;
      assert.ok(
        html.includes(`<link rel="canonical" href="${expectedCanonical}">`),
        `Canonical incorrecto en /${slug}/ (esperado ${expectedCanonical})`
      );
    }
  });

  await runTest('3. TÍTULOS ÚNICOS: ningún <title> se repite entre todas las páginas generadas en dist/client/', () => {
    assert.ok(generatedRoutes.length >= 128, `Se esperaban >=128 páginas HTML generadas, hay ${generatedRoutes.length}`);
    const seen = new Map<string, string[]>();
    for (const route of generatedRoutes) {
      const htmlPath = path.join(DIST_CLIENT, route, 'index.html');
      const html = fs.readFileSync(htmlPath, 'utf8');
      const m = html.match(/<title>([^<]+)<\/title>/i);
      assert.ok(m, `Falta <title> en ${route}`);
      const title = decodeHtmlEntities(m[1]).trim();
      const arr = seen.get(title) || [];
      arr.push(route);
      seen.set(title, arr);
    }
    const duplicates = [...seen.entries()].filter(([, routes]) => routes.length > 1);
    assert.equal(
      duplicates.length,
      0,
      `Títulos duplicados encontrados: ${duplicates.map(([t, r]) => `"${t}" -> [${r.join(', ')}]`).join(' ; ')}`
    );
  });

  await runTest('4. NINGÚN FORMULARIO: cero <form> en TODAS las 128 páginas generadas (ni en <main> ni en <footer>)', () => {
    for (const route of generatedRoutes) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, route, 'index.html'), 'utf8');
      assert.ok(!/<form[\s>]/i.test(html), `Se encontró etiqueta <form> en ${route}`);
    }
    const pymeHtml = fs.readFileSync(path.join(DIST_CLIENT, 'soluciones-pyme', 'index.html'), 'utf8');
    assert.ok(pymeHtml.includes('Empieza Hoy Mismo'), 'Falta encabezado "Empieza Hoy Mismo" en /soluciones-pyme/');
    const partnerHtml = fs.readFileSync(path.join(DIST_CLIENT, 'hazte-partner', 'index.html'), 'utf8');
    assert.ok(partnerHtml.includes('Únete al Programa de Partners'), 'Falta encabezado en /hazte-partner/');
  });

  await runTest('4b. GUARDIA NUEVA: ningún enlace interno /telefonia/* en las 128 páginas apunta a uno de los 6 alias 301 (y barrido de loscabos en app/src/)', () => {
    const aliasSet = new Set(Object.keys(SIX_CITY_ALIASES));
    for (const route of generatedRoutes) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, route, 'index.html'), 'utf8');
      for (const m of html.matchAll(/href="(?:https:\/\/telvy\.net)?\/telefonia\/([a-z0-9-]+)\/?"/gi)) {
        const slug = m[1].toLowerCase();
        assert.ok(
          !aliasSet.has(slug),
          `Enlace interno en ${route} apunta al alias 301 /telefonia/${slug}/`
        );
      }
    }
    // Barrido de 'loscabos' en todo app/src/: sólo debe aparecer en app/src/middleware.ts
    const srcDir = path.join(APP_DIR, 'src');
    const badFiles: string[] = [];
    const walk = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) walk(full);
        else {
          const content = fs.readFileSync(full, 'utf8');
          if (/loscabos/i.test(content)) {
            const rel = path.relative(APP_DIR, full);
            if (rel !== path.join('src', 'middleware.ts')) badFiles.push(rel);
          }
        }
      }
    };
    walk(srcDir);
    assert.deepEqual(
      badFiles,
      [],
      `Apariciones indebidas de 'loscabos' fuera de src/middleware.ts: ${badFiles.join(', ')}`
    );
  });

  await runTest('5. Las imágenes copiadas existen en dist/client/images/', () => {
    for (const img of COPIED_IMAGES) {
      const p = path.join(DIST_CLIENT, 'images', img);
      assert.ok(fs.existsSync(p), `Falta imagen en dist: ${p}`);
    }
  });

  await runTest('6. Look Vetric: cero design_system.css, cero #00F0FF sólido, cero text-cyan, cero --ardo-* en las 5 páginas y en CSS', () => {
    for (const { slug } of FIVE_PAGES_BASELINE) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, slug, 'index.html'), 'utf8');
      assert.ok(!html.includes('design_system.css'), `design_system.css encontrado en /${slug}/`);
      assert.ok(!/#00f0ff(?![0-9a-f])/i.test(html), `#00F0FF sólido encontrado en /${slug}/`);
      assert.ok(!html.includes('text-cyan'), `text-cyan encontrado en /${slug}/`);
      assert.ok(!html.includes('--ardo-'), `--ardo- encontrado en /${slug}/`);
    }
    const astroCssDir = path.join(DIST_CLIENT, '_astro');
    const cssFiles = fs.readdirSync(astroCssDir).filter((f) => f.endsWith('.css'));
    const allCss = cssFiles.map((f) => fs.readFileSync(path.join(astroCssDir, f), 'utf8')).join('\n');
    assert.ok(allCss.includes('--color-midnight-ink'), 'Falta variable Vetric --color-midnight-ink');
    assert.ok(allCss.includes('--color-purple-accent'), 'Falta variable Vetric --color-purple-accent');
    assert.ok(!/#00f0ff(?![0-9a-f])/i.test(allCss), '#00F0FF sólido encontrado en el bundle CSS');
  });

  await runTest('7. GUARDIA NEGATIVA: ninguna URL canónica o interna de las 5 páginas termina sin barra final', () => {
    const slugsGroup = FIVE_PAGES_BASELINE.map((p) => p.slug).join('|');
    const noSlashRe = new RegExp(`(?:https:\\/\\/telvy\\.net)?\\/(?:${slugsGroup})(?=["'<\\s},])`, 'g');
    for (const { slug } of FIVE_PAGES_BASELINE) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, slug, 'index.html'), 'utf8');
      const bad = html.match(noSlashRe);
      assert.equal(bad, null, `URL sin barra final en /${slug}/: ${bad ? bad.slice(0, 5).join(', ') : ''}`);
    }
  });

  // Pruebas HTTP en vivo contra dist/server/entry.mjs
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  process.env.SUPABASE_ANON_KEY ||= 'dummy-anon-key-for-local-test';
  process.env.SENTINEL_INTEGRACION_KEY ||= 'dummy-sentinel-key-for-local-test';
  const entryMod = await import(pathToFileURL(DIST_SERVER_ENTRY).href);
  const handler = entryMod.handler as (req: any, res: any) => void;

  await runTest('8. Runtime HTTP: las 5 páginas nuevas responden 200', async () => {
    for (const { slug } of FIVE_PAGES_BASELINE) {
      const res = await invokeAstroHandler(handler, { url: `/${slug}/` });
      assert.equal(res.status, 200, `GET /${slug}/ devolvió ${res.status}`);
    }
  });

  await runTest('9. EL SITEMAP COMPLETO: coincide 1 a 1 con las páginas generadas, ninguna da 404 y los 6 alias NO aparecen', async () => {
    const sitemapHtml = fs.readFileSync(path.join(DIST_CLIENT, 'sitemap', 'index.html'), 'utf8');
    const sitemapUrls = [
      ...new Set([...sitemapHtml.matchAll(/data-sitemap-url="([^"]+)"/g)].map((m) => m[1]))
    ].sort();

    const expectedPublicRoutes = [...new Set([...generatedRoutes, '/'])].sort();
    assert.equal(
      sitemapUrls.length,
      expectedPublicRoutes.length,
      `Sitemap lista ${sitemapUrls.length} URLs pero dist/client tiene ${expectedPublicRoutes.length} páginas generadas`
    );
    assert.deepEqual(sitemapUrls, expectedPublicRoutes, 'El conjunto de URLs del sitemap difiere de las páginas generadas');

    for (const alias of Object.keys(SIX_CITY_ALIASES)) {
      assert.ok(
        !sitemapUrls.includes(`/telefonia/${alias}/`),
        `El alias 301 /telefonia/${alias}/ NO debe aparecer en el sitemap`
      );
    }

    for (const url of sitemapUrls) {
      assert.ok(url.endsWith('/'), `URL del sitemap sin barra final: ${url}`);
      const res = await invokeAstroHandler(handler, { url });
      assert.equal(res.status, 200, `URL del sitemap ${url} devolvió ${res.status} (no 200)`);
    }
  });

  await runTest('10. GUARDIA ANTI-301: POST /api/interno/limpiar-cuenta sigue en 401, nunca 301', async () => {
    const res = await invokeAstroHandler(handler, { method: 'POST', url: '/api/interno/limpiar-cuenta' });
    assert.equal(res.status, 401, `POST /api/interno/limpiar-cuenta devolvió ${res.status}`);
  });

  await runTest('11. GUARDIA DE REGRESIÓN: las 111 páginas ya migradas siguen en 200 y los 6 alias de ciudad en 301', async () => {
    for (const route of SEVENTEEN_PREVIOUS_ROUTES) {
      const res = await invokeAstroHandler(handler, { url: route });
      assert.equal(res.status, 200, `Regresión: GET ${route} devolvió ${res.status}`);
    }
    const cityMap = JSON.parse(fs.readFileSync(CITIES_FIXTURE_PATH, 'utf8')) as Record<string, string>;
    const citySlugs = Object.keys(cityMap);
    assert.equal(citySlugs.length, 94);
    for (const slug of citySlugs) {
      const res = await invokeAstroHandler(handler, { url: `/telefonia/${slug}/` });
      assert.equal(res.status, 200, `Regresión ciudad: GET /telefonia/${slug}/ devolvió ${res.status}`);
    }
    for (const [alias, target] of Object.entries(SIX_CITY_ALIASES)) {
      const res = await invokeAstroHandler(handler, { url: `/telefonia/${alias}/` });
      assert.equal(res.status, 301, `Regresión alias: GET /telefonia/${alias}/ devolvió ${res.status}`);
      assert.equal(res.headers.location, `/telefonia/${target}/`);
    }
  });

  await runTest('12. GUARDIA DE AISLAMIENTO CSS: ni el sitemap ni ninguna página de marketing cargan estilos del panel (--color-bone / body justify-content:center)', async () => {
    const cssCache = new Map<string, string>();
    const readCss = (href: string): string => {
      let css = cssCache.get(href);
      if (css === undefined) {
        const cssPath = path.join(DIST_CLIENT, href.replace(/^\//, ''));
        assert.ok(fs.existsSync(cssPath), `Hoja de estilos referenciada no existe en dist/client: ${href}`);
        css = fs.readFileSync(cssPath, 'utf8');
        cssCache.set(href, css);
      }
      return css;
    };

    const leaks: string[] = [];
    const checkHtmlStyles = (routeLabel: string, html: string) => {
      const hrefs = [...html.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']([^"']+)["']/gi)]
        .map((m) => m[1])
        .filter((h) => h.startsWith('/'));
      for (const href of hrefs) {
        const css = readCss(href);
        if (css.includes('--color-bone')) {
          leaks.push(`${routeLabel} -> ${href} contiene --color-bone (CSS del área de cliente)`);
        }
        if (/(?:^|[},])[^}]*\bbody\b[^{]*\{[^}]*justify-content\s*:\s*center/i.test(css)) {
          leaks.push(`${routeLabel} -> ${href} contiene body { justify-content: center } (CSS del panel)`);
        }
      }
    };

    // Todas las páginas prerenderizadas de marketing (incluido /sitemap/)
    for (const route of generatedRoutes) {
      const htmlPath = path.join(DIST_CLIENT, route.replace(/^\//, ''), 'index.html');
      checkHtmlStyles(route, fs.readFileSync(htmlPath, 'utf8'));
    }

    // Y la home servida en / (vía rewrite a /inicio/)
    const homeRes = await invokeAstroHandler(handler, { url: '/' });
    assert.equal(homeRes.status, 200, `GET / devolvió ${homeRes.status}`);
    checkHtmlStyles('/', homeRes.body);

    assert.equal(
      leaks.length,
      0,
      `Fuga de CSS del área de cliente detectada en marketing (${leaks.length}):\n  - ${leaks.slice(0, 10).join('\n  - ')}`
    );
  });

  console.log(`\nResumen Bloque 5 institucionales: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
