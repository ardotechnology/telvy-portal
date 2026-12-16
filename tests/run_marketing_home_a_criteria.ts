import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(REPO_ROOT, 'app');
const DIST_CLIENT = path.join(APP_DIR, 'dist', 'client');
const DIST_SERVER_ENTRY = path.join(APP_DIR, 'dist', 'server', 'entry.mjs');

const HOME_TITLE = 'Telvy — Carrier de Telefonía VoIP Empresarial y Conmutadores Cloud';
const HOME_CANONICAL = 'https://telvy.net/';

const SIX_CITY_ALIASES = new Set([
  'lapaz',
  'juarez',
  'guadalupe-victoria-durango',
  'sma',
  'vallarta',
  'loscabos'
]);

const PORTAL_PRIVATE_ROUTES = [
  '/cuenta',
  '/cuenta/',
  '/login',
  '/login/',
  '/recuperar',
  '/recuperar/',
  '/restablecer',
  '/restablecer/',
  '/cuenta-no-vinculada',
  '/alta-confirmada',
  '/verificacion-identidad',
  '/inicio/'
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
  opts: { method?: string; url: string; host?: string; headers?: Record<string, string>; body?: string }
): Promise<{ status: number; headers: Record<string, any>; body: string }> {
  const reqStream: any = new PassThrough();
  reqStream.method = opts.method || 'GET';
  reqStream.url = opts.url;
  reqStream.headers = { host: opts.host || 'telvy.net', ...(opts.headers || {}) };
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

  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  process.env.SUPABASE_ANON_KEY ||= 'dummy-anon-key-for-local-test';
  process.env.SENTINEL_INTEGRACION_KEY ||= 'dummy-sentinel-key-for-local-test';
  const entryMod = await import(pathToFileURL(DIST_SERVER_ENTRY).href);
  const handler = entryMod.handler as (req: any, res: any) => void;

  const resHome = await invokeAstroHandler(handler, { url: '/', host: 'telvy.net' });
  const homeHtml = resHome.body;

  await runTest('1. Runtime HTTP: GET / en telvy.net -> 200 con title y canonical https://telvy.net/; GET /inicio/ -> 301 a /', async () => {
    assert.equal(resHome.status, 200, `GET / en telvy.net devolvió ${resHome.status}`);
    const tm = homeHtml.match(/<title>([^<]+)<\/title>/i);
    assert.ok(tm, 'Falta <title> en GET /');
    assert.equal(decodeHtmlEntities(tm[1]).trim(), HOME_TITLE);
    assert.ok(homeHtml.includes(`<link rel="canonical" href="${HOME_CANONICAL}">`), 'Canonical debe ser https://telvy.net/');

    const resInicio = await invokeAstroHandler(handler, { url: '/inicio/', host: 'telvy.net' });
    assert.equal(resInicio.status, 301, `GET /inicio/ devolvió ${resInicio.status}, se esperaba 301`);
    assert.equal(resInicio.headers.location, '/', `GET /inicio/ redirigió a ${resInicio.headers.location}, se esperaba /`);
  });

  await runTest('2. Enlaces de sesión: botón Login apunta a https://portal.telvy.net/ y cero href relativos a /dashboard, /login, /registro o /register en marketing (134 páginas)', () => {
    assert.equal(generatedRoutes.length, 133, `Se esperaban 133 páginas prerenderizadas, hay ${generatedRoutes.length}`);
    const pagesToCheck: Array<{ route: string; html: string }> = [
      { route: '/', html: homeHtml },
      ...generatedRoutes.map((route) => ({
        route,
        html: fs.readFileSync(path.join(DIST_CLIENT, route, 'index.html'), 'utf8')
      }))
    ];
    for (const { route, html } of pagesToCheck) {
      assert.ok(
        html.includes('href="https://portal.telvy.net/"'),
        `El botón Login de ${route} debe apuntar a https://portal.telvy.net/`
      );
      const badRel = html.match(/href=["']\/(?:dashboard|login|registro|register)(?:[/"'?#]|$)/gi);
      assert.equal(
        badRel,
        null,
        `Enlace de sesión relativo encontrado en ${route}: ${badRel ? badRel.join(', ') : ''}`
      );
    }
  });

  await runTest('3. Las 5 secciones estáticas (hero, promociones, servicios, precios, compania), 3 tarjetas de precio horneadas, y CERO modales legacy de prospecto', () => {
    const ids = ['hero', 'promociones', 'servicios', 'precios', 'compania'];
    let lastPos = -1;
    for (const id of ids) {
      const pos = homeHtml.indexOf(`id="${id}"`);
      assert.ok(pos > lastPos, `Sección id="${id}" faltante o fuera de orden`);
      lastPos = pos;
    }
    for (const forbidden of ['id="onboarding-modal"', 'id="lead-modal"', 'id="prospectModal"']) {
      assert.ok(!homeHtml.includes(forbidden), `Modal legacy encontrado en el HTML: ${forbidden}`);
    }
    assert.ok(
      homeHtml.includes('id="hero-search-form"'),
      'El hero debe contener el buscador real #hero-search-form (HOME-B)'
    );
    const pricingSec = (homeHtml.match(/<section[^>]*id="precios"[^>]*>[\s\S]*?<\/section>/i) || [])[0] || '';
    const cards = [...pricingSec.matchAll(/<div[^>]*class="pricing-card(?:\s[^"]*)?"[^>]*>/gi)];
    assert.equal(cards.length, 3, `Se esperaban 3 tarjetas .pricing-card horneadas, hay ${cards.length}`);
    for (const planName of ['Telvy Solo 100', 'Telvy Team 500', 'Telvy TBX']) {
      assert.ok(pricingSec.includes(planName), `Falta plan horneado "${planName}" en #precios`);
    }
  });

  await runTest('4. Peso e imágenes WebP: desk.webp y coworking-hero.webp comprimidos y video con preload no bloqueante', () => {
    const deskWebp = path.join(DIST_CLIENT, 'images', 'desk.webp');
    const cowWebp = path.join(DIST_CLIENT, 'images', 'coworking-hero.webp');
    assert.ok(fs.existsSync(deskWebp), 'Falta dist/client/images/desk.webp');
    assert.ok(fs.existsSync(cowWebp), 'Falta dist/client/images/coworking-hero.webp');
    assert.ok(fs.statSync(deskWebp).size < 100_000, 'desk.webp debe pesar < 100 KB');
    assert.ok(fs.statSync(cowWebp).size < 300_000, 'coworking-hero.webp debe pesar < 300 KB');

    assert.ok(homeHtml.includes('poster="/images/desk.webp"'), 'El video del hero debe usar poster="/images/desk.webp"');
    assert.ok(
      /preload="(?:metadata|none)"/i.test(homeHtml),
      'El video del hero debe tener preload="metadata" o preload="none"'
    );
    const astroCssDir = path.join(DIST_CLIENT, '_astro');
    const allCss = fs
      .readdirSync(astroCssDir)
      .filter((f) => f.endsWith('.css'))
      .map((f) => fs.readFileSync(path.join(astroCssDir, f), 'utf8'))
      .join('\n');
    assert.ok(allCss.includes('/images/coworking-hero.webp'), 'El CSS de /centros/ debe usar coworking-hero.webp');
  });

  await runTest('5. Guardias globales: 134 títulos únicos, 0 <form> en las 133 páginas secundarias (y sin <form> sin destino en /) y 0 enlaces a alias 301', () => {
    const seen = new Map<string, string[]>();
    const pagesToCheck: Array<{ route: string; html: string }> = [
      { route: '/', html: homeHtml },
      ...generatedRoutes.map((route) => ({
        route,
        html: fs.readFileSync(path.join(DIST_CLIENT, route, 'index.html'), 'utf8')
      }))
    ];
    for (const { route, html } of pagesToCheck) {
      if (route !== '/') {
        assert.ok(!/<form[\s>]/i.test(html), `Se encontró <form> en ${route}`);
      } else {
        for (const fm of html.matchAll(/<form\b([^>]*)>/gi)) {
          assert.ok(
            /action="(\/api\/publico\/alta|#onboarding-screen)"/i.test(fm[1]),
            `Formulario sin destino real en /: <form${fm[1]}>`
          );
        }
      }
      for (const m of html.matchAll(/href="(?:https:\/\/telvy\.net)?\/telefonia\/([a-z0-9-]+)\/?"/gi)) {
        assert.ok(!SIX_CITY_ALIASES.has(m[1].toLowerCase()), `Alias 301 encontrado en ${route}: /telefonia/${m[1]}/`);
      }
      const tm = html.match(/<title>([^<]+)<\/title>/i);
      assert.ok(tm, `Falta <title> en ${route}`);
      const title = decodeHtmlEntities(tm[1]).trim();
      const arr = seen.get(title) || [];
      arr.push(route);
      seen.set(title, arr);
    }
    const dups = [...seen.entries()].filter(([, r]) => r.length > 1);
    assert.equal(dups.length, 0, `Títulos duplicados: ${JSON.stringify(dups)}`);
  });

  await runTest('6. Sitemap lista "/" (no "/inicio/") y ninguna ruta del área de cliente', () => {
    const sitemapHtml = fs.readFileSync(path.join(DIST_CLIENT, 'sitemap', 'index.html'), 'utf8');
    const sitemapUrls = [
      ...new Set([...sitemapHtml.matchAll(/data-sitemap-url="([^"]+)"/g)].map((m) => m[1]))
    ].sort();
    assert.equal(sitemapUrls.length, 134, `Sitemap lista ${sitemapUrls.length} URLs, se esperaban 134`);
    assert.ok(sitemapUrls.includes('/'), 'El sitemap debe listar "/"');
    for (const priv of PORTAL_PRIVATE_ROUTES) {
      assert.ok(!sitemapUrls.includes(priv), `El sitemap NO debe listar ${priv}`);
    }
  });

  await runTest('7. GUARDIA CRÍTICA ÁREA DE CLIENTE: GET / en portal.telvy.net y GET /cuenta/ sin sesión redirigen a /login (no sirven panel ni home)', async () => {
    const resPortalRoot = await invokeAstroHandler(handler, { url: '/', host: 'portal.telvy.net' });
    assert.equal(
      resPortalRoot.status,
      302,
      `GET / en portal.telvy.net sin sesión devolvió ${resPortalRoot.status}, se esperaba 302 a /login`
    );
    assert.equal(resPortalRoot.headers.location, '/login');

    const resCuenta = await invokeAstroHandler(handler, { url: '/cuenta/', host: 'portal.telvy.net' });
    assert.equal(resCuenta.status, 302, `GET /cuenta/ sin sesión devolvió ${resCuenta.status}, se esperaba 302`);
    assert.equal(resCuenta.headers.location, '/login');
  });

  await runTest('8. GUARDIA ANTI-301 y REGRESIÓN: POST /api/interno/limpiar-cuenta -> 401; 133 páginas previas -> 200', async () => {
    const resApi = await invokeAstroHandler(handler, { method: 'POST', url: '/api/interno/limpiar-cuenta' });
    assert.equal(resApi.status, 401, `POST /api/interno/limpiar-cuenta devolvió ${resApi.status}`);

    for (const route of generatedRoutes) {
      const res = await invokeAstroHandler(handler, { url: route, host: 'telvy.net' });
      assert.equal(res.status, 200, `Regresión: GET ${route} devolvió ${res.status}`);
    }
  });

  console.log(`\nResumen HOME-A: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
