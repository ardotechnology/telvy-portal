import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BLOG_POSTS } from '../app/src/data/posts.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(ROOT, 'app');
const DIST_CLIENT = path.join(APP_DIR, 'dist', 'client');

const EXPECTED_SLUGS = [
  'beneficios-pbx-nube-vs-tradicional',
  'cloud-pbx-telmex-vs-telvy-migracion-pymes',
  'como-funciona-telefonia-nube',
  'comparar-servicios-pbx-nube-mexico',
  'contratar-pbx-nube-confiable-empresa',
  'costos-promedio-pbx-nube-mexico',
  'mejores-opciones-pbx-nube-pymes-mexico',
  'que-es-un-pbx-en-la-nube-y-como-funciona',
  'seguridad-pbx-nube-comunicaciones-empresariales'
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

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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

// 1. Los 9 slugs exactos y orden por fecha DESCENDENTE
await check('posts.ts contiene los 9 slugs exactos ordenados por fecha descendente', () => {
  assert.equal(BLOG_POSTS.length, 9);
  assert.deepEqual([...BLOG_POSTS.map((p) => p.slug)].sort(), [...EXPECTED_SLUGS].sort());
  for (let i = 1; i < BLOG_POSTS.length; i++) {
    assert.ok(
      BLOG_POSTS[i - 1].date >= BLOG_POSTS[i].date,
      `Orden descendente roto entre ${BLOG_POSTS[i - 1].date} y ${BLOG_POSTS[i].date}`
    );
  }
});

// 2. Listado /blog/
await check('Listado /blog/ existe con title y description EXACTOS, canonical/, Open Graph y 9 enlaces', () => {
  const htmlPath = path.join(DIST_CLIENT, 'blog', 'index.html');
  assert.ok(fs.existsSync(htmlPath), `No existe ${htmlPath}`);
  assert.ok(!fs.existsSync(path.join(DIST_CLIENT, 'blog.html')), 'No debe generarse blog.html sin barra final');

  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('<title>Blog Telvy | Noticias y Tecnología</title>'), 'Title exacto de /blog/ no coincide');
  assert.ok(
    html.includes(
      '<meta name="description" content="Últimas noticias sobre telefonía VoIP, Cloud PBX y tecnología empresarial.">'
    ),
    'Description exacta de /blog/ no coincide'
  );
  assert.ok(html.includes('<link rel="canonical" href="https://telvy.net/blog/">'), 'Canonical de /blog/ debe llevar /');
  assert.ok(html.includes('property="og:url" content="https://telvy.net/blog/"'), 'og:url de /blog/ debe llevar /');
  assert.ok(!html.includes('design_system.css'), 'No debe cargar design_system.css');
  assert.ok(!html.includes('text-cyan'), 'No debe usar text-cyan');

  for (const slug of EXPECTED_SLUGS) {
    assert.ok(html.includes(`href="/blog/${slug}/"`), `El listado debe enlazar a /blog/${slug}/`);
  }
  const badBlogLinks = html.match(/href="\/blog\/[a-z0-9-]+"/g) || [];
  assert.deepEqual(badBlogLinks, [], `Enlaces de blog sin barra final: ${JSON.stringify(badBlogLinks)}`);
});

// 3. Los 9 detalles prerenderizados con meta.title verificado uno por uno
await check('Los 9 slugs generan su página con meta.title exacto, canonical/ y look Vetric', () => {
  for (const post of BLOG_POSTS) {
    const htmlPath = path.join(DIST_CLIENT, 'blog', post.slug, 'index.html');
    assert.ok(fs.existsSync(htmlPath), `No existe ${htmlPath}`);
    assert.ok(
      !fs.existsSync(path.join(DIST_CLIENT, 'blog', `${post.slug}.html`)),
      `No debe generarse ${post.slug}.html sin barra final`
    );

    const html = fs.readFileSync(htmlPath, 'utf8');
    const expectedTitle = post.meta.title || post.title;
    assert.ok(
      html.includes(`<title>${escapeHtml(expectedTitle)}</title>`) || html.includes(`<title>${expectedTitle}</title>`),
      `El <title> de ${post.slug} debe ser "${expectedTitle}"`
    );
    assert.ok(
      html.includes(`<link rel="canonical" href="https://telvy.net/blog/${post.slug}/">`),
      `Canonical de ${post.slug} debe ser https://telvy.net/blog/${post.slug}/`
    );
    assert.ok(html.includes(post.author), `Falta autor en ${post.slug}`);
    assert.ok(html.includes(post.category), `Falta categoría en ${post.slug}`);
    assert.ok(html.includes(post.tags[0]), `Faltan tags en ${post.slug}`);
    assert.ok(!html.includes('design_system.css'), 'No debe usar design_system.css');
    assert.ok(!html.includes('text-cyan'), 'No debe usar text-cyan');

    const badLinks = html.match(/href="\/blog\/[a-z0-9-]+"/g) || [];
    assert.deepEqual(badLinks, [], `Enlaces sin barra final en ${post.slug}: ${JSON.stringify(badLinks)}`);
  }
});

// 4. GUARDIA DEL SITEMAP
await check('GUARDIA SITEMAP: /blog/sitemap.xml contiene las 9 URLs con barra final y CERO /Telvy/blog', () => {
  const xmlPath = path.join(DIST_CLIENT, 'blog', 'sitemap.xml');
  assert.ok(fs.existsSync(xmlPath), `No existe ${xmlPath}`);
  const xml = fs.readFileSync(xmlPath, 'utf8');
  assert.ok(!xml.includes('/Telvy/blog'), 'El sitemap NO debe contener la ruta rota /Telvy/blog');
  assert.ok(xml.includes('<loc>https://telvy.net/blog/</loc>'), 'Falta https://telvy.net/blog/ en sitemap');
  for (const post of BLOG_POSTS) {
    assert.ok(
      xml.includes(`<loc>https://telvy.net/blog/${post.slug}/</loc>`),
      `Falta https://telvy.net/blog/${post.slug}/ en sitemap`
    );
    assert.ok(xml.includes(`<lastmod>${post.date}</lastmod>`), `Falta lastmod ${post.date} en sitemap`);
  }
  // GUARDIA NEGATIVA: ningún <loc> termina sin barra final
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs.length, 10, `El sitemap debe tener 10 <loc> (listado + 9 posts), encontrados: ${locs.length}`);
  for (const loc of locs) {
    assert.ok(loc.endsWith('/'), `URL en sitemap sin barra final: ${loc}`);
  }
});

// 5. CSS final: variables Vetric presentes y sin #00F0FF sólido
await check('CSS final tiene variables Vetric --color-* y NO tiene #00F0FF sólido', () => {
  const astroDir = path.join(DIST_CLIENT, '_astro');
  const cssFiles = fs.readdirSync(astroDir).filter((f) => f.endsWith('.css'));
  const allCss = cssFiles.map((f) => fs.readFileSync(path.join(astroDir, f), 'utf8')).join('\n');
  assert.ok(allCss.includes('--color-midnight-ink'), 'Falta --color-midnight-ink');
  assert.ok(allCss.includes('--color-purple-accent'), 'Falta --color-purple-accent');
  assert.ok(!/#00f0ff(?![0-9a-f])/i.test(allCss), 'El CSS final NO debe contener #00F0FF sólido');
});

// 6. HTTP runtime: blog, 9 posts, sitemap XML, 404 en slug inexistente, anti-301 en POST /api/, y Fases 1 y 2 en 200
await check('HTTP runtime: /blog/, 9 posts, sitemap.xml -> 200; slug inexistente -> 404; POST /api/ -> 401; Fases 1 y 2 -> 200', async () => {
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  process.env.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'dummy-anon-key-for-test';
  const entryPath = path.join(APP_DIR, 'dist', 'server', 'entry.mjs');
  const { handler } = await import(pathToFileURL(entryPath).href);

  const resList = await invokeAstroHandler(handler, { url: '/blog/' });
  assert.equal(resList.status, 200, `GET /blog/ debe responder 200, devolvió ${resList.status}`);

  for (const slug of EXPECTED_SLUGS) {
    const resPost = await invokeAstroHandler(handler, { url: `/blog/${slug}/` });
    assert.equal(resPost.status, 200, `GET /blog/${slug}/ debe responder 200, devolvió ${resPost.status}`);
  }

  const resSitemap = await invokeAstroHandler(handler, { url: '/blog/sitemap.xml' });
  assert.equal(resSitemap.status, 200, `GET /blog/sitemap.xml debe responder 200, devolvió ${resSitemap.status}`);
  assert.ok(!resSitemap.body.includes('/Telvy/blog'), 'Respuesta HTTP de sitemap no debe incluir /Telvy/blog');

  const res404 = await invokeAstroHandler(handler, { url: '/blog/slug-que-no-existe/' });
  assert.equal(res404.status, 404, `Slug inexistente en /blog/ debe responder 404, devolvió ${res404.status}`);

  const resApiPost = await invokeAstroHandler(handler, {
    method: 'POST',
    url: '/api/interno/limpiar-cuenta',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(resApiPost.status, 401, `POST /api/interno/limpiar-cuenta debe responder 401 (no 301), devolvió ${resApiPost.status}`);

  for (const prevUrl of ['/cobertura/', '/conmutador/', '/casos-de-estudio/']) {
    const resPrev = await invokeAstroHandler(handler, { url: prevUrl });
    assert.equal(resPrev.status, 200, `${prevUrl} debe seguir en 200, devolvió ${resPrev.status}`);
  }
});

console.log(`\nResumen marketing fase 3: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
