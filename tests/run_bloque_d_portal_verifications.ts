/**
 * Verificación automatizada de Bloque D en portal-telvy
 */
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

async function main() {
  console.log('========================================================================');
  console.log('  VERIFICACIÓN PORTAL — BLOQUE D: RETENCIÓN DE DIDs POR 15 DÍAS        ');
  console.log('========================================================================\n');

  // 1. Verificar index.astro y estado_linea_portal.ts
  const indexPath = path.resolve(process.cwd(), 'app/src/pages/index.astro');
  const indexContent = fs.readFileSync(indexPath, 'utf-8');
  const estadoLineaPath = path.resolve(process.cwd(), 'app/src/lib/estado_linea_portal.ts');
  const estadoLineaContent = fs.readFileSync(estadoLineaPath, 'utf-8');

  console.log('1. Verificando template index.astro y estado_linea_portal.ts...');
  assert.ok(
    indexContent.includes('derivarEstadoLinea'),
    'index.astro debe importar derivarEstadoLinea'
  );
  assert.ok(
    indexContent.includes('pill-warn'),
    'index.astro debe definir y usar la clase CSS .pill-warn'
  );
  assert.ok(
    estadoLineaContent.includes('didsActivos = filtrarDidsActivos'),
    'estado_linea_portal.ts debe filtrar DIDs activos con filtrarDidsActivos'
  );
  console.log('   ✅ index.astro y estado_linea_portal.ts cumplen con los requisitos de Bloque D.');

  // 2. Verificar cuenta/baja.astro: texto de advertencia actualizado
  const bajaPath = path.resolve(process.cwd(), 'app/src/pages/cuenta/baja.astro');
  const bajaContent = fs.readFileSync(bajaPath, 'utf-8');

  console.log('2. Verificando advertencia en cuenta/baja.astro...');
  const fraseEsperada = 'Tus números quedan reservados 15 días. Después vuelven al inventario y otra persona puede contratarlos.';
  assert.ok(
    bajaContent.includes(fraseEsperada),
    `cuenta/baja.astro debe contener la advertencia exacta:\n"${fraseEsperada}"`
  );
  console.log('   ✅ cuenta/baja.astro tiene la advertencia de retención de 15 días.');

  console.log('\n========================================================================');
  console.log('  TODAS LAS VERIFICACIONES DEL PORTAL BLOQUE D APROBADAS (100% OK)     ');
  console.log('========================================================================');
}

main().catch(err => {
  console.error('❌ Error en verificación:', err);
  process.exit(1);
});
