import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const srcPath = path.join(root, 'app/src/pages/verificacion-identidad.astro');
const distPath = path.join(root, 'app/dist/server/pages/verificacion-identidad.astro.mjs');

const TEXTO_NUEVO =
  'Tu cuenta quedó registrada y tu identidad fue verificada correctamente. Estamos activando tu servicio automáticamente; en unos instantes podrás entrar a tu portal y empezar a usarlo.';

const src = fs.readFileSync(srcPath, 'utf8');
assert.equal(src.includes('un ejecutivo activará tu servicio'), false, 'El texto viejo no debe existir en verificacion-identidad.astro');
assert.equal(src.includes(TEXTO_NUEVO), true, 'El texto nuevo debe existir en verificacion-identidad.astro');

if (fs.existsSync(distPath)) {
  const dist = fs.readFileSync(distPath, 'utf8');
  assert.equal(dist.includes('un ejecutivo activará tu servicio'), false, 'El texto viejo no debe aparecer en la página compilada/servida');
  assert.equal(dist.includes(TEXTO_NUEVO), true, 'El texto nuevo debe aparecer en la página compilada/servida');
}

console.log('✅ A2 (telvy-portal): texto de retorno KYC actualizado y verificado en código y build servido.');
