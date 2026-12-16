import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const APP_DIR = path.join(REPO_ROOT, 'app');
const DIST_CLIENT = path.join(APP_DIR, 'dist', 'client');
const DIST_SERVER_ENTRY = path.join(APP_DIR, 'dist', 'server', 'entry.mjs');

const SIX_CITY_ALIASES = new Set([
  'lapaz',
  'juarez',
  'guadalupe-victoria-durango',
  'sma',
  'vallarta',
  'loscabos'
]);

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
  reqStream.headers = { host: opts.host || 'beta.telvy.net', ...(opts.headers || {}) };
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

  const resHome = await invokeAstroHandler(handler, { url: '/', host: 'beta.telvy.net' });
  const homeHtml = resHome.body;

  await runTest('1. Buscador real en el hero (#hero-search-form, #location-search-input, #autocomplete-dropdown, .popular-tags)', () => {
    assert.equal(resHome.status, 200);
    assert.ok(homeHtml.includes('id="hero-search-form"'), 'Falta #hero-search-form en el hero');
    assert.ok(homeHtml.includes('id="location-search-input"'), 'Falta #location-search-input');
    assert.ok(
      homeHtml.includes('Busca tu ciudad o LADA (ejm. CDMX, 33, 81...)'),
      'Falta el placeholder esperado del buscador'
    );
    assert.ok(homeHtml.includes('id="autocomplete-dropdown"'), 'Falta #autocomplete-dropdown');
    assert.ok(homeHtml.includes('data-lada="55"'), 'Faltan sugerencias rápidas de LADA');
  });

  await runTest('2. Modal de onboarding de 3 pasos presente (#onboarding-screen, panes 1/2/3, retroceso, campos fiscales y botón submit deshabilitado)', () => {
    for (const id of [
      'id="onboarding-screen"',
      'id="onboarding-pane-1"',
      'id="onboarding-pane-2"',
      'id="onboarding-pane-3"',
      'id="onboarding-global-back"',
      'id="onboarding-global-close"',
      'id="numbers-list-grid"',
      'id="btn-continue-step1"',
      'id="step2-packages-grid"',
      'id="authMainForm"',
      'id="authPlanSelect"',
      'id="authFullName"',
      'id="authEmail"',
      'id="authPhone"',
      'id="authPassword"',
      'id="authPublicoGeneral"',
      'id="authRfc"',
      'id="authRazonSocial"',
      'id="authRegimenFiscal"',
      'id="authCp"',
      'id="authCorreoFactura"',
      'id="authTermsCheckbox"',
      'id="authSubmitBtn"',
      'id="authCheckEmailView"'
    ]) {
      assert.ok(homeHtml.includes(id), `Falta ${id} en el HTML de la home`);
    }
    const submitTag = (homeHtml.match(/<button[^>]*id="authSubmitBtn"[^>]*>/i) || [])[0] || '';
    assert.ok(/\bdisabled\b/i.test(submitTag), '#authSubmitBtn debe arrancar disabled hasta completar los campos obligatorios');
  });

  await runTest('3. Modal/enlace de sesión apunta a https://portal.telvy.net/ y cero /dashboard/* en toda la home', () => {
    assert.ok(
      homeHtml.includes('id="onboarding-session-link"') && homeHtml.includes('href="https://portal.telvy.net/"'),
      'El acceso de sesión dentro del onboarding debe apuntar a https://portal.telvy.net/'
    );
    assert.ok(!/\/dashboard\/(?:login|register|auth\/google)/i.test(homeHtml), 'No debe quedar ningún enlace a /dashboard/login, /dashboard/register o /dashboard/auth/google');
  });

  await runTest('4. Formulario de prospecto eliminado por completo (cero #prospectModal, cero openProspectModal, cero prospect-save.php)', () => {
    assert.ok(!homeHtml.includes('prospectModal'), 'prospectModal NO debe estar en el HTML');
    assert.ok(!homeHtml.includes('openProspectModal'), 'openProspectModal NO debe existir en el HTML');
    assert.ok(!homeHtml.includes('prospect-save.php'), 'prospect-save.php NO debe referenciarse');
    assert.ok(homeHtml.includes('https://wa.me/524429803200'), 'Los botones de contacto directo deben usar WhatsApp directo');
    assert.ok(homeHtml.includes('mailto:hola@telvy.net'), 'El bloque personalizado debe ofrecer correo directo');
  });

  await runTest('5. Look Vetric puro en HOME-B: cero design_system.css, cero #00F0FF, cero text-cyan, cero --ardo-* (HTML y script)', () => {
    const scriptPath = path.join(APP_DIR, 'src', 'scripts', 'home_onboarding.ts');
    assert.ok(fs.existsSync(scriptPath), 'Falta app/src/scripts/home_onboarding.ts');
    const scriptSrc = fs.readFileSync(scriptPath, 'utf8');
    for (const [label, content] of [
      ['home HTML', homeHtml],
      ['home_onboarding.ts', scriptSrc]
    ]) {
      assert.ok(!/design_system\.css/i.test(content), `${label} referencia design_system.css`);
      assert.ok(!/#00f0ff/i.test(content), `${label} contiene #00F0FF`);
      assert.ok(!/text-cyan/i.test(content), `${label} contiene text-cyan`);
      assert.ok(!/--ardo-/i.test(content), `${label} contiene --ardo-*`);
      assert.ok(!/prospect-save\.php/i.test(content), `${label} referencia prospect-save.php`);
    }
  });

  await runTest('6. Parche precio anual: el toggle -15% sigue oculto mientras /api/publico/paquetes sólo devuelva precio mensual', () => {
    assert.ok(
      /class="pricing-cycle-toggle-wrap"[^>]*style="[^"]*display\s*:\s*none/i.test(homeHtml),
      'El toggle de ciclo anual (-15%) debe permanecer oculto hasta que /api/publico/paquetes devuelva precio anual'
    );
  });

  await runTest('7. GUARDIA ACTUALIZADA DE FORMULARIOS: cero <form> sin destino en la home, y cero <form> en las otras 133 páginas', () => {
    const homeForms = [...homeHtml.matchAll(/<form\b([^>]*)>/gi)];
    assert.ok(homeForms.length >= 2, `La home debe tener al menos los formularios de buscador y alta, hay ${homeForms.length}`);
    for (const m of homeForms) {
      const attrs = m[1];
      const hasId = /id="(?:hero-search-form|authMainForm)"/i.test(attrs);
      const hasAction = /action="(\/api\/publico\/alta|#onboarding-screen)"/i.test(attrs);
      assert.ok(hasId && hasAction, `Formulario en la home sin destino válido: <form${attrs}>`);
    }

    assert.equal(generatedRoutes.length, 133, `Se esperaban 133 páginas prerenderizadas, hay ${generatedRoutes.length}`);
    for (const route of generatedRoutes) {
      const html = fs.readFileSync(path.join(DIST_CLIENT, route, 'index.html'), 'utf8');
      assert.ok(!/<form[\s>]/i.test(html), `Se encontró <form> en ${route} (las 133 páginas secundarias deben tener cero)`);
      for (const m of html.matchAll(/href="(?:https:\/\/telvy\.net)?\/telefonia\/([a-z0-9-]+)\/?"/gi)) {
        assert.ok(!SIX_CITY_ALIASES.has(m[1].toLowerCase()), `Alias 301 en ${route}: /telefonia/${m[1]}/`);
      }
    }
  });

  await runTest('8. Lógica pura portada (home_onboarding.ts): búsqueda por LADA/ciudad/alias, validación de obligatorios e Idempotency-Key determinista', async () => {
    const modPath = path.join(APP_DIR, 'src', 'scripts', 'home_onboarding.ts');
    const mod = await import(pathToFileURL(modPath).href);

    // Búsqueda por LADA 744 -> Acapulco
    const res744 = mod.searchCitiesAndLadas('744');
    assert.ok(res744.length > 0 && res744[0].lada === '744' && /Acapulco/i.test(res744[0].city), '744 debe resolver a Acapulco');

    // Alias CDMX -> 55
    const resCdmx = mod.searchCitiesAndLadas('cdmx');
    assert.ok(resCdmx.length > 0 && resCdmx[0].lada === '55', 'cdmx debe resolver a LADA 55');

    // Control negativo: consulta vacía -> []
    assert.deepEqual(mod.searchCitiesAndLadas(''), []);

    // Validación de campos obligatorios del paso 3
    const validPayload = {
      planSlug: 'sip_starter',
      fullName: 'Ana Pérez',
      email: 'ana@ejemplo.mx',
      phone: '4421234567',
      password: 'Password123',
      rfc: 'PEAA800101XXX',
      razonSocial: 'Ana Pérez',
      regimenFiscal: '612',
      cp: '76000',
      correoFactura: 'facturas@ejemplo.mx',
      termsAccepted: true
    };
    assert.equal(mod.isAltaFormComplete(validPayload), true, 'Formulario completo debe habilitar submit');
    assert.equal(mod.isAltaFormComplete({ ...validPayload, termsAccepted: false }), false, 'Sin términos aceptados debe seguir deshabilitado');
    assert.equal(mod.isAltaFormComplete({ ...validPayload, cp: '760' }), false, 'Con CP incompleto debe seguir deshabilitado');
    assert.equal(mod.isAltaFormComplete({ ...validPayload, password: '123' }), false, 'Con password < 8 chars debe seguir deshabilitado');
    assert.equal(mod.isAltaFormComplete({ ...validPayload, planSlug: '' }), false, 'Sin plan_slug debe seguir deshabilitado');

    // Idempotency-Key determinista (sin contraseña)
    const k1 = mod.buildAltaIdempotencyKey('ana@ejemplo.mx', '527441001000', 'sip_starter');
    const k2 = mod.buildAltaIdempotencyKey('ANA@ejemplo.mx', '527441001000', 'sip_starter');
    const k3 = mod.buildAltaIdempotencyKey('otra@ejemplo.mx', '527441001000', 'sip_starter');
    assert.equal(k1, k2, 'Mismo alta debe generar la misma Idempotency-Key');
    assert.notEqual(k1, k3, 'Distinto correo debe generar distinta Idempotency-Key');
  });

  await runTest('9. Regresión rápida: POST /api/interno/limpiar-cuenta -> 401; GET / en portal.telvy.net -> 302 /login; vídeo con preload="metadata"', async () => {
    const resApi = await invokeAstroHandler(handler, { method: 'POST', url: '/api/interno/limpiar-cuenta' });
    assert.equal(resApi.status, 401);

    const resPortal = await invokeAstroHandler(handler, { url: '/', host: 'portal.telvy.net' });
    assert.equal(resPortal.status, 302);
    assert.equal(resPortal.headers.location, '/login');

    assert.ok(homeHtml.includes('preload="metadata"'), 'El vídeo del hero debe mantener preload="metadata"');
  });

  console.log(`\nResumen HOME-B: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
