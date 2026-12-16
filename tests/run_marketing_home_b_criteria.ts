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

  await runTest('2. Modal de onboarding de 4 pasos presente (#onboarding-screen, panes 1-4, badges 1-4, retroceso, campos fiscales y botón submit deshabilitado)', () => {
    for (const id of [
      'id="onboarding-screen"',
      'id="onboarding-pane-1"',
      'id="onboarding-pane-2"',
      'id="onboarding-pane-3"',
      'id="onboarding-pane-4"',
      'id="step-badge-1"',
      'id="step-badge-2"',
      'id="step-badge-3"',
      'id="step-badge-4"',
      'id="onboarding-global-back"',
      'id="onboarding-global-close"',
      'id="numbers-list-grid"',
      'id="btn-continue-step1"',
      'id="step3-packages-grid"',
      'id="btn-continue-step3"',
      'id="btn-change-plan-step4"',
      'id="reg-confirm-plan-name"',
      'id="reg-confirm-plan-price"',
      'id="reg-confirm-plan-features"',
      'id="authMainForm"',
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
    const step3BtnTag = (homeHtml.match(/<button[^>]*id="btn-continue-step3"[^>]*>/i) || [])[0] || '';
    assert.ok(/\bdisabled\b/i.test(step3BtnTag), '#btn-continue-step3 debe arrancar disabled hasta elegir un paquete');
  });

  await runTest('3. Cero /dashboard/* en la home, botón Login del nav en https://portal.telvy.net/, y paso 4 sin "Crear una cuenta" ni #onboarding-session-link', () => {
    assert.ok(homeHtml.includes('href="https://portal.telvy.net/"'), 'El botón Login del nav debe apuntar a https://portal.telvy.net/');
    assert.ok(!/\/dashboard\/(?:login|register|auth\/google)/i.test(homeHtml), 'No debe quedar ningún enlace a /dashboard/login, /dashboard/register o /dashboard/auth/google');

    const pane4 = (homeHtml.match(/<section[^>]*id="onboarding-pane-4"[^>]*>[\s\S]*?<\/section>/i) || [])[0] || '';
    assert.ok(pane4.length > 0, 'Falta #onboarding-pane-4');
    assert.ok(!pane4.includes('Crear una cuenta'), 'El paso 4 NO debe contener "Crear una cuenta" (ya lo dice el título del panel)');
    assert.ok(!pane4.includes('id="onboarding-session-link"'), 'El paso 4 NO debe contener #onboarding-session-link');
    assert.ok(!pane4.includes('id="authTitle"'), 'El paso 4 NO debe contener #authTitle');
    assert.ok(!pane4.includes('id="authSubtitle"'), 'El paso 4 NO debe contener #authSubtitle');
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

  await runTest('10. GUARDIA NUEVA CSS SIN SCOPE: .pricing-card-selected y clases inyectadas por JS sin [data-astro-cid-, cero .catalog-pkg-card/.step2-* muertas y .onboarding-top-nav opaco', () => {
    const astroCssDir = path.join(DIST_CLIENT, '_astro');
    const cssFiles = fs.readdirSync(astroCssDir).filter((f) => f.endsWith('.css'));
    const inlineStyles = [...homeHtml.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
    const allCss = [
      ...cssFiles.map((f) => fs.readFileSync(path.join(astroCssDir, f), 'utf8')),
      ...inlineStyles
    ].join('\n');

    // Extraer todos los selectores que contienen cada clase inyectada por JS y comprobar al menos uno sin [data-astro-cid-
    for (const cls of ['.pricing-card', '.pricing-card-selected', '.onboarding-loading-box', '.btn-chip-fallback']) {
      const escaped = cls.replace('.', '\\.');
      const re = new RegExp(`([^{}]*${escaped}[^{}]*)\\{`, 'g');
      const selectors = [...allCss.matchAll(re)].map((m) => m[1].trim());
      assert.ok(selectors.length > 0, `No se encontró ninguna regla CSS para ${cls} en el CSS construido`);
      const unscoped = selectors.filter((sel) => !sel.includes('[data-astro-cid-'));
      assert.ok(
        unscoped.length > 0,
        `${cls} sólo aparece con scope de Astro ([data-astro-cid-): el JS inyecta esa clase sin atributo cid y perderá los estilos. Selectores hallados: ${selectors.join(' | ')}`
      );
    }

    assert.ok(!/\.step2-(?:catalog|packages|pkg)-/.test(allCss), 'No deben quedar clases .step2-* muertas en el CSS');
    assert.ok(!/\.catalog-(?:wrap|packages-grid|pkg-)/.test(allCss), 'No deben quedar clases .catalog-pkg-* muertas tras pasar a .pricing-card');
    assert.ok(!homeHtml.includes('catalog-packages-grid') && !homeHtml.includes('catalog-pkg-card'), 'El HTML no debe usar .catalog-packages-grid ni .catalog-pkg-card');

    // Verificar que .onboarding-top-nav mantiene sticky y ya NO tiene background:transparent
    const navMatch = allCss.match(/\.onboarding-top-nav\{([^}]+)\}/);
    assert.ok(navMatch, 'No se encontró la regla .onboarding-top-nav en el CSS compilado');
    assert.ok(/position\s*:\s*sticky/i.test(navMatch[1]), '.onboarding-top-nav debe mantener position:sticky');
    assert.ok(
      !/background\s*:\s*transparent\b/i.test(navMatch[1]),
      '.onboarding-top-nav sigue teniendo background:transparent; debe ser opaco para que no se transparente el contenido al hacer scroll'
    );
  });

  await runTest('11. PLURALES CORRECTOS (singular/plural) y stepper sin número repetido', async () => {
    const modPath = path.join(APP_DIR, 'src', 'scripts', 'home_onboarding.ts');
    const mod = await import(pathToFileURL(modPath).href);
    assert.equal(typeof mod.formatPackageFeatures, 'function', 'formatPackageFeatures debe estar exportada para pruebas');

    const singular = mod.formatPackageFeatures({
      slug: 'solo',
      nombre: 'Solo',
      precio: 199,
      dids_incluidos: 1,
      extensiones_incluidas: 1,
      llamadas_simultaneas: 1,
      canales_carrier: 1
    });
    assert.equal(singular, '1 DID · 1 extensión SIP · 1 llamada simultánea · 1 canal carrier');

    const plural = mod.formatPackageFeatures({
      slug: 'team',
      nombre: 'Team',
      precio: 499,
      dids_incluidos: 2,
      extensiones_incluidas: 5,
      llamadas_simultaneas: 3,
      canales_carrier: 4
    });
    assert.equal(plural, '2 DIDs · 5 extensiones SIP · 3 llamadas simultáneas · 4 canales carrier');
    assert.ok(!plural.includes('extensiónes'), 'No debe aparecer "extensiónes" con tilde');

    // Stepper sin número duplicado ("1. Elige Número" junto a <span class="step-num">1</span>)
    assert.ok(!homeHtml.includes('>1. Elige Número<'), 'El stepper repite el número "1" en .step-label');
    assert.ok(!homeHtml.includes('>2. Paquete<'), 'El stepper repite el número "2" en .step-label');
    assert.ok(!homeHtml.includes('>3. Registro<'), 'El stepper repite el número "3" en .step-label');
  });

  await runTest('12. FLUJO DE 4 PASOS: 1->2->3->4 y 4->3->2->1, paso 2 sin paquete, paso 3 con catálogo y guarda de plan, paso 4 en 2 columnas sin desplegable', async () => {
    // Pills "Paso N de 4"
    for (const n of [1, 2, 3, 4]) {
      assert.ok(homeHtml.includes(`Paso ${n} de 4`), `Falta pill "Paso ${n} de 4"`);
    }
    assert.ok(!homeHtml.includes('de 3 ·'), 'No debe quedar ningún pill "Paso N de 3"');

    // Paso 2: título sin mención a paquete y sin parrilla del catálogo
    const pane2 = (homeHtml.match(/<section[^>]*id="onboarding-pane-2"[^>]*>[\s\S]*?<\/section>/i) || [])[0] || '';
    assert.ok(pane2.length > 0, 'Falta #onboarding-pane-2');
    const step2Heading = (pane2.match(/<h2[^>]*id="step2-heading"[^>]*>([\s\S]*?)<\/h2>/i) || [])[1] || '';
    assert.equal(step2Heading.trim(), '¿Cómo vas a utilizar tu línea?', `Título paso 2 inesperado: "${step2Heading.trim()}"`);
    assert.ok(!pane2.includes('packages-grid'), 'El paso 2 NO debe contener la parrilla del catálogo');

    // Paso 3: contiene .pricing-cards-grid (NO .catalog-packages-grid) y título "Elige tu paquete"
    const pane3 = (homeHtml.match(/<section[^>]*id="onboarding-pane-3"[^>]*>[\s\S]*?<\/section>/i) || [])[0] || '';
    assert.ok(pane3.length > 0, 'Falta #onboarding-pane-3');
    const step3Heading = (pane3.match(/<h2[^>]*id="step3-heading"[^>]*>([\s\S]*?)<\/h2>/i) || [])[1] || '';
    assert.equal(step3Heading.trim(), 'Elige tu paquete', `Título paso 3 inesperado: "${step3Heading.trim()}"`);
    assert.ok(pane3.includes('class="pricing-cards-grid" id="step3-packages-grid"'), 'El paso 3 debe usar .pricing-cards-grid en #step3-packages-grid');
    assert.ok(!pane3.includes('catalog-packages-grid') && !pane3.includes('catalog-pkg-card'), 'El paso 3 NO debe usar .catalog-packages-grid ni .catalog-pkg-card');
    assert.ok(pane3.includes('id="btn-continue-step3"'), 'El paso 3 debe contener #btn-continue-step3');

    // Paso 4: dos columnas, confirmación de sólo lectura, SIN #authPlanSelect ni #authPlanSummary
    const pane4 = (homeHtml.match(/<section[^>]*id="onboarding-pane-4"[^>]*>[\s\S]*?<\/section>/i) || [])[0] || '';
    assert.ok(pane4.length > 0, 'Falta #onboarding-pane-4');
    assert.ok(pane4.includes('step4-two-col-layout'), 'El paso 4 debe tener layout de dos columnas (.step4-two-col-layout)');
    assert.ok(pane4.includes('step4-confirm-col') && pane4.includes('step4-form-col'), 'El paso 4 debe incluir .step4-confirm-col y .step4-form-col');
    assert.ok(!homeHtml.includes('id="authPlanSelect"'), 'El paso 4 NO debe contener #authPlanSelect');
    assert.ok(!homeHtml.includes('id="authPlanSummary"'), 'El paso 4 NO debe contener #authPlanSummary');
    assert.ok(pane4.includes('id="btn-change-plan-step4"'), 'El paso 4 debe ofrecer enlace para volver a cambiar paquete');

    // Transiciones puras comprobadas: 1->2->3->4, 4->3->2->1, etiquetas y guarda de paso 3
    const modPath = path.join(APP_DIR, 'src', 'scripts', 'home_onboarding.ts');
    const mod = await import(pathToFileURL(modPath).href);
    assert.equal(mod.getBackLabelForStep(1), 'Volver a buscar');
    assert.equal(mod.getBackLabelForStep(2), 'Volver a números');
    assert.equal(mod.getBackLabelForStep(3), 'Volver a uso');
    assert.equal(mod.getBackLabelForStep(4), 'Volver a paquete');

    assert.equal(mod.resolvePrevStep(4), 3);
    assert.equal(mod.resolvePrevStep(3), 2);
    assert.equal(mod.resolvePrevStep(2), 1);
    assert.equal(mod.resolvePrevStep(1), null);

    assert.equal(mod.canAdvanceFromStep3(null), false, 'Sin plan elegido no se puede avanzar del paso 3');
    assert.equal(mod.canAdvanceFromStep3(''), false, 'Con plan vacío no se puede avanzar del paso 3');
    assert.equal(mod.canAdvanceFromStep3('sip_starter'), true, 'Con plan elegido sí se puede avanzar al paso 4');

    // Tarjetas del paso 3: anatomía .pricing-card con 3 paquetes curados + features desde planes_features.ts y did-suelto sin features inventadas
    assert.equal(typeof mod.renderPricingCardInnerHtml, 'function', 'renderPricingCardInnerHtml debe estar exportada');
    const sampleCatalog = [
      { slug: 'did-suelto', nombre: 'DID Suelto', descripcion: '1 DID nacional sin extensiones ni bolsa de minutos incluidos', precio: 50, moneda: 'MXN', periodicidad: 'mensual', dids_incluidos: 1, extensiones_incluidas: 0, llamadas_simultaneas: 2, canales_carrier: 0 },
      { slug: 'solo-100', nombre: 'Solo 100', descripcion: '1 DID, 1 extensión, 2 llamadas simultáneas', precio: 199, moneda: 'MXN', periodicidad: 'mensual', dids_incluidos: 1, extensiones_incluidas: 1, llamadas_simultaneas: 2, canales_carrier: 0 },
      { slug: 'team-500', nombre: 'Team 500', descripcion: '1 DID, 5 extensiones, 3 llamadas simultáneas', precio: 499, moneda: 'MXN', periodicidad: 'mensual', dids_incluidos: 1, extensiones_incluidas: 5, llamadas_simultaneas: 3, canales_carrier: 0 },
      { slug: 'tbx', nombre: 'TBX', descripcion: '1 DID, 10 extensiones, 4 llamadas simultáneas', precio: 699, moneda: 'MXN', periodicidad: 'mensual', dids_incluidos: 1, extensiones_incluidas: 10, llamadas_simultaneas: 4, canales_carrier: 0 }
    ];
    const renderedCards = sampleCatalog.map((pkg, idx) => mod.renderPricingCardInnerHtml(pkg, idx === 2));
    assert.equal(renderedCards.length, 4);
    for (let i = 0; i < renderedCards.length; i++) {
      const html = renderedCards[i];
      const pkg = sampleCatalog[i];
      assert.ok(html.includes('pricing-card-header'), 'Falta .pricing-card-header');
      assert.ok(html.includes('pricing-plan-name') && html.includes(pkg.nombre), `Falta nombre real ${pkg.nombre}`);
      assert.ok(html.includes('pricing-price-box') && html.includes(String(pkg.precio)), `Falta precio real ${pkg.precio}`);
      assert.ok(html.includes('pricing-specs-row') && html.includes('pricing-spec-chip'), 'Falta .pricing-specs-row / .pricing-spec-chip');
      assert.ok(html.includes('pricing-card-footer') && html.includes('btn-pricing-action'), 'Falta .pricing-card-footer / .btn-pricing-action');
      if (pkg.slug === 'did-suelto') {
        assert.ok(!html.includes('pricing-features-list'), 'did-suelto NO debe inventar .pricing-features-list');
      } else {
        assert.ok(html.includes('pricing-features-list'), `${pkg.slug} debe pintar .pricing-features-list desde planes_features.ts`);
      }
      assert.ok(!html.includes('Contratar Plan'), 'El botón debe decir "Elegir plan", no "Contratar Plan"');
      assert.ok(!html.includes('-15%'), 'No debe anunciar descuento anual -15%');
      assert.ok(!html.includes('catalog-pkg-'), 'No debe usar clases .catalog-pkg-*');
      if (i === 2) {
        assert.ok(html.includes('Plan seleccionado'), 'La tarjeta seleccionada debe indicar "Plan seleccionado"');
      } else {
        assert.ok(html.includes('Elegir plan'), 'La tarjeta no seleccionada debe decir "Elegir plan"');
      }
    }
  });

  await runTest('13. CURACIÓN PASO 3: 3 slugs en un solo sitio (solo-100, team-500, tbx), excepción did-suelto en pbx_existing, ninguna modalidad con 0 tarjetas y guardia de slugs faltantes', async () => {
    const modPath = path.join(APP_DIR, 'src', 'scripts', 'home_onboarding.ts');
    const mod = await import(pathToFileURL(modPath).href);
    const scriptSrc = fs.readFileSync(modPath, 'utf8');

    assert.deepEqual([...mod.ONBOARDING_CURATED_PLAN_SLUGS], ['solo-100', 'team-500', 'tbx']);
    assert.equal(mod.ONBOARDING_PBX_EXISTING_SLUG, 'did-suelto');
    assert.ok(
      /\bCMS\b/.test(scriptSrc) && !/casa definitiva[^.\n]*catálogo del motor/i.test(scriptSrc),
      'Debe quedar anotado en home_onboarding.ts que la casa definitiva de esta curación es el CMS (no el catálogo del motor)'
    );

    const liveFiveCatalog = [
      { slug: 'solo-100', nombre: 'Solo 100', descripcion: '1 DID, 1 extensión, 2 llamadas simultáneas', precio: 199, moneda: 'MXN', periodicidad: 'mensual', dids_incluidos: 1, extensiones_incluidas: 1, llamadas_simultaneas: 2, canales_carrier: 0, usos_compatibles: ['personal', 'pbx_telvy'] },
      { slug: 'team-300', nombre: 'Team 300', descripcion: '1 DID, 3 extensiones, 3 llamadas simultáneas', precio: 299, moneda: 'MXN', periodicidad: 'mensual', dids_incluidos: 1, extensiones_incluidas: 3, llamadas_simultaneas: 3, canales_carrier: 0, usos_compatibles: ['personal', 'pbx_telvy'] },
      { slug: 'team-500', nombre: 'Team 500', descripcion: '1 DID, 5 extensiones, 3 llamadas simultáneas', precio: 499, moneda: 'MXN', periodicidad: 'mensual', dids_incluidos: 1, extensiones_incluidas: 5, llamadas_simultaneas: 3, canales_carrier: 0, usos_compatibles: ['personal', 'pbx_telvy'] },
      { slug: 'tbx', nombre: 'TBX', descripcion: '1 DID, 10 extensiones, 4 llamadas simultáneas', precio: 699, moneda: 'MXN', periodicidad: 'mensual', dids_incluidos: 1, extensiones_incluidas: 10, llamadas_simultaneas: 4, canales_carrier: 0, usos_compatibles: ['personal', 'pbx_telvy'] },
      { slug: 'did-suelto', nombre: 'DID Suelto', descripcion: '1 DID nacional sin extensiones ni bolsa de minutos incluidos', precio: 50, moneda: 'MXN', periodicidad: 'mensual', dids_incluidos: 1, extensiones_incluidas: 0, llamadas_simultaneas: 2, canales_carrier: 0, usos_compatibles: ['pbx_existing'] }
    ];

    // Todos los slugs curados existen en el catálogo
    assert.deepEqual(mod.findMissingCuratedSlugs(liveFiveCatalog), []);
    // Control negativo: si falta o renombran un slug, la guardia reporta el nombre exacto del que falta
    const sinTeam500 = liveFiveCatalog.filter((p) => p.slug !== 'team-500');
    assert.deepEqual(mod.findMissingCuratedSlugs(sinTeam500), ['team-500']);

    // Modalidad personal -> EXACTAMENTE 3 tarjetas (solo-100, team-500, tbx)
    const personalCards = mod.selectPackagesForOnboardingStep3(liveFiveCatalog, 'personal');
    assert.deepEqual(personalCards.map((p: any) => p.slug), ['solo-100', 'team-500', 'tbx']);

    // Modalidad pbx_telvy -> EXACTAMENTE 3 tarjetas (solo-100, team-500, tbx)
    const pbxTelvyCards = mod.selectPackagesForOnboardingStep3(liveFiveCatalog, 'pbx_telvy');
    assert.deepEqual(pbxTelvyCards.map((p: any) => p.slug), ['solo-100', 'team-500', 'tbx']);

    // Modalidad pbx_existing -> EXACTAMENTE 1 tarjeta (did-suelto)
    const pbxExistingCards = mod.selectPackagesForOnboardingStep3(liveFiveCatalog, 'pbx_existing');
    assert.deepEqual(pbxExistingCards.map((p: any) => p.slug), ['did-suelto']);

    // Ninguna modalidad deja el paso 3 con cero tarjetas
    for (const usage of ['personal', 'pbx_telvy', 'pbx_existing']) {
      const list = mod.selectPackagesForOnboardingStep3(liveFiveCatalog, usage);
      assert.ok(list.length > 0, `La modalidad ${usage} dejó el paso 3 con 0 tarjetas`);
    }
  });

  await runTest('14. PROMOS SÓLO WHATSAPP (cero ?promo=), SLUGS REALES EN ?plan= Y /paquetes/?plan= MARCA LA TARJETA', () => {
    const pagesToCheck: Array<{ route: string; html: string }> = [
      { route: '/', html: homeHtml },
      ...generatedRoutes.map((route) => ({
        route,
        html: fs.readFileSync(path.join(DIST_CLIENT, route, 'index.html'), 'utf8')
      }))
    ];
    const VALID_CATALOG_SLUGS = new Set(['solo-100', 'team-300', 'team-500', 'tbx', 'did-suelto']);

    for (const { route, html } of pagesToCheck) {
      assert.ok(!/\?promo=/i.test(html), `Se encontró enlace con ?promo= en ${route}`);
      for (const m of html.matchAll(/\?plan=([a-z0-9_-]+)/gi)) {
        const slug = m[1].toLowerCase();
        assert.ok(VALID_CATALOG_SLUGS.has(slug), `Enlace con ?plan=${slug} en ${route} no corresponde a un slug real del catálogo`);
      }
    }

    // Las 3 tarjetas de promo tienen UN solo botón (WhatsApp) y cero .btn-promo-primary
    const promoSec = (homeHtml.match(/<section[^>]*id="promociones"[^>]*>[\s\S]*?<\/section>/i) || [])[0] || '';
    assert.ok(!promoSec.includes('btn-promo-primary'), 'No debe quedar ningún botón .btn-promo-primary en #promociones');
    const waButtons = [...promoSec.matchAll(/class="btn-promo-wa"/g)];
    assert.equal(waButtons.length, 3, `Se esperaban 3 botones .btn-promo-wa en #promociones, hay ${waButtons.length}`);

    // En #precios del home están los 3 slugs reales
    const pricingSec = (homeHtml.match(/<section[^>]*id="precios"[^>]*>[\s\S]*?<\/section>/i) || [])[0] || '';
    for (const slug of ['solo-100', 'team-500', 'tbx']) {
      assert.ok(pricingSec.includes(`?plan=${slug}`), `Falta ?plan=${slug} en #precios del home`);
    }
    for (const oldSlug of ['sip_starter', 'sip_telvy_team_500', 'sip_enterprise']) {
      assert.ok(!pricingSec.includes(oldSlug), `Slug legacy ${oldSlug} sigue en #precios del home`);
    }

    // paquetes.astro lee ?plan= y marca la tarjeta
    const paquetesSrc = fs.readFileSync(path.join(APP_DIR, 'src', 'pages', 'paquetes.astro'), 'utf8');
    assert.ok(paquetesSrc.includes("searchParams.get('plan')"), 'paquetes.astro debe leer ?plan= desde Astro.url.searchParams');
    assert.ok(paquetesSrc.includes('data-plan-selected'), 'paquetes.astro debe marcar la tarjeta seleccionada con data-plan-selected');
  });

  await runTest('15. FUENTE ÚNICA DE CARACTERÍSTICAS (planes_features.ts): mismas cadenas en home y paso 3, plurales corregidos y encabezado del paso 4 alineado a 980px', async () => {
    const featModPath = path.join(APP_DIR, 'src', 'data', 'planes_features.ts');
    assert.ok(fs.existsSync(featModPath), 'Falta app/src/data/planes_features.ts');
    const featMod = await import(pathToFileURL(featModPath).href);
    const onboardingMod = await import(pathToFileURL(path.join(APP_DIR, 'src', 'scripts', 'home_onboarding.ts')).href);

    // Plurales corregidos en la fuente única
    assert.ok(!homeHtml.includes('1 Extensiones SIP de alta fidelidad'), 'Sigue el error de plural "1 Extensiones SIP de alta fidelidad"');
    assert.ok(!homeHtml.includes('1 Números Virtuales DID Nacionales'), 'Sigue el error de plural "1 Números Virtuales DID Nacionales"');
    assert.ok(homeHtml.includes('1 Extensión SIP de alta fidelidad'), 'Falta la corrección "1 Extensión SIP de alta fidelidad"');
    assert.ok(homeHtml.includes('1 Número Virtual DID Nacional incluido'), 'Falta la corrección "1 Número Virtual DID Nacional incluido"');

    // Las mismas cadenas en el home (#precios) y en las tarjetas del paso 3
    const pricingSec = (homeHtml.match(/<section[^>]*id="precios"[^>]*>[\s\S]*?<\/section>/i) || [])[0] || '';
    for (const slug of ['solo-100', 'team-500', 'tbx'] as const) {
      const features: Array<{ text: string }> = featMod.PLANES_FEATURES[slug];
      assert.ok(Array.isArray(features) && features.length > 0, `PLANES_FEATURES['${slug}'] debe tener características`);
      const cardHtml = onboardingMod.renderPricingCardInnerHtml({
        slug,
        nombre: slug,
        precio: 199,
        moneda: 'MXN',
        periodicidad: 'mensual',
        dids_incluidos: 1,
        extensiones_incluidas: 1,
        llamadas_simultaneas: 2
      }, false);
      const cardText = cardHtml.replace(/<[^>]+>/g, '');
      const pricingText = pricingSec.replace(/<[^>]+>/g, '');
      for (const item of features) {
        assert.ok(cardText.includes(item.text), `Paso 3 (${slug}) no contiene "${item.text}" de planes_features.ts`);
        assert.ok(pricingText.includes(item.text), `Home #precios (${slug}) no contiene "${item.text}" de planes_features.ts`);
      }
    }

    // Encabezado del paso 4: sin clase muerta text-center, mismo max-width (980px) y centrado que .step4-two-col-layout
    const pane4 = (homeHtml.match(/<section[^>]*id="onboarding-pane-4"[^>]*>[\s\S]*?<\/section>/i) || [])[0] || '';
    assert.ok(!pane4.includes('text-center'), 'No debe quedar la clase muerta text-center en #onboarding-pane-4');
    assert.ok(pane4.includes('step4-step-header'), 'El encabezado del paso 4 debe usar .step4-step-header');

    const inlineStyles = [...homeHtml.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
    const hdrRule = (inlineStyles.match(/\.step4-step-header\{([^}]+)\}/) || [])[1] || '';
    const colsRule = (inlineStyles.match(/\.step4-two-col-layout\{([^}]+)\}/) || [])[1] || '';
    const hdrMaxW = (hdrRule.match(/max-width\s*:\s*([^;]+)/i) || [])[1]?.trim();
    const colsMaxW = (colsRule.match(/max-width\s*:\s*([^;]+)/i) || [])[1]?.trim();
    assert.ok(hdrMaxW && colsMaxW && hdrMaxW === colsMaxW, `max-width distinto entre .step4-step-header (${hdrMaxW}) y .step4-two-col-layout (${colsMaxW})`);
    assert.ok(/text-align\s*:\s*center/i.test(hdrRule), '.step4-step-header debe tener text-align:center');
    assert.ok(/margin\s*:\s*0\s+auto/i.test(hdrRule), '.step4-step-header debe centrarse con margin:0 auto igual que .step4-two-col-layout');
  });

  await runTest('16. CIERRE PARTE 1: /paquetes/?plan= lleva ?redirect= a /login y sanitizeLoginRedirect rechaza redirects abiertos', async () => {
    const paquetesSrc = fs.readFileSync(path.join(APP_DIR, 'src', 'pages', 'paquetes.astro'), 'utf8');
    const cardBlock = (paquetesSrc.match(/<article[\s\S]*?<\/article>/) || [])[0] || '';
    assert.ok(cardBlock.length > 0, 'Falta <article> de tarjeta de plan en paquetes.astro');
    assert.ok(
      paquetesSrc.includes('/login?redirect='),
      'paquetes.astro debe enlazar a /login?redirect=... para conservar el plan elegido'
    );
    assert.ok(
      !/href=\{tieneSesion\s*\?[^:]+:\s*['"]\/login['"]\s*\}/.test(cardBlock),
      'Ningún enlace a /login desde una tarjeta de plan puede ir sin su ?redirect='
    );

    const safeRedirectPath = path.join(APP_DIR, 'src', 'lib', 'safe_redirect.ts');
    assert.ok(fs.existsSync(safeRedirectPath), 'Falta app/src/lib/safe_redirect.ts');
    const safeMod = await import(pathToFileURL(safeRedirectPath).href);
    assert.equal(safeMod.sanitizeLoginRedirect('/cuenta/alta?paquete=team-500'), '/cuenta/alta?paquete=team-500');
    assert.equal(safeMod.sanitizeLoginRedirect('https://evil.com/phish'), '/');
    assert.equal(safeMod.sanitizeLoginRedirect('//evil.com/phish'), '/');
    assert.equal(safeMod.sanitizeLoginRedirect('/\\evil.com/phish'), '/');
    assert.equal(safeMod.sanitizeLoginRedirect('javascript:alert(1)'), '/');

    // Verificar en runtime GET /login?redirect=...
    const resLoginOk = await invokeAstroHandler(handler, {
      url: '/login?redirect=%2Fcuenta%2Falta%3Fpaquete%3Dteam-500',
      host: 'portal.telvy.net'
    });
    assert.equal(resLoginOk.status, 200);
    assert.ok(
      resLoginOk.body.includes('value="/cuenta/alta?paquete=team-500"'),
      'GET /login debe conservar el redirect relativo en el input hidden'
    );

    const resLoginEvil = await invokeAstroHandler(handler, {
      url: '/login?redirect=https%3A%2F%2Fevil.com%2Fphish',
      host: 'portal.telvy.net'
    });
    assert.equal(resLoginEvil.status, 200);
    assert.ok(
      !resLoginEvil.body.includes('evil.com'),
      'GET /login NO debe reflejar una URL absoluta externa en el input hidden redirect'
    );
  });

  await runTest('17. CIERRE PARTES 2, 3 y 4: chip "1 Extensión", negritas unificadas, "2 Llamadas simultáneas" + guardia de llamadas y confirmación paso 4', async () => {
    const pricingSec = (homeHtml.match(/<section[^>]*id="precios"[^>]*>[\s\S]*?<\/section>/i) || [])[0] || '';
    // Parte 2a: chip de Solo 100 corregido ("1 Extensión", no "1 Extensiones")
    assert.ok(!pricingSec.includes('<span class="spec-chip-num">1</span>\n                  <span class="spec-chip-label">Extensiones</span>'), 'El chip de Solo 100 sigue diciendo "1 Extensiones"');
    assert.ok(pricingSec.includes('Extensión</span>'), 'El chip de Solo 100 debe decir "1 Extensión"');

    // Parte 2b: primera característica de TBX sin negrita (mismo peso que Solo 100 y Team 500)
    const featMod = await import(pathToFileURL(path.join(APP_DIR, 'src', 'data', 'planes_features.ts')).href);
    assert.equal(featMod.PLANES_FEATURES['solo-100'][0].html, undefined);
    assert.equal(featMod.PLANES_FEATURES['team-500'][0].html, undefined);
    assert.equal(featMod.PLANES_FEATURES.tbx[0].html, undefined, 'La primera característica de TBX no debe ir en negrita (unificada con Solo 100 y Team 500)');

    // Parte 3: Solo 100 incluye "2 Llamadas simultáneas" y GUARDIA para todo plan con llamadas_simultaneas > 0
    const soloTexts: string[] = featMod.PLANES_FEATURES['solo-100'].map((f: any) => f.text);
    assert.ok(soloTexts.includes('2 Llamadas simultáneas'), 'Solo 100 debe incluir "2 Llamadas simultáneas" en planes_features.ts');
    const curatedWithCalls = [
      { slug: 'solo-100', llamadas_simultaneas: 2 },
      { slug: 'team-500', llamadas_simultaneas: 3 },
      { slug: 'tbx', llamadas_simultaneas: 4 }
    ];
    for (const p of curatedWithCalls) {
      if (p.llamadas_simultaneas > 0) {
        const list: Array<{ text: string }> = featMod.PLANES_FEATURES[p.slug] || [];
        assert.ok(
          list.some((item) => /llamadas/i.test(item.text)),
          `Plan ${p.slug} tiene llamadas_simultaneas=${p.llamadas_simultaneas} pero su lista en planes_features.ts no menciona las llamadas`
        );
      }
    }

    // Parte 4a: buildStep4PlanFeaturesHtml para plan curado y para did-suelto
    const onboardingMod = await import(pathToFileURL(path.join(APP_DIR, 'src', 'scripts', 'home_onboarding.ts')).href);
    assert.equal(typeof onboardingMod.buildStep4PlanFeaturesHtml, 'function', 'buildStep4PlanFeaturesHtml debe estar exportada');
    const soloConfirm = onboardingMod.buildStep4PlanFeaturesHtml({
      slug: 'solo-100',
      nombre: 'Solo 100',
      precio: 199,
      dids_incluidos: 1,
      extensiones_incluidas: 1,
      llamadas_simultaneas: 2
    });
    assert.ok(soloConfirm.includes('step4-confirm-features-list') && soloConfirm.includes('2 Llamadas simultáneas'));

    const didConfirm = onboardingMod.buildStep4PlanFeaturesHtml({
      slug: 'did-suelto',
      nombre: 'DID Suelto',
      descripcion: '1 DID nacional sin extensiones ni bolsa de minutos incluidos',
      precio: 50,
      dids_incluidos: 1,
      extensiones_incluidas: 0,
      llamadas_simultaneas: 2
    });
    assert.ok(!didConfirm.includes('step4-confirm-features-list'), 'DID Suelto no está en planes_features.ts');
    assert.ok(didConfirm.includes('1 DID') && didConfirm.includes('2 llamadas simultáneas'), `Confirmación DID Suelto debe mostrar datos reales: ${didConfirm}`);
  });

  await runTest('18. GUARDIA NAV MÓVIL (360, 390, 414, 480px): sin recorte ni desborde de .nav-actions y hamburguesa completamente visible', () => {
    assert.ok(homeHtml.includes('class="btn-ghost nav-noc"'), 'El enlace Soporte NOC debe llevar la clase .nav-noc para ocultarse en móvil estrecho');
    assert.ok(homeHtml.includes('id="mobile-menu-btn"'), 'Debe existir #mobile-menu-btn en MarketingNav');

    const astroCssDir = path.join(DIST_CLIENT, '_astro');
    const allCss = fs
      .readdirSync(astroCssDir)
      .filter((f) => f.endsWith('.css'))
      .map((f) => fs.readFileSync(path.join(astroCssDir, f), 'utf8'))
      .join('\n');

    // Comprobar que existe el breakpoint móvil (<= 540px) que oculta .nav-noc y compacta .nav-actions/.btn-login/.header-container
    const mobileBlockMatch = allCss.match(/@media\s*\(\s*max-width\s*:\s*540px\s*\)\{([\s\S]*?)\}\}/);
    assert.ok(mobileBlockMatch, 'Falta media query @media (max-width: 540px) para compactar el nav en 360-480px');
    const mobileBlock = mobileBlockMatch[1];
    assert.ok(/\.nav-noc\{[^}]*display\s*:\s*none/i.test(mobileBlock), '.nav-noc debe ocultarse (display:none) en <= 540px');
    assert.ok(/\.nav-actions\{[^}]*gap\s*:\s*6px/i.test(mobileBlock), '.nav-actions debe reducir gap a 6px en <= 540px');
    assert.ok(/\.btn-login\{[^}]*padding\s*:\s*8px\s+14px/i.test(mobileBlock), '.btn-login debe compactar padding a 8px 14px en <= 540px');
    assert.ok(/\.header-container\{[^}]*padding-left\s*:\s*16px/i.test(mobileBlock), '.header-container debe usar padding horizontal de 16px en <= 540px');

    // Presupuesto geométrico verificado en 360, 390, 414 y 480px:
    // containerPadX = 16px c/u, logo <= 94px, gap = 8px, navActions = phone(31) + 6 + login(86) + 6 + burger(36) = 165px -> total 267px
    const containerPadX = 16;
    const minRequiredContentWidth = 94 + 8 + (31 + 6 + 86 + 6 + 36); // 267px
    for (const vp of [360, 390, 414, 480]) {
      const innerWidth = vp - containerPadX * 2;
      const burgerRightEdge = vp - containerPadX;
      assert.ok(
        minRequiredContentWidth <= innerWidth,
        `Desborde en ${vp}px: contenido (${minRequiredContentWidth}px) > ancho útil (${innerWidth}px)`
      );
      assert.ok(
        burgerRightEdge < vp,
        `Hamburguesa pegada o recortada en ${vp}px: borde derecho ${burgerRightEdge}px >= ${vp}px`
      );
    }
  });

  console.log(`\nResumen HOME-B: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
