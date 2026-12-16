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

interface PageBaseline {
  slug: string;
  title: string;
  description: string;
}

const SIX_PAGES_BASELINE: PageBaseline[] = [
  {
    slug: 'aviso-de-privacidad',
    title: 'Aviso de Privacidad | Telvy',
    description: 'Aviso de Privacidad de Telvy.'
  },
  {
    slug: 'tyc',
    title: 'Términos y Condiciones | Telvy',
    description: 'Términos y Condiciones de Telvy.'
  },
  {
    slug: 'politica-de-uso-justo',
    title: 'Política de Uso Justo (PUJ) | Telvy',
    description: 'Política de Uso Justo para Servicios de Telecomunicaciones de Telvy.'
  },
  {
    slug: 'colaboracion-con-la-justicia',
    title: 'Colaboración con la Justicia | Telvy',
    description: 'Información sobre la colaboración con la justicia de Telvy.'
  },
  {
    slug: 'responsabilidad-social',
    title: 'Responsabilidad Social | Telvy',
    description:
      'En Telvy creemos en construir un futuro mejor. Apoyamos a Ayuda en Acción México apadrinando niños para que tengan alimentación, educación y un futuro digno.'
  },
  {
    slug: 'soporte-tecnico',
    title: 'Soporte Técnico | Telvy',
    description: 'Centro de Soporte Técnico de Telvy.'
  }
];

// Conteos exactos extraídos de las 4 páginas en vivo en https://telvy.net/
const LIVE_FIDELITY_BASELINE: Record<
  string,
  { p: number; headings: number; lists: number; li: number; table: number; mustContain: string }
> = {
  'aviso-de-privacidad': {
    p: 21,
    headings: 8,
    lists: 4,
    li: 30,
    table: 0,
    mustContain: 'Ley Federal de Protección de Datos Personales'
  },
  tyc: {
    p: 140,
    headings: 5,
    lists: 2,
    li: 27,
    table: 0,
    mustContain: 'RESPONSABILIDAD ESTRICTA'
  },
  'politica-de-uso-justo': {
    p: 7,
    headings: 5,
    lists: 2,
    li: 7,
    table: 0,
    mustContain: '1. Propósito de la Política'
  },
  'colaboracion-con-la-justicia': {
    p: 12,
    headings: 5,
    lists: 0,
    li: 0,
    table: 0,
    mustContain: 'Colaboración con la Justicia'
  }
};

const ELEVEN_MARKETING_ROUTES = [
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
  '/conectividad-global/'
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

function extractLegalBody(html: string, slug: string): string {
  const m = html.match(/<!--LEGAL_BODY_START-->([\s\S]*?)<!--LEGAL_BODY_END-->/);
  assert.ok(m, `Falta delimitador LEGAL_BODY en /${slug}/`);
  return m[1];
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
  await runTest('1. Las 6 páginas se generan en dist/client/<slug>/index.html', () => {
    for (const { slug } of SIX_PAGES_BASELINE) {
      const p = path.join(DIST_CLIENT, slug, 'index.html');
      assert.ok(fs.existsSync(p), `Falta página prerenderizada: ${p}`);
    }
  });

  await runTest('2. SEO exacto: las 6 páginas coinciden en <title>, meta description y canonical con barra final', () => {
    for (const { slug, title, description } of SIX_PAGES_BASELINE) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, slug, 'index.html'), 'utf8');
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      assert.ok(titleMatch, `Falta <title> en /${slug}/`);
      assert.equal(decodeHtmlEntities(titleMatch[1]).trim(), title, `Title incorrecto en /${slug}/`);

      const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
      assert.ok(descMatch, `Falta meta description en /${slug}/`);
      assert.equal(decodeHtmlEntities(descMatch[1]).trim(), description, `Description incorrecta en /${slug}/`);

      const expectedCanonical = `https://telvy.net/${slug}/`;
      assert.ok(
        html.includes(`<link rel="canonical" href="${expectedCanonical}">`),
        `Canonical incorrecto en /${slug}/ (esperado ${expectedCanonical})`
      );
    }
  });

  await runTest('3. FIDELIDAD DEL CONTENIDO: las 4 legales horneadas coinciden exactamente en párrafos, encabezados y listas con la página en vivo', () => {
    for (const [slug, expected] of Object.entries(LIVE_FIDELITY_BASELINE)) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, slug, 'index.html'), 'utf8');
      const body = extractLegalBody(html, slug);
      const pCount = (body.match(/<p[\s>]/gi) || []).length;
      const hCount = (body.match(/<h[1-6][\s>]/gi) || []).length;
      const listCount = (body.match(/<(?:ul|ol)[\s>]/gi) || []).length;
      const liCount = (body.match(/<li[\s>]/gi) || []).length;
      const tableCount = (body.match(/<table[\s>]/gi) || []).length;

      assert.equal(pCount, expected.p, `/${slug}/: p=${pCount} !== esperado ${expected.p}`);
      assert.equal(hCount, expected.headings, `/${slug}/: headings=${hCount} !== esperado ${expected.headings}`);
      assert.equal(listCount, expected.lists, `/${slug}/: ul/ol=${listCount} !== esperado ${expected.lists}`);
      assert.equal(liCount, expected.li, `/${slug}/: li=${liCount} !== esperado ${expected.li}`);
      assert.equal(tableCount, expected.table, `/${slug}/: table=${tableCount} !== esperado ${expected.table}`);
      assert.ok(
        body.replace(/\s+/g, ' ').includes(expected.mustContain),
        `/${slug}/: falta texto clave "${expected.mustContain}"`
      );
    }
  });

  await runTest('4. Responsabilidad Social y Soporte Técnico conservan imágenes, enlaces e iframe de tickets', () => {
    const imgPath = path.join(APP_DIR, 'public', 'images', 'responsabilidad-social.jpg');
    assert.ok(fs.existsSync(imgPath), `Falta imagen local ${imgPath}`);

    const rsHtml = fs.readFileSync(path.join(DIST_CLIENT, 'responsabilidad-social', 'index.html'), 'utf8');
    assert.ok(rsHtml.includes('/images/responsabilidad-social.jpg'), 'Falta imagen local en /responsabilidad-social/');
    assert.ok(
      rsHtml.includes('https://ayudaenaccion.org.mx/uploads/2022/09/LOGO_AEA-1.png'),
      'Falta logo externo de Ayuda en Acción'
    );

    const stHtml = fs.readFileSync(path.join(DIST_CLIENT, 'soporte-tecnico', 'index.html'), 'utf8');
    assert.ok(stHtml.includes('tel:4429803200'), 'Falta enlace telefónico en /soporte-tecnico/');
    assert.ok(stHtml.includes('mailto:soporte@telvy.net'), 'Falta correo de soporte en /soporte-tecnico/');
    assert.ok(stHtml.includes('https://wa.me/524429803200'), 'Falta enlace WhatsApp en /soporte-tecnico/');
    assert.ok(stHtml.includes('https://aoi.telvy.net/forms/ticket'), 'Falta iframe de tickets en /soporte-tecnico/');
  });

  await runTest('5. Look Vetric: cero design_system.css, cero #00F0FF sólido, cero text-cyan, cero --ardo-* en las 6 páginas y en CSS', () => {
    for (const { slug } of SIX_PAGES_BASELINE) {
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

  await runTest('6. GUARDIA NEGATIVA: ninguna URL canónica o interna de las 6 páginas termina sin barra final', () => {
    const slugsGroup = SIX_PAGES_BASELINE.map((p) => p.slug).join('|');
    const noSlashRe = new RegExp(`(?:https:\\/\\/telvy\\.net)?\\/(?:${slugsGroup})(?=["'<\\s},])`, 'g');
    for (const { slug } of SIX_PAGES_BASELINE) {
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

  await runTest('7. Runtime HTTP: las 6 páginas legales e institucionales responden 200', async () => {
    for (const { slug } of SIX_PAGES_BASELINE) {
      const res = await invokeAstroHandler(handler, { url: `/${slug}/` });
      assert.equal(res.status, 200, `GET /${slug}/ devolvió ${res.status}`);
    }
  });

  await runTest('8. GUARDIA ANTI-301: POST /api/interno/limpiar-cuenta sigue en 401, nunca 301', async () => {
    const res = await invokeAstroHandler(handler, { method: 'POST', url: '/api/interno/limpiar-cuenta' });
    assert.equal(res.status, 401, `POST /api/interno/limpiar-cuenta devolvió ${res.status}`);
  });

  await runTest('9. GUARDIA DE REGRESIÓN: las 105 páginas ya migradas siguen en 200 y los 6 alias de ciudad en 301', async () => {
    for (const route of ELEVEN_MARKETING_ROUTES) {
      const res = await invokeAstroHandler(handler, { url: route });
      assert.equal(res.status, 200, `Regresión: GET ${route} devolvió ${res.status}`);
    }
    const cityMap = JSON.parse(fs.readFileSync(CITIES_FIXTURE_PATH, 'utf8')) as Record<string, string>;
    const citySlugs = Object.keys(cityMap);
    assert.equal(citySlugs.length, 94, 'El fixture de ciudades debe tener 94 slugs');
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

  await runTest('10. GUARDIA DE ANCHO LEGAL: .legal-prose-card ocupa >= 65% a 1440px (sin 78ch) y no desborda a 390px en las 4 legales', () => {
    const astroCssDir = path.join(DIST_CLIENT, '_astro');
    const legalSlugs = Object.keys(LIVE_FIDELITY_BASELINE);
    assert.equal(legalSlugs.length, 4, 'Deben comprobarse las 4 páginas legales');

    for (const slug of legalSlugs) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, slug, 'index.html'), 'utf8');
      assert.ok(html.includes('class="legal-prose-card"'), `Falta .legal-prose-card en /${slug}/`);

      const cssHrefs = [...html.matchAll(/<link[^>]+rel=["']stylesheet["'][^>]+href=["'](\/[^"']+)["']/gi)].map((m) => m[1]);
      const inlineCss = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
      const pageCss = [
        ...cssHrefs.map((h) => fs.readFileSync(path.join(DIST_CLIENT, h.replace(/^\//, '')), 'utf8')),
        ...inlineCss
      ].join('\n');

      const cardRuleMatch = pageCss.match(/\.legal-prose-card(?:\[data-astro-cid-[^\]]+\])?\{([^}]+)\}/);
      assert.ok(cardRuleMatch, `No se encontró regla .legal-prose-card en el CSS de /${slug}/`);
      const ruleBody = cardRuleMatch[1];

      assert.ok(!/max-width\s*:\s*\d+ch/i.test(ruleBody), `/${slug}/ sigue encasillado con max-width en ch: ${ruleBody}`);
      const maxWMatch = ruleBody.match(/max-width\s*:\s*(\d+(?:\.\d+)?)px/i);
      assert.ok(maxWMatch, `/${slug}/ debe definir max-width en px para .legal-prose-card`);
      const maxWidthPx = Number(maxWMatch[1]);

      // En 1440px, .container (max-width: 1240px, padding 24px c/u) ofrece 1192px útiles
      const widthAt1440 = Math.min(1192, maxWidthPx);
      const ratioAt1440 = widthAt1440 / 1440;
      assert.ok(
        ratioAt1440 >= 0.65,
        `/${slug}/: ancho a 1440px es ${widthAt1440}px (${(ratioAt1440 * 100).toFixed(1)}%), debe ser >= 65%`
      );

      // En 390px, .container (padding 24px c/u) ofrece 342px útiles; no debe haber width fijo en px que desborde
      assert.ok(!/(?:^|;)\s*width\s*:\s*\d+px/i.test(ruleBody), `/${slug}/ tiene width fijo en px que desbordaría a 390px`);
      assert.ok(!/(?:^|;)\s*min-width\s*:\s*(?:[4-9]\d\d|\d{4,})px/i.test(ruleBody), `/${slug}/ tiene min-width que desbordaría a 390px`);
    }
  });

  console.log(`\nResumen Bloque 4 legales e institucionales: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
