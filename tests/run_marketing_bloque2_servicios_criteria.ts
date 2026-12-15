import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(ROOT, 'app');
const DIST_CLIENT = path.join(APP_DIR, 'dist', 'client');

const SERVICES_CONTRACT: Array<{ slug: string; title: string; hasVideo?: boolean }> = [
  {
    slug: 'centralita-virtual',
    title: 'Centralita Virtual Telefónica para Empresas en México | Telvy'
  },
  {
    slug: 'pbx-en-la-nube',
    title: 'PBX en la Nube y Conmutador Virtual en México | Telvy',
    hasVideo: true
  },
  {
    slug: 'servidor-en-la-nube',
    title: 'Renta de Servidores Cloud Administrados en México | Telvy'
  },
  {
    slug: 'comunicaciones-unificadas',
    title: 'Comunicaciones Unificadas (UCaaS) y Conmutador Virtual | Telvy',
    hasVideo: true
  },
  {
    slug: 'numeros-virtuales',
    title: 'Números Virtuales y DIDs Globales en México | Telvy',
    hasVideo: true
  },
  {
    slug: 'troncal-sip',
    title: 'Troncal SIP y Conectividad para Conmutador IP en México | Telvy',
    hasVideo: true
  },
  {
    slug: 'conectividad-global',
    title: 'eSIM-as-a-Service | Conectividad Global Embedida | Telvy',
    hasVideo: true
  }
];

const REQUIRED_IMAGES = [
  'team-support.png',
  'banner.jpg',
  'vps.jpg',
  'conectividad.jpg',
  'nosotros.jpg',
  'ucaas.jpg',
  'did.jpg',
  'siptrunk.jpg',
  'Logo_del_IFT.webp',
  'logo-oxxo-pay.png'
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

// 1. Imágenes requeridas en app/public/images/
await check('Todas las imágenes referenciadas por las 7 páginas existen en app/public/images/', () => {
  for (const img of REQUIRED_IMAGES) {
    const p = path.join(APP_DIR, 'public', 'images', img);
    assert.ok(fs.existsSync(p), `Falta imagen en app/public/images/${img}`);
  }
});

// 2. Cada una de las 7 páginas, una por una (title exacto, canonical/, look Vetric sin cian, vídeo si aplica)
for (const svc of SERVICES_CONTRACT) {
  await check(`Página /${svc.slug}/: title EXACTO, canonical/, look Vetric (sin cian)`, () => {
    const htmlPath = path.join(DIST_CLIENT, svc.slug, 'index.html');
    assert.ok(fs.existsSync(htmlPath), `No existe ${htmlPath}`);
    assert.ok(!fs.existsSync(path.join(DIST_CLIENT, `${svc.slug}.html`)), `No debe generarse ${svc.slug}.html sin barra final`);

    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.ok(
      html.includes(`<title>${svc.title}</title>`),
      `Title en /${svc.slug}/ debe ser exactamente "${svc.title}"`
    );
    assert.ok(
      html.includes(`<link rel="canonical" href="https://telvy.net/${svc.slug}/">`),
      `Canonical en /${svc.slug}/ debe ser https://telvy.net/${svc.slug}/`
    );
    assert.ok(
      html.includes(`property="og:url" content="https://telvy.net/${svc.slug}/"`),
      `og:url en /${svc.slug}/ debe llevar barra final`
    );
    assert.ok(!html.includes('design_system.css'), `/${svc.slug}/ no debe cargar design_system.css`);
    assert.ok(!/#00f0ff(?![0-9a-f])/i.test(html), `/${svc.slug}/ no debe contener #00F0FF`);
    assert.ok(!html.includes('text-cyan'), `/${svc.slug}/ no debe contener text-cyan`);
    assert.ok(!html.includes('--ardo-primary'), `/${svc.slug}/ no debe contener --ardo-primary`);
    if (svc.hasVideo) {
      assert.ok(html.includes('<video'), `/${svc.slug}/ debe preservar el vídeo de fondo del hero`);
    }
  });
}

// 3. GUARDIA ESPECIAL: /conectividad-global/ NO tiene el título genérico
await check('GUARDIA ESPECIAL /conectividad-global/: contiene "eSIM" y NO "Telefonía VOIP y Conmutadores Virtuales"', () => {
  const html = fs.readFileSync(path.join(DIST_CLIENT, 'conectividad-global', 'index.html'), 'utf8');
  const titleMatch = html.match(/<title>([^<]+)<\/title>/);
  assert.ok(titleMatch, 'Falta <title> en /conectividad-global/');
  assert.ok(titleMatch[1].includes('eSIM'), `El title debe contener "eSIM", obtenido: ${titleMatch[1]}`);
  assert.ok(
    !titleMatch[1].includes('Telefonía VOIP y Conmutadores Virtuales'),
    `El title NO debe ser el genérico del sitio: ${titleMatch[1]}`
  );
});

// 4. CSS final tiene variables Vetric y NO tiene #00F0FF sólido
await check('CSS final tiene variables Vetric --color-* y NO tiene #00F0FF sólido', () => {
  const astroDir = path.join(DIST_CLIENT, '_astro');
  const cssFiles = fs.readdirSync(astroDir).filter((f) => f.endsWith('.css'));
  const allCss = cssFiles.map((f) => fs.readFileSync(path.join(astroDir, f), 'utf8')).join('\n');
  assert.ok(allCss.includes('--color-midnight-ink'), 'Falta --color-midnight-ink');
  assert.ok(allCss.includes('--color-purple-accent'), 'Falta --color-purple-accent');
  assert.ok(!/#00f0ff(?![0-9a-f])/i.test(allCss), 'El CSS final NO debe contener #00F0FF sólido');
});

// 5. HTTP runtime: las 7 páginas en 200, POST /api/interno -> 401 (anti-301), Fases 1-3 en 200
await check('HTTP runtime: 7 servicios -> 200; POST /api/interno -> 401; Fases 1-3 -> 200', async () => {
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  process.env.SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'dummy-anon-key-for-test';
  const entryPath = path.join(APP_DIR, 'dist', 'server', 'entry.mjs');
  const { handler } = await import(pathToFileURL(entryPath).href);

  for (const svc of SERVICES_CONTRACT) {
    const res = await invokeAstroHandler(handler, { url: `/${svc.slug}/` });
    assert.equal(res.status, 200, `GET /${svc.slug}/ debe responder 200, devolvió ${res.status}`);
  }

  const resApiPost = await invokeAstroHandler(handler, {
    method: 'POST',
    url: '/api/interno/limpiar-cuenta',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(resApiPost.status, 401, `POST /api/interno/limpiar-cuenta debe responder 401 (no 301), devolvió ${resApiPost.status}`);

  for (const prev of ['/cobertura/', '/conmutador/', '/casos-de-estudio/', '/blog/']) {
    const resPrev = await invokeAstroHandler(handler, { url: prev });
    assert.equal(resPrev.status, 200, `Regresión: ${prev} debe responder 200, devolvió ${resPrev.status}`);
  }
});

console.log(`\nResumen bloque 2 servicios: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
