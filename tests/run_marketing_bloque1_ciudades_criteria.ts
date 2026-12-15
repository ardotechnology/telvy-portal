import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(REPO_ROOT, 'app');
const DIST_CLIENT = path.join(APP_DIR, 'dist', 'client');
const DIST_SERVER_ENTRY = path.join(APP_DIR, 'dist', 'server', 'entry.mjs');
const FIXTURE_PATH = path.join(import.meta.dirname, 'fixtures', 'telefonia_expected_titles.json');
const PHP_DEFINITIONS_PATH = path.resolve(REPO_ROOT, '..', 'telvy', 'seo', 'definitions.json');

const CITY_ALIASES: Record<string, string> = {
  lapaz: 'la-paz',
  juarez: 'ciudad-juarez',
  'guadalupe-victoria-durango': 'guadalupe-victoria',
  sma: 'san-miguel-de-allende',
  vallarta: 'puerto-vallarta',
  loscabos: 'los-cabos'
};

const CONTROL_TITLES: Record<string, string> = {
  acapulco: 'PBX Cloud en Acapulco | Conmutadores Virtuales Telvy',
  queretaro: 'PBX Cloud en Querétaro | Conmutadores Virtuales Telvy',
  cdmx: 'PBX Cloud para Corporativos y Pymes en CDMX | Telvy',
  monterrey: 'Telefonía Monterrey | Centralita virtual y PBX en la nube | Telvy',
  guadalajara: 'PBX Cloud en Guadalajara | Conmutadores Virtuales Telvy',
  'los-cabos': 'PBX Cloud para Turismo de Lujo en Los Cabos | Telvy'
};

const REGRESSION_ROUTES = [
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

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function loadSelfContainedExpectedTitles(): Record<string, string> {
  assert.ok(fs.existsSync(FIXTURE_PATH), `Falta fixture autocontenido de títulos: ${FIXTURE_PATH}`);
  const parsed = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8')) as Record<string, string>;
  assert.equal(Object.keys(parsed).length, 94, `El fixture debe contener exactamente 94 ciudades`);
  return parsed;
}

function readBuiltTitle(slug: string): string {
  const htmlPath = path.join(DIST_CLIENT, 'telefonia', slug, 'index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const m = html.match(/<title>([^<]+)<\/title>/i);
  assert.ok(m, `Falta <title> en /telefonia/${slug}/`);
  return decodeHtmlEntities(m[1]).trim();
}

function assertTitlesMatchExpected(
  expectedMap: Record<string, string>,
  getActualTitle: (slug: string) => string
): void {
  for (const [slug, expectedTitle] of Object.entries(expectedMap)) {
    const actualTitle = getActualTitle(slug);
    assert.ok(!actualTitle.includes('{{'), `Quedó placeholder sin sustituir en /telefonia/${slug}/: ${actualTitle}`);
    assert.equal(
      actualTitle,
      expectedTitle,
      `Título distinto en /telefonia/${slug}/: "${actualTitle}" !== "${expectedTitle}"`
    );
  }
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
  const expectedMap = loadSelfContainedExpectedTitles();
  const expectedSlugs = Object.keys(expectedMap).sort();

  await runTest('1. Se generan exactamente las 94 páginas en dist/client/telefonia/<ciudad>/index.html (incluyendo los-cabos y NO loscabos)', () => {
    const telDir = path.join(DIST_CLIENT, 'telefonia');
    assert.ok(fs.existsSync(telDir), `No existe ${telDir}`);
    const dirs = fs
      .readdirSync(telDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(telDir, d.name, 'index.html')))
      .map((d) => d.name)
      .sort();
    assert.equal(dirs.length, 94, `Se esperaban 94 páginas prerenderizadas, se encontraron ${dirs.length}`);
    assert.ok(dirs.includes('los-cabos'), 'Falta página prerenderizada /telefonia/los-cabos/');
    assert.ok(!dirs.includes('loscabos'), '/telefonia/loscabos/ NO debe generarse como página estática (debe dar 301)');
    for (const slug of expectedSlugs) {
      assert.ok(dirs.includes(slug), `Falta página prerenderizada para /telefonia/${slug}/`);
    }
  });

  await runTest('2. GUARDIA FUERTE AUTOCONTENIDA: los 94 <title> coinciden 1 a 1 con el fixture (y cruce extra contra definitions.json si existe)', () => {
    assertTitlesMatchExpected(expectedMap, readBuiltTitle);

    if (fs.existsSync(PHP_DEFINITIONS_PATH)) {
      const defs = JSON.parse(fs.readFileSync(PHP_DEFINITIONS_PATH, 'utf8'));
      const pages = defs.pages || {};
      const company = defs.globals?.company || 'Telvy';
      for (const slug of expectedSlugs) {
        const defKey = slug === 'los-cabos' ? 'landing-loscabos' : `landing-${slug}`;
        const entry = pages[defKey];
        assert.ok(entry, `Falta clave ${defKey} en definitions.json`);
        const expectedFromDef = String(entry.meta?.title || '')
          .replace(/\{\{city\}\}/g, entry.city || slug)
          .replace(/\{\{company\}\}/g, company);
        assert.equal(expectedMap[slug], expectedFromDef, `Fixture desfasado respecto a definitions.json en ${slug}`);
      }
    } else {
      console.log('  [aviso] definitions.json externo no disponible; validado con el fixture autocontenido de 94 títulos.');
    }
  });

  await runTest('3. CONTROL NEGATIVO de la guardia autocontenida: alterar un título esperado HACE FALLAR la guardia', () => {
    const tampered = { ...expectedMap, acapulco: 'Título Alterado Inventado | Telvy' };
    assert.throws(
      () => assertTitlesMatchExpected(tampered, readBuiltTitle),
      /Título distinto en \/telefonia\/acapulco\//,
      'La guardia de títulos debía fallar al alterar un título esperado'
    );
  });

  await runTest('4. Los 6 títulos de control en vivo (incluyendo /telefonia/los-cabos/) coinciden exactamente', () => {
    for (const [slug, expected] of Object.entries(CONTROL_TITLES)) {
      assert.equal(readBuiltTitle(slug), expected);
    }
  });

  await runTest('5. Para las 94 ciudades: canonical es https://telvy.net/telefonia/<ciudad>/ con barra final', () => {
    for (const slug of expectedSlugs) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, 'telefonia', slug, 'index.html'), 'utf8');
      const expectedCanonical = `https://telvy.net/telefonia/${slug}/`;
      assert.ok(
        html.includes(`<link rel="canonical" href="${expectedCanonical}">`),
        `Canonical incorrecto en /telefonia/${slug}/ (esperado ${expectedCanonical})`
      );
    }
  });

  await runTest('6. GUARDIA NEGATIVA: ninguna URL /telefonia/<ciudad> en HTML/JSON-LD termina sin barra final', () => {
    const noSlashRe = /(?:https:\/\/telvy\.net)?\/telefonia\/[a-z0-9-]+(?=["'<\s},])/g;
    for (const slug of expectedSlugs) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, 'telefonia', slug, 'index.html'), 'utf8');
      const bad = html.match(noSlashRe);
      assert.equal(
        bad,
        null,
        `URL sin barra final en /telefonia/${slug}/: ${bad ? bad.slice(0, 5).join(', ') : ''}`
      );
    }
  });

  await runTest('7. Cada una de las 94 páginas tiene FAQPage en JSON-LD (>=3 preguntas) y TODAS son visibles en el HTML', () => {
    for (const slug of expectedSlugs) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, 'telefonia', slug, 'index.html'), 'utf8');
      const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
      assert.ok(ldMatch, `Falta JSON-LD en /telefonia/${slug}/`);
      const parsed = JSON.parse(ldMatch[1]);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      const faqNode = items.find((x: Record<string, unknown>) => x['@type'] === 'FAQPage');
      assert.ok(faqNode, `Falta nodo FAQPage en JSON-LD de /telefonia/${slug}/`);
      const questions: Array<{ name: string }> = faqNode.mainEntity || [];
      assert.ok(
        questions.length >= 3,
        `Se esperaban al menos 3 preguntas FAQ en /telefonia/${slug}/, tiene ${questions.length}`
      );
      const visibleHtml = decodeHtmlEntities(html.replace(/<script[\s\S]*?<\/script>/gi, ''));
      for (const q of questions) {
        assert.ok(
          visibleHtml.includes(q.name),
          `Pregunta del JSON-LD NO visible en HTML de /telefonia/${slug}/: "${q.name}"`
        );
      }
    }
  });

  await runTest('8. Look Vetric: sin design_system.css, sin #00F0FF sólido, sin text-cyan, sin --ardo-*', () => {
    for (const slug of Object.keys(CONTROL_TITLES)) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, 'telefonia', slug, 'index.html'), 'utf8');
      assert.ok(!html.includes('design_system.css'), `design_system.css encontrado en /telefonia/${slug}/`);
      assert.ok(!/#00f0ff(?![0-9a-f])/i.test(html), `#00F0FF sólido encontrado en /telefonia/${slug}/`);
      assert.ok(!html.includes('text-cyan'), `text-cyan encontrado en /telefonia/${slug}/`);
      assert.ok(!html.includes('--ardo-'), `--ardo- encontrado en /telefonia/${slug}/`);
    }
    const astroCssDir = path.join(DIST_CLIENT, '_astro');
    const cssFiles = fs.readdirSync(astroCssDir).filter((f) => f.endsWith('.css'));
    assert.ok(cssFiles.length > 0, 'No hay CSS compilado en dist/client/_astro');
    const allCss = cssFiles.map((f) => fs.readFileSync(path.join(astroCssDir, f), 'utf8')).join('\n');
    assert.ok(allCss.includes('--color-midnight-ink'), 'Falta variable Vetric --color-midnight-ink');
    assert.ok(allCss.includes('--color-purple-accent'), 'Falta variable Vetric --color-purple-accent');
    assert.ok(!/#00f0ff(?![0-9a-f])/i.test(allCss), '#00F0FF sólido encontrado en el bundle CSS');
  });

  // Pruebas HTTP en vivo contra dist/server/entry.mjs (in-process, sin abrir puerto)
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  process.env.SUPABASE_ANON_KEY ||= 'dummy-anon-key-for-local-test';
  process.env.SENTINEL_INTEGRACION_KEY ||= 'dummy-sentinel-key-for-local-test';
  const entryMod = await import(pathToFileURL(DIST_SERVER_ENTRY).href);
  const handler = entryMod.handler as (req: any, res: any) => void;

  await runTest('9. Runtime HTTP: los 6 alias de ciudad dan 301 con destino exacto (con y sin barra final)', async () => {
    for (const [alias, target] of Object.entries(CITY_ALIASES)) {
      const expectedLocation = `/telefonia/${target}/`;
      for (const reqPath of [`/telefonia/${alias}/`, `/telefonia/${alias}`]) {
        const res = await invokeAstroHandler(handler, { url: reqPath });
        assert.equal(
          res.status,
          301,
          `GET ${reqPath} devolvió ${res.status} (location=${res.headers.location || ''}), se esperaba 301`
        );
        assert.equal(
          res.headers.location,
          expectedLocation,
          `GET ${reqPath} redirigió a "${res.headers.location}", se esperaba "${expectedLocation}"`
        );
      }
    }
  });

  await runTest('10. Runtime HTTP: las 94 páginas de ciudad (incluyendo /telefonia/los-cabos/) responden 200', async () => {
    for (const slug of expectedSlugs) {
      const res = await invokeAstroHandler(handler, { url: `/telefonia/${slug}/` });
      assert.equal(res.status, 200, `GET /telefonia/${slug}/ devolvió ${res.status}`);
    }
  });

  await runTest('11. Ciudad inexistente (/telefonia/inventada/) -> 404 REAL, no redirección', async () => {
    const res = await invokeAstroHandler(handler, { url: '/telefonia/inventada/' });
    assert.equal(
      res.status,
      404,
      `GET /telefonia/inventada/ devolvió ${res.status} (location=${res.headers.location || ''}), se esperaba 404 real`
    );
  });

  await runTest('12. GUARDIA ANTI-301: POST /api/interno/limpiar-cuenta da 401, nunca 301', async () => {
    const res = await invokeAstroHandler(handler, { method: 'POST', url: '/api/interno/limpiar-cuenta' });
    assert.equal(res.status, 401, `POST /api/interno/limpiar-cuenta devolvió ${res.status}`);
  });

  await runTest('13. GUARDIA DE REGRESIÓN: las 11 páginas ya migradas siguen respondiendo 200', async () => {
    for (const route of REGRESSION_ROUTES) {
      const res = await invokeAstroHandler(handler, { url: route });
      assert.equal(res.status, 200, `Regresión: GET ${route} devolvió ${res.status}`);
    }
  });

  console.log(`\nResumen Bloque 1 ciudades: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
