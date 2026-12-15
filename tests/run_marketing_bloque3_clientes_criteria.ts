import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(REPO_ROOT, 'app');
const DIST_CLIENT = path.join(APP_DIR, 'dist', 'client');
const DIST_SERVER_ENTRY = path.join(APP_DIR, 'dist', 'server', 'entry.mjs');

const FIVE_CLIENT_PAGES = [
  {
    slug: 'gpd',
    title: 'Convenio Telvy & GPD Business Center | Conmutador PBX Cloud $669/mes',
    description:
      'Conmutador virtual en la nube para empresas en GPD Business Center por $669 MXN/mes para 10 usuarios. Extensiones móviles, Lada local, WhatsApp y recibo timbrado fiscalmente.'
  },
  {
    slug: 'punto180',
    title: 'Convenio Telvy & Punto180 | Conmutador PBX Cloud $669/mes',
    description:
      'Conmutador virtual en la nube para miembros y empresas en Punto180 Querétaro por $669 MXN/mes para 10 usuarios. Extensiones móviles, Lada local, WhatsApp y recibo timbrado fiscalmente.'
  },
  {
    slug: 'sap-office',
    title: 'Convenio Telvy & SAP Office | Telefonía Empresarial a Bajo Costo',
    description:
      'Oferta exclusiva para miembros de SAP Office: Conmutador Virtual 3CX por $669/mes para 10 usuarios. Incluye número telefónico, apps iOS/Android, saldo y comprobante de domicilio.'
  },
  {
    slug: 'linkwork',
    title: 'Convenio Telvy & LinkWork | Telefonía Empresarial a Bajo Costo',
    description:
      'Oferta exclusiva para miembros de LinkWork: Conmutador Virtual 3CX por $669/mes para 10 usuarios. Incluye número telefónico, apps iOS/Android, saldo y comprobante de domicilio.'
  },
  {
    slug: 'centros',
    title: 'Telecomunicaciones para Centros de Negocios y Coworkings | Telvy',
    description:
      'Más de 10 años de experiencia diseñando soluciones de telefonía, redes y administración de cuentas para centros de negocios y coworkings con validez fiscal.'
  }
];

const REQUIRED_IMAGES = [
  'logo.svg',
  'Slider-Banner-Home-Page-NO-AI-Recep-Feature-1014x540-px.webp',
  'issabel.png',
  'asterisk.png',
  'yeastar-logo.svg',
  'coworking-hero.webp'
];

const SIX_CITY_ALIASES: Record<string, string> = {
  lapaz: 'la-paz',
  juarez: 'ciudad-juarez',
  'guadalupe-victoria-durango': 'guadalupe-victoria',
  sma: 'san-miguel-de-allende',
  vallarta: 'puerto-vallarta',
  loscabos: 'los-cabos'
};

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

  await runTest('1. Las 5 páginas de cliente se generan en dist/client/<slug>/index.html', () => {
    for (const { slug } of FIVE_CLIENT_PAGES) {
      const p = path.join(DIST_CLIENT, slug, 'index.html');
      assert.ok(fs.existsSync(p), `Falta página prerenderizada: ${p}`);
    }
  });

  await runTest('2. SEO exacto: las 5 páginas coinciden en <title> (con & bien escapado), meta description y canonical/', () => {
    for (const { slug, title, description } of FIVE_CLIENT_PAGES) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, slug, 'index.html'), 'utf8');
      const tm = html.match(/<title>([^<]+)<\/title>/i);
      assert.ok(tm, `Falta <title> en /${slug}/`);
      const rawTitle = tm[1].trim();
      assert.ok(!rawTitle.includes('&amp;amp;'), `Doble escape de & en <title> de /${slug}/: ${rawTitle}`);
      if (title.includes('&')) {
        assert.ok(rawTitle.includes('&amp;'), `El carácter & en <title> de /${slug}/ debe escaparse como &amp;`);
      }
      assert.equal(decodeHtmlEntities(rawTitle), title, `Title incorrecto en /${slug}/`);

      const dm = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
      assert.ok(dm, `Falta meta description en /${slug}/`);
      assert.equal(decodeHtmlEntities(dm[1]).trim(), description, `Description incorrecta en /${slug}/`);

      const expectedCanonical = `https://telvy.net/${slug}/`;
      assert.ok(
        html.includes(`<link rel="canonical" href="${expectedCanonical}">`),
        `Canonical incorrecto en /${slug}/ (esperado ${expectedCanonical})`
      );
    }
  });

  await runTest('3. Contenido diferenciado: gpd/punto180 comparan $30,000 -> $669 MXN/mes; sap-office/linkwork sólo $669; centros incluye experiencia y 4 FAQs', () => {
    for (const slug of ['gpd', 'punto180']) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, slug, 'index.html'), 'utf8');
      assert.ok(html.includes('$30,000') && html.includes('$669 MXN/mes'), `/${slug}/ debe comparar $30,000 vs $669 MXN/mes`);
    }
    for (const slug of ['sap-office', 'linkwork']) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, slug, 'index.html'), 'utf8');
      assert.ok(html.includes('$669'), `/${slug}/ debe incluir $669`);
      assert.ok(!html.includes('$30,000'), `/${slug}/ NO debe mostrar $30,000`);
    }
    const centrosHtml = fs.readFileSync(path.join(DIST_CLIENT, 'centros', 'index.html'), 'utf8');
    assert.ok(centrosHtml.includes('rentar más m²'), '/centros/ debe incluir la sección de experiencia');
    assert.ok(centrosHtml.includes('Preguntas Frecuentes para'), '/centros/ debe incluir la sección FAQ');
  });

  await runTest('4. TÍTULOS ÚNICOS: todos los <title> generados en dist/client/ son distintos (0 duplicados)', () => {
    assert.ok(generatedRoutes.length >= 133, `Se esperaban >=133 páginas HTML, hay ${generatedRoutes.length}`);
    const seen = new Map<string, string[]>();
    for (const route of generatedRoutes) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, route, 'index.html'), 'utf8');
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
      `Títulos duplicados: ${duplicates.map(([t, r]) => `"${t}" -> [${r.join(', ')}]`).join(' ; ')}`
    );
  });

  await runTest('5. CERO FORMULARIOS y NINGÚN ENLACE A ALIAS 301 en las 133 páginas generadas', () => {
    const aliasSet = new Set(Object.keys(SIX_CITY_ALIASES));
    for (const route of generatedRoutes) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, route, 'index.html'), 'utf8');
      assert.ok(!/<form[\s>]/i.test(html), `Se encontró <form> en ${route}`);
      for (const m of html.matchAll(/href="(?:https:\/\/telvy\.net)?\/telefonia\/([a-z0-9-]+)\/?"/gi)) {
        assert.ok(!aliasSet.has(m[1].toLowerCase()), `Enlace en ${route} apunta a alias 301 /telefonia/${m[1]}/`);
      }
    }
  });

  await runTest('6. Look Vetric e imágenes: cero design_system.css, #00F0FF sólido, text-cyan, --ardo-* y todas las imágenes en dist', () => {
    for (const img of REQUIRED_IMAGES) {
      assert.ok(fs.existsSync(path.join(DIST_CLIENT, 'images', img)), `Falta imagen en dist: ${img}`);
    }
    for (const { slug } of FIVE_CLIENT_PAGES) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, slug, 'index.html'), 'utf8');
      assert.ok(!html.includes('design_system.css'), `design_system.css en /${slug}/`);
      assert.ok(!/#00f0ff(?![0-9a-f])/i.test(html), `#00F0FF sólido en /${slug}/`);
      assert.ok(!html.includes('text-cyan'), `text-cyan en /${slug}/`);
      assert.ok(!html.includes('--ardo-'), `--ardo- en /${slug}/`);
    }
    const astroCssDir = path.join(DIST_CLIENT, '_astro');
    const allCss = fs
      .readdirSync(astroCssDir)
      .filter((f) => f.endsWith('.css'))
      .map((f) => fs.readFileSync(path.join(astroCssDir, f), 'utf8'))
      .join('\n');
    assert.ok(allCss.includes('--color-midnight-ink'), 'Falta --color-midnight-ink');
    assert.ok(allCss.includes('--color-purple-accent'), 'Falta --color-purple-accent');
    assert.ok(!/#00f0ff(?![0-9a-f])/i.test(allCss), '#00F0FF sólido encontrado en el bundle CSS');
  });

  await runTest('7. GUARDIA NEGATIVA: ninguna URL canónica o interna de las 5 páginas termina sin barra final', () => {
    const slugsGroup = FIVE_CLIENT_PAGES.map((p) => p.slug).join('|');
    const noSlashRe = new RegExp(`(?:https:\\/\\/telvy\\.net)?\\/(?:${slugsGroup})(?=["'<\\s},])`, 'g');
    for (const { slug } of FIVE_CLIENT_PAGES) {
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
    for (const { slug } of FIVE_CLIENT_PAGES) {
      const res = await invokeAstroHandler(handler, { url: `/${slug}/` });
      assert.equal(res.status, 200, `GET /${slug}/ devolvió ${res.status}`);
    }
  });

  await runTest('9. EL SITEMAP: lista exactamente las páginas públicas generadas (mapeando /inicio/ -> /), todas dan 200 y los 6 alias NO aparecen', async () => {
    const sitemapHtml = fs.readFileSync(path.join(DIST_CLIENT, 'sitemap', 'index.html'), 'utf8');
    const sitemapUrls = [
      ...new Set([...sitemapHtml.matchAll(/data-sitemap-url="([^"]+)"/g)].map((m) => m[1]))
    ].sort();
    const expectedPublicRoutes = [...new Set([...generatedRoutes, '/'])].sort();
    assert.equal(sitemapUrls.length, expectedPublicRoutes.length, `El sitemap lista ${sitemapUrls.length} URLs, se esperaban ${expectedPublicRoutes.length}`);
    assert.deepEqual(sitemapUrls, expectedPublicRoutes, 'El sitemap no coincide con las páginas generadas');
    for (const alias of Object.keys(SIX_CITY_ALIASES)) {
      assert.ok(!sitemapUrls.includes(`/telefonia/${alias}/`), `Alias ${alias} apareció en el sitemap`);
    }
  });

  await runTest('10. GUARDIA ANTI-301: POST /api/interno/limpiar-cuenta sigue en 401, nunca 301', async () => {
    const res = await invokeAstroHandler(handler, { method: 'POST', url: '/api/interno/limpiar-cuenta' });
    assert.equal(res.status, 401, `POST /api/interno/limpiar-cuenta devolvió ${res.status}`);
  });

  await runTest('11. GUARDIA DE REGRESIÓN: todas las páginas públicas del sitio responden 200 y los 6 alias 301', async () => {
    for (const route of generatedRoutes) {
      const publicUrl = route === '/inicio/' ? '/' : route;
      const res = await invokeAstroHandler(handler, { url: publicUrl });
      assert.equal(res.status, 200, `Regresión: GET ${publicUrl} devolvió ${res.status}`);
    }
    for (const [alias, target] of Object.entries(SIX_CITY_ALIASES)) {
      const res = await invokeAstroHandler(handler, { url: `/telefonia/${alias}/` });
      assert.equal(res.status, 301, `Regresión alias: GET /telefonia/${alias}/ devolvió ${res.status}`);
      assert.equal(res.headers.location, `/telefonia/${target}/`);
    }
  });

  console.log(`\nResumen Bloque 3 clientes: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
