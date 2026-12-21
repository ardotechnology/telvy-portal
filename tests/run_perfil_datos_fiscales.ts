import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PERFIL_PATH = path.join(ROOT, 'app/src/pages/perfil.astro');
const CATALOGO_PATH = path.join(ROOT, 'app/src/data/catalogos_fiscales.ts');
const MODAL_PATH = path.join(
  ROOT,
  'app/src/components/marketing/HomeOnboardingModal.astro'
);

const REGIMENES_ESPERADOS = [
  ['601', 'General de Ley Personas Morales'],
  ['603', 'Personas Morales con Fines no Lucrativos'],
  ['605', 'Sueldos y Salarios e Ingresos Asimilados'],
  ['606', 'Arrendamiento'],
  ['608', 'Demás ingresos'],
  ['612', 'Personas Físicas con Actividades Empresariales y Profesionales'],
  ['616', 'Sin obligaciones fiscales'],
  ['620', 'Sociedades Cooperativas de Producción'],
  ['621', 'Incorporación Fiscal'],
  ['622', 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras'],
  ['625', 'Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas'],
  ['626', 'Régimen Simplificado de Confianza (RESICO)'],
] as const;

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

await check('1. FASE ROJA: existen app/src/pages/perfil.astro y app/src/data/catalogos_fiscales.ts', () => {
  assert.ok(fs.existsSync(PERFIL_PATH), 'Falta app/src/pages/perfil.astro');
  assert.ok(fs.existsSync(CATALOGO_PATH), 'Falta app/src/data/catalogos_fiscales.ts');
});

await check('2. El catálogo compartido tiene exactamente las 12 opciones de régimen fiscal y el catálogo de uso de CFDI', async () => {
  assert.ok(fs.existsSync(CATALOGO_PATH), 'Falta app/src/data/catalogos_fiscales.ts');
  const mod = await import(CATALOGO_PATH);

  assert.ok(
    Array.isArray(mod.CATALOGO_REGIMENES_FISCALES),
    'Debe exportar CATALOGO_REGIMENES_FISCALES'
  );
  assert.equal(
    mod.CATALOGO_REGIMENES_FISCALES.length,
    12,
    'CATALOGO_REGIMENES_FISCALES debe tener exactamente 12 opciones'
  );

  for (let i = 0; i < REGIMENES_ESPERADOS.length; i++) {
    const [clave, descripcion] = REGIMENES_ESPERADOS[i];
    const actual = mod.CATALOGO_REGIMENES_FISCALES[i];
    assert.equal(actual.clave, clave, `Posición ${i}: clave esperada ${clave}`);
    assert.equal(
      actual.descripcion,
      descripcion,
      `Posición ${i} (${clave}): descripción exacta esperada`
    );
  }

  assert.ok(
    Array.isArray(mod.CATALOGO_USOS_CFDI),
    'Debe exportar CATALOGO_USOS_CFDI'
  );
  const clavesUso = new Set(mod.CATALOGO_USOS_CFDI.map((u: any) => u.clave));
  for (const claveObligatoria of ['G01', 'G03', 'I01', 'I08', 'D01', 'P01', 'S01']) {
    assert.ok(
      clavesUso.has(claveObligatoria),
      `CATALOGO_USOS_CFDI debe incluir ${claveObligatoria}`
    );
  }
});

await check('3. CONTROL POSITIVO: HomeOnboardingModal.astro importa el catálogo compartido y renderiza las mismas 12 opciones', async () => {
  const modalSrc = fs.readFileSync(MODAL_PATH, 'utf8');
  assert.match(
    modalSrc,
    /import\s*\{[^}]*CATALOGO_REGIMENES_FISCALES[^}]*\}\s*from\s*['"]\.\.\/\.\.\/data\/catalogos_fiscales['"]/,
    'HomeOnboardingModal.astro debe importar CATALOGO_REGIMENES_FISCALES desde ../../data/catalogos_fiscales'
  );
  assert.match(
    modalSrc,
    /<select[^>]*id="authRegimenFiscal"[^>]*>[\s\S]*?CATALOGO_REGIMENES_FISCALES\.map\(/,
    'El select #authRegimenFiscal del modal de alta debe renderizar las opciones desde CATALOGO_REGIMENES_FISCALES'
  );
  // Verificamos que al iterar produce exactamente las 12 opciones con sus values originales
  const mod = await import(CATALOGO_PATH);
  const renderizados = mod.CATALOGO_REGIMENES_FISCALES.map(
    (r: { clave: string; descripcion: string }) => `${r.clave} - ${r.descripcion}`
  );
  assert.deepEqual(
    renderizados,
    REGIMENES_ESPERADOS.map(([c, d]) => `${c} - ${d}`),
    'Las 12 opciones renderizadas en el modal deben coincidir exactamente con las originales'
  );
});

await check('4. perfil.astro usa PortalLayout, carga con obtenerDatosFiscalesSentinel y guarda contra POST /api/cuenta/datos-fiscales sin llamar a Sentinel directamente', () => {
  assert.ok(fs.existsSync(PERFIL_PATH), 'Falta app/src/pages/perfil.astro');
  const perfilSrc = fs.readFileSync(PERFIL_PATH, 'utf8');

  assert.match(perfilSrc, /import PortalLayout from ['"]\.\.\/layouts\/PortalLayout\.astro['"]/);
  assert.match(perfilSrc, /<PortalLayout\b/);
  assert.match(perfilSrc, /obtenerDatosFiscalesSentinel/);
  assert.match(perfilSrc, /CATALOGO_REGIMENES_FISCALES/);
  assert.match(perfilSrc, /CATALOGO_USOS_CFDI/);
  assert.match(perfilSrc, /\/api\/cuenta\/datos-fiscales/);

  // No llama a Sentinel directamente ni guarda con guardarDatosFiscalesSentinel
  assert.doesNotMatch(
    perfilSrc,
    /sentinel\.ardo\.group|\/api\/integracion\/datos-fiscales|guardarDatosFiscalesSentinel/,
    'perfil.astro no debe llamar a Sentinel directamente; debe guardar vía POST /api/cuenta/datos-fiscales'
  );
});

await check('5. perfil.astro NO toma cliente_username ni servidor de la URL ni los envía en el cuerpo', () => {
  assert.ok(fs.existsSync(PERFIL_PATH), 'Falta app/src/pages/perfil.astro');
  const perfilSrc = fs.readFileSync(PERFIL_PATH, 'utf8');

  assert.doesNotMatch(
    perfilSrc,
    /searchParams\.get\(\s*['"](cliente|cliente_username|servidor)['"]\s*\)/,
    'perfil.astro no debe leer cliente ni servidor desde la URL'
  );

  // Extraer el bloque del script cliente y confirmar que no envía cliente_username ni servidor en el cuerpo
  const scriptMatch = perfilSrc.match(/<script[\s\S]*?>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'perfil.astro debe incluir el script del formulario');
  const scriptBody = scriptMatch[1];
  assert.doesNotMatch(
    scriptBody,
    /\bcliente_username\b|['"]servidor['"]|\bservidor\s*:/,
    'El script de perfil.astro no debe enviar cliente_username ni servidor en el cuerpo'
  );
});

await check('6. perfil.astro incluye los 9 campos exactos, aviso de KYC pendiente, aviso de RFC genérico (616/S01) y bloqueo de guardado sin cambios', () => {
  assert.ok(fs.existsSync(PERFIL_PATH), 'Falta app/src/pages/perfil.astro');
  const perfilSrc = fs.readFileSync(PERFIL_PATH, 'utf8');

  for (const campo of [
    'tipo_persona',
    'rfc',
    'razon_social',
    'nombres',
    'apellidos',
    'nombre_comercial',
    'regimen_fiscal',
    'codigo_postal',
    'uso_cfdi_sat',
    'correo_facturacion',
  ]) {
    assert.match(
      perfilSrc,
      new RegExp(`name=["']${campo}["']`),
      `perfil.astro debe incluir el campo name="${campo}"`
    );
  }

  assert.match(perfilSrc, /usaRfcGenerico/, 'perfil.astro debe usar usaRfcGenerico');
  assert.match(perfilSrc, /XAXX010101000/, 'perfil.astro debe avisar sobre RFC genérico XAXX010101000');
  assert.match(perfilSrc, /616/, 'perfil.astro debe explicar ajuste a régimen 616');
  assert.match(perfilSrc, /S01/, 'perfil.astro debe explicar ajuste a uso S01');
  assert.match(perfilSrc, /esFichaFiscalPendiente|kyc_status/, 'perfil.astro debe avisar cuando kyc_status está pendiente');
  assert.match(perfilSrc, /disabled/, 'El botón de guardar debe arrancar deshabilitado si no hubo cambios');
});

console.log(`\nResultado: ${passed} pass, ${failed} fail`);
if (failed > 0) {
  process.exit(1);
}
