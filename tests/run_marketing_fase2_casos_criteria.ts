import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CASOS_DE_ESTUDIO } from '../app/src/data/casos.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(ROOT, 'app');
const DIST_CLIENT = path.join(APP_DIR, 'dist', 'client');

const EXPECTED_SLUGS = [
  'diseno-infraestructura-voz-y-datos',
  'telefonia-voip-operaciones-remotas',
  'aplicativo-web-para-administrar-centros-de-negocios'
];

let passed = 0;
let failed = 0;

async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err: any) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(`  ${err?.message || err}`);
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

// 1. Slugs exactos e imágenes existentes en app/public/
await check('Los 3 slugs son idénticos a data.php y todas las imágenes referenciadas existen en app/public/', () => {
  assert.deepEqual(
    CASOS_DE_ESTUDIO.map((c) => c.slug),
    EXPECTED_SLUGS,
    'Los slugs en casos.ts deben coincidir exactamente con data.php'
  );
  for (const caso of CASOS_DE_ESTUDIO) {
    for (const imgPath of [caso.image, caso.challenge_image]) {
      assert.ok(imgPath.startsWith('/'), `Ruta de imagen debe iniciar con /: ${imgPath}`);
      const fullPath = path.join(APP_DIR, 'public', imgPath.replace(/^\/+/, ''));
      assert.ok(fs.existsSync(fullPath), `Imagen referenciada no existe en app/public/: ${imgPath}`);
    }
  }
});

// 2. Listado /casos-de-estudio/
await check('Listado /casos-de-estudio/ existe con title EXACTO, canonical/, Open Graph y look Vetric (sin cian)', () => {
  const htmlPath = path.join(DIST_CLIENT, 'casos-de-estudio', 'index.html');
  assert.ok(fs.existsSync(htmlPath), `No existe ${htmlPath}`);
  assert.ok(!fs.existsSync(path.join(DIST_CLIENT, 'casos-de-estudio.html')), 'No debe generarse archivo sin barra final');

  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('<title>Casos de Estudio | Telvy</title>'), 'Title del listado debe ser "Casos de Estudio | Telvy"');
  assert.ok(html.includes('<link rel="canonical" href="https://telvy.net/casos-de-estudio/">'), 'Canonical debe llevar barra final');
  assert.ok(html.includes('property="og:url" content="https://telvy.net/casos-de-estudio/"'), 'og:url debe llevar barra final');
  assert.ok(!html.includes('design_system.css'), 'No debe usar design_system.css');
  assert.ok(!html.includes('#00F0FF'), 'No debe contener #00F0FF');
  assert.ok(!html.includes('text-cyan'), 'No debe contener text-cyan');

  for (const slug of EXPECTED_SLUGS) {
    assert.ok(html.includes(`href="/casos-de-estudio/${slug}/"`), `El listado debe enlazar a /casos-de-estudio/${slug}/`);
  }
});

// 3. Los 3 detalles prerenderizados
await check('Los 3 slugs generan su página con title EXACTO, canonical/ y look Vetric (sin cian)', () => {
  for (const caso of CASOS_DE_ESTUDIO) {
    const htmlPath = path.join(DIST_CLIENT, 'casos-de-estudio', caso.slug, 'index.html');
    assert.ok(fs.existsSync(htmlPath), `No existe ${htmlPath}`);
    assert.ok(
      !fs.existsSync(path.join(DIST_CLIENT, 'casos-de-estudio', `${caso.slug}.html`)),
      `No debe generarse ${caso.slug}.html sin barra final`
    );

    const html = fs.readFileSync(htmlPath, 'utf8');
    const expectedTitle = `<title>${caso.title} | Casos de Estudio Telvy</title>`;
    assert.ok(html.includes(expectedTitle), `Title esperado en ${caso.slug}: ${expectedTitle}`);
    assert.ok(
      html.includes(`<link rel="canonical" href="https://telvy.net/casos-de-estudio/${caso.slug}/">`),
      `Canonical debe ser https://telvy.net/casos-de-estudio/${caso.slug}/`
    );
    assert.ok(html.includes(caso.client_name), `Debe mostrar cliente ${caso.client_name}`);
    assert.ok(html.includes(caso.category), `Debe mostrar categoría ${caso.category}`);
    assert.ok(html.includes(caso.results[0]), `Debe renderizar results[] en ${caso.slug}`);
    assert.ok(html.includes(caso.technologies[0]), `Debe renderizar technologies[] en ${caso.slug}`);
    assert.ok(!html.includes('design_system.css'), 'No debe usar design_system.css');
    assert.ok(!html.includes('#00F0FF'), 'No debe contener #00F0FF');
    assert.ok(!html.includes('text-cyan'), 'No debe contener text-cyan');

    // GUARDIA NEGATIVA: ningún enlace a casos de estudio sin barra final
    const badCaseLinks = html.match(/href="\/casos-de-estudio\/[a-z0-9-]+"/g) || [];
    assert.deepEqual(badCaseLinks, [], `Enlaces de caso sin barra final: ${JSON.stringify(badCaseLinks)}`);
  }
});

// 4. CSS final tiene variables Vetric y NO #00F0FF
await check('CSS final tiene variables Vetric --color-* y NO tiene #00F0FF', () => {
  const astroDir = path.join(DIST_CLIENT, '_astro');
  const cssFiles = fs.readdirSync(astroDir).filter((f) => f.endsWith('.css'));
  const allCss = cssFiles.map((f) => fs.readFileSync(path.join(astroDir, f), 'utf8')).join('\n');
  assert.ok(allCss.includes('--color-midnight-ink'), 'Falta --color-midnight-ink');
  assert.ok(allCss.includes('--color-purple-accent'), 'Falta --color-purple-accent');
  assert.ok(!/#00f0ff(?![0-9a-f])/i.test(allCss), 'El CSS final NO debe contener #00F0FF');
});

// 5. HTTP runtime: listado 200, 3 detalles 200, slug inexistente 404 (NO redirección), POST /api/ 401 (NO 301)
await check('HTTP runtime: /casos-de-estudio/ y 3 slugs -> 200; slug inexistente -> 404; POST /api/interno -> 401', async () => {
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  process.env.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'dummy-anon-key-for-test';
  const entryPath = path.join(APP_DIR, 'dist', 'server', 'entry.mjs');
  const { handler } = await import(pathToFileURL(entryPath).href);

  const resList = await invokeAstroHandler(handler, { url: '/casos-de-estudio/' });
  assert.equal(resList.status, 200, `GET /casos-de-estudio/ debe responder 200, devolvió ${resList.status}`);

  for (const slug of EXPECTED_SLUGS) {
    const resDetail = await invokeAstroHandler(handler, { url: `/casos-de-estudio/${slug}/` });
    assert.equal(resDetail.status, 200, `GET /casos-de-estudio/${slug}/ debe responder 200, devolvió ${resDetail.status}`);
  }

  const res404 = await invokeAstroHandler(handler, { url: '/casos-de-estudio/slug-que-no-existe/' });
  assert.equal(
    res404.status,
    404,
    `Slug inexistente debe responder 404 (no redirección), devolvió ${res404.status}`
  );

  const resApiPost = await invokeAstroHandler(handler, {
    method: 'POST',
    url: '/api/interno/limpiar-cuenta',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(resApiPost.status, 401, `POST /api/interno/limpiar-cuenta debe responder 401 (no 301), devolvió ${resApiPost.status}`);
});

// 6. Caddyfile y .gitignore
await check('Caddyfile incluye X-Robots-Tag noindex, nofollow en beta.telvy.net y .gitignore excluye Caddyfile.bak.*', () => {
  const caddy = fs.readFileSync(path.join(ROOT, 'Caddyfile'), 'utf8');
  const betaBlockMatch = caddy.match(/beta\.telvy\.net\s*\{[\s\S]*\}/);
  assert.ok(betaBlockMatch, 'Debe existir bloque beta.telvy.net en Caddyfile');
  assert.ok(
    betaBlockMatch[0].includes('header X-Robots-Tag "noindex, nofollow"'),
    'beta.telvy.net en Caddyfile debe incluir header X-Robots-Tag "noindex, nofollow"'
  );

  const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  assert.ok(/^Caddyfile\.bak\.\*$/m.test(gitignore), '.gitignore debe incluir Caddyfile.bak.*');
});

console.log(`\nResumen marketing fase 2: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
