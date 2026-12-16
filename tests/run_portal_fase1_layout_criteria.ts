import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(REPO_ROOT, 'app');
const DIST_CLIENT = path.join(APP_DIR, 'dist', 'client');
const DIST_SERVER_ENTRY = path.join(APP_DIR, 'dist', 'server', 'entry.mjs');
const PORTAL_LAYOUT_PATH = path.join(APP_DIR, 'src', 'layouts', 'PortalLayout.astro');
const INDEX_PAGE_PATH = path.join(APP_DIR, 'src', 'pages', 'index.astro');

const REQUIRED_33_IDS = [
  'avisoSaldoCero',
  'bannerFacturaPendiente',
  'btnCanjearVoucher',
  'btnCerrarPanelExtPass',
  'btnConfirmarGenerarExtPass',
  'btnCopiarInicioExtPass',
  'btnGenerarProformaPortal',
  'btnGuardarFiscales',
  'btnPagarFacturaInicial',
  'btnReactivar',
  'fiscal_apellidos',
  'fiscal_nombres',
  'fiscal_razon_social',
  'fiscal_tipo_persona',
  'fiscalCampoApellidos',
  'fiscalCampoNombres',
  'fiscalCampoRazonSocial',
  'fiscalFeedback',
  'fiscalPendingAlert',
  'fiscalStatusPill',
  'formCanjeVoucher',
  'formDatosFiscales',
  'inicioExtPassConfirm',
  'inicioExtPassEstado',
  'inicioExtPassResultado',
  'inicioExtPassValor',
  'inicioExtTarget',
  'inputVoucherCodigo',
  'panelExtPasswordInicio',
  'portalPayErr',
  'reactivarStatus',
  'saldoValorActual',
  'voucherFeedback'
] as const;

const REQUIRED_2_CLASSES = ['btn-confirmar-aviso', 'btn-revelar-pass-ext'] as const;

const EXPECTED_7_MENU_ITEMS: Array<{ label: string; href: string; pageFile: string }> = [
  { label: 'Resumen', href: '/', pageFile: 'index.astro' },
  { label: 'Extensiones SIP', href: '/cuenta/extensiones/', pageFile: 'cuenta/extensiones.astro' },
  { label: 'Números Virtuales', href: '/cuenta/comprar-did/', pageFile: 'cuenta/comprar-did.astro' },
  { label: 'Historial de llamadas', href: '/cuenta/llamadas/', pageFile: 'cuenta/llamadas.astro' },
  { label: 'Recargas y saldo', href: '/cuenta/recargas/', pageFile: 'cuenta/recargas.astro' },
  { label: 'Avisos', href: '/cuenta/avisos/', pageFile: 'cuenta/avisos.astro' },
  { label: 'Baja de servicio', href: '/cuenta/baja/', pageFile: 'cuenta/baja.astro' }
];

async function invokeAstroHandler(
  handler: (req: any, res: any) => void,
  opts: { method?: string; url: string; host?: string; headers?: Record<string, string>; body?: string }
): Promise<{ status: number; headers: Record<string, any>; body: string }> {
  const reqStream: any = new PassThrough();
  reqStream.method = opts.method || 'GET';
  reqStream.url = opts.url;
  reqStream.headers = { host: opts.host || 'portal.telvy.net', ...(opts.headers || {}) };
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
  process.env.ASTRO_NODE_AUTOSTART = 'disabled';
  process.env.SUPABASE_ANON_KEY ||= 'dummy-anon-key-for-local-test';
  process.env.SENTINEL_INTEGRACION_KEY ||= 'dummy-sentinel-key-for-local-test';
  const entryMod = await import(pathToFileURL(DIST_SERVER_ENTRY).href);
  const handler = entryMod.handler as (req: any, res: any) => void;

  await runTest('1. PortalLayout.astro existe, usa tokens Vetric, NO usa paleta vieja y NO lee cookies', () => {
    assert.ok(fs.existsSync(PORTAL_LAYOUT_PATH), 'Falta app/src/layouts/PortalLayout.astro');
    const src = fs.readFileSync(PORTAL_LAYOUT_PATH, 'utf8');

    for (const token of ['--color-midnight-ink', '--color-arctic-canvas', '--color-deep-slate', '--color-sky-flow', 'Manrope', 'Space Grotesk']) {
      assert.ok(src.includes(token), `PortalLayout.astro debe usar el token/fuente Vetric ${token}`);
    }
    for (const oldToken of ['--color-bone', '#e4f222', '--color-obsidian', 'Astro.cookies']) {
      assert.ok(!src.includes(oldToken), `PortalLayout.astro NO debe contener ${oldToken}`);
    }
    assert.ok(src.includes('PORTAL'), 'PortalLayout.astro debe mostrar la etiqueta PORTAL junto al logo');
    assert.ok(src.includes('/api/auth/logout'), 'PortalLayout.astro debe incluir el cierre de sesión');
  });

  await runTest('2. Los 7 enlaces del menú existen en PortalLayout.astro y apuntan a páginas reales que responden', async () => {
    assert.ok(fs.existsSync(PORTAL_LAYOUT_PATH), 'Falta app/src/layouts/PortalLayout.astro');
    const src = fs.readFileSync(PORTAL_LAYOUT_PATH, 'utf8');

    for (const item of EXPECTED_7_MENU_ITEMS) {
      assert.ok(src.includes(item.label), `Falta etiqueta "${item.label}" en el menú de PortalLayout.astro`);
      assert.ok(src.includes(`'${item.href}'`) || src.includes(`"${item.href}"`), `Falta ruta "${item.href}" en PortalLayout.astro`);
      const pagePath = path.join(APP_DIR, 'src', 'pages', item.pageFile);
      assert.ok(fs.existsSync(pagePath), `La ruta del menú ${item.href} no corresponde a ningún archivo (${item.pageFile})`);

      // Sin sesión en portal.telvy.net todas las rutas del portal responden 302 -> /login (no 404/500)
      const res = await invokeAstroHandler(handler, { url: item.href, host: 'portal.telvy.net' });
      assert.equal(res.status, 302, `GET ${item.href} sin sesión devolvió ${res.status} (esperado 302)`);
      assert.equal(res.headers.location, '/login', `GET ${item.href} redirigió a ${res.headers.location}`);
    }
  });

  await runTest('3. El panel (index.astro) usa PortalLayout y conserva los 33 IDs y las 2 clases intactos (cero ausentes)', () => {
    const src = fs.readFileSync(INDEX_PAGE_PATH, 'utf8');
    assert.ok(src.includes("import PortalLayout from '../layouts/PortalLayout.astro'"), 'index.astro debe importar PortalLayout');
    assert.ok(src.includes('<PortalLayout'), 'index.astro debe renderizar dentro de <PortalLayout>');
    assert.ok(!src.includes('<!DOCTYPE html>'), 'index.astro no debe duplicar <!DOCTYPE html> al usar PortalLayout');
    assert.ok(!src.includes('<div class="top-bar">'), 'La vieja .top-bar debe moverse al PortalLayout');

    const missingIds = REQUIRED_33_IDS.filter((id) => !src.includes(`id="${id}"`));
    assert.deepEqual(missingIds, [], `Faltan IDs en index.astro: ${missingIds.join(', ')}`);

    const missingClasses = REQUIRED_2_CLASSES.filter((cls) => !src.includes(cls));
    assert.deepEqual(missingClasses, [], `Faltan clases en index.astro: ${missingClasses.join(', ')}`);
  });

  await runTest('4. Móvil a 390px: PortalLayout colapsa el sidebar en drawer bajo <= 960px sin desborde horizontal', () => {
    const src = fs.readFileSync(PORTAL_LAYOUT_PATH, 'utf8');
    assert.ok(src.includes('id="portal-sidebar-toggle"'), 'Falta botón hamburguesa #portal-sidebar-toggle para móvil');
    assert.ok(/@media\s*\(\s*max-width\s*:\s*960px\s*\)/.test(src), 'Falta media query @media (max-width: 960px) para colapsar la barra lateral en móvil');
    assert.ok(src.includes('translateX(-100%)'), 'La barra lateral móvil debe ocultarse fuera de pantalla con translateX(-100%)');
    assert.ok(src.includes('min-width: 0'), 'El área de contenido principal debe llevar min-width: 0 para evitar desborde horizontal en flex');
  });

  await runTest('5. Regresión crítica: GET / en portal.telvy.net -> 302 /login; GET / en telvy.net -> 200; POST /api/interno/limpiar-cuenta -> 401', async () => {
    const resPortal = await invokeAstroHandler(handler, { url: '/', host: 'portal.telvy.net' });
    assert.equal(resPortal.status, 302);
    assert.equal(resPortal.headers.location, '/login');

    const resMkt = await invokeAstroHandler(handler, { url: '/', host: 'telvy.net' });
    assert.equal(resMkt.status, 200);

    const resApi = await invokeAstroHandler(handler, { method: 'POST', url: '/api/interno/limpiar-cuenta' });
    assert.equal(resApi.status, 401);
  });

  console.log(`\nResumen Portal Fase 1: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
