import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const LAYOUT_PATH = path.join(ROOT, 'app/src/layouts/PortalLayout.astro');
const INDEX_PATH = path.join(ROOT, 'app/src/pages/index.astro');
const HELPER_PATH = path.join(ROOT, 'app/src/lib/estado_linea_portal.ts');

const PAGINAS_CON_LAYOUT = [
  'app/src/pages/index.astro',
  'app/src/pages/perfil.astro',
  'app/src/pages/cuenta/alta.astro',
  'app/src/pages/cuenta/extensiones.astro',
  'app/src/pages/cuenta/comprar-did.astro',
  'app/src/pages/cuenta/baja.astro',
  'app/src/pages/cuenta/avisos.astro',
  'app/src/pages/cuenta/recargas.astro',
  'app/src/pages/cuenta/llamadas.astro',
];

let passed = 0;
let failed = 0;

async function check(nombre: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`✔ ${nombre}`);
  } catch (err: any) {
    failed += 1;
    console.error(`✖ ${nombre}`);
    console.error(`  ${err?.message || err}`);
  }
}

async function main() {
  const layoutSrc = fs.readFileSync(LAYOUT_PATH, 'utf8');
  const indexSrc = fs.readFileSync(INDEX_PATH, 'utf8');

  await check('1. FASE ROJA: PortalLayout.astro consulta estado real vía helper compartido cuando la página no pasa estadoLinea (en vez de caer a Sin datos)', () => {
    assert.ok(fs.existsSync(HELPER_PATH), 'Debe existir el helper compartido app/src/lib/estado_linea_portal.ts');
    assert.match(
      layoutSrc,
      /consultarEstadoLineaPortal/,
      'PortalLayout.astro debe invocar consultarEstadoLineaPortal cuando estadoLinea no viene por prop'
    );
    assert.match(
      layoutSrc,
      /estadoLinea\s*\?\?\s*\(?clienteId\s*\?\s*await\s+consultarEstadoLineaPortal\(clienteId\)/,
      'PortalLayout.astro debe respetar la prop estadoLinea y, si falta, resolver el estado real con consultarEstadoLineaPortal(clienteId)'
    );
  });

  await check('2. Regla única sin duplicación: index.astro consume derivarEstadoLinea del helper compartido', () => {
    assert.match(
      indexSrc,
      /from\s+['"]\.\.\/lib\/estado_linea_portal['"]/,
      'index.astro debe importar derivarEstadoLinea desde ../lib/estado_linea_portal'
    );
    assert.match(
      indexSrc,
      /derivarEstadoLinea\(/,
      'index.astro debe derivar estadoLinea llamando a derivarEstadoLinea(...)'
    );
    assert.match(
      indexSrc,
      /<PortalLayout[\s\S]*?estadoLinea=\{estadoLinea\}/,
      'CONTROL POSITIVO: index.astro debe seguir pasando estadoLinea={estadoLinea} a PortalLayout'
    );
  });

  await check('3. CONTROL POSITIVO: consultarEstadoLineaPortal devuelve activa, desactivada y error (nunca sin_datos ante fallo de la puerta)', async () => {
    assert.ok(fs.existsSync(HELPER_PATH), 'Falta app/src/lib/estado_linea_portal.ts');
    const mod = await import(pathToFileURL(HELPER_PATH).href);

    // (a) Línea activa (tiene extensión)
    const fetchActiva = (async (url: string) => {
      if (url.endsWith('/saldo')) return { ok: true, json: async () => ({ ok: true, saldo: { disponible: 100 } }) };
      if (url.endsWith('/extensiones')) return { ok: true, json: async () => ({ ok: true, extensiones: [{ id: '101' }] }) };
      if (url.endsWith('/troncales')) return { ok: true, json: async () => ({ ok: true, troncales: [] }) };
      return { ok: true, json: async () => ({ ok: true, dids: [] }) };
    }) as any;
    const estActiva = await mod.consultarEstadoLineaPortal('cli-1', { fetchFn: fetchActiva, gateUrl: 'http://gate.test', internalKey: 'k' });
    assert.equal(estActiva, 'activa', 'Cliente con extensión activa debe resolver a "activa"');

    // (b) Línea desactivada (sin extensiones, troncales ni DIDs activos; DID reservado no cuenta)
    const fetchDesactivada = (async (url: string) => {
      if (url.endsWith('/saldo')) return { ok: true, json: async () => ({ ok: true, saldo: { disponible: 0 } }) };
      if (url.endsWith('/extensiones')) return { ok: true, json: async () => ({ ok: true, extensiones: [] }) };
      if (url.endsWith('/troncales')) return { ok: true, json: async () => ({ ok: true, troncales: [] }) };
      return { ok: true, json: async () => ({ ok: true, dids: [{ estado_inventario: 'reservado', reservado: true }] }) };
    }) as any;
    const estDesactivada = await mod.consultarEstadoLineaPortal('cli-2', { fetchFn: fetchDesactivada, gateUrl: 'http://gate.test', internalKey: 'k' });
    assert.equal(estDesactivada, 'desactivada', 'Cliente sin servicios activos debe resolver a "desactivada"');

    // (c) CONTROL POSITIVO: puerta caída / error de red -> "error", nunca "sin_datos"
    const fetchCaida = (async () => {
      throw new Error('ECONNREFUSED');
    }) as any;
    const estError = await mod.consultarEstadoLineaPortal('cli-3', { fetchFn: fetchCaida, gateUrl: 'http://gate.test', internalKey: 'k' });
    assert.equal(estError, 'error', 'Cuando no se puede consultar la puerta debe devolver "error"');
  });

  await check('4. Censo de las 9 páginas que usan PortalLayout: todas pasan clienteId y reciben estado real', () => {
    const encontradas: string[] = [];
    function walk(dir: string) {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (e.name.endsWith('.astro')) {
          const src = fs.readFileSync(full, 'utf8');
          if (src.includes('<PortalLayout')) {
            encontradas.push(path.relative(ROOT, full));
          }
        }
      }
    }
    walk(path.join(ROOT, 'app/src/pages'));
    assert.deepEqual(
      encontradas.sort(),
      [...PAGINAS_CON_LAYOUT].sort(),
      'El conjunto de páginas que usan PortalLayout debe coincidir con las 9 esperadas'
    );

    for (const rel of PAGINAS_CON_LAYOUT) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.match(src, /<PortalLayout[\s\S]*?clienteId=\{/, `${rel} debe pasar clienteId a PortalLayout`);
    }
  });

  console.log(`\nResultado: ${passed} pass, ${failed} fail`);
  if (failed > 0) process.exit(1);
}

main();
