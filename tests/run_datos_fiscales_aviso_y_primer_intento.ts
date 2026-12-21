import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const perfilSrc = fs.readFileSync(
  path.join(process.cwd(), 'app/src/pages/perfil.astro'),
  'utf8'
);

const avisoRe =
  /Los cambios aplican a las próximas facturas; las ya emitidas conservan los datos con los que se generaron\./gi;

// 1) El aviso aparece exactamente UNA sola vez en /perfil (no duplicado)
const ocurrencias = perfilSrc.match(avisoRe) || [];
assert.equal(
  ocurrencias.length,
  1,
  `El aviso debe aparecer exactamente 1 vez en perfil.astro, pero apareció ${ocurrencias.length}`
);

// CONTROL POSITIVO: si alguien vuelve a quitar el aviso, la detección cae a 0 (fallaría la aserción)
const sinAviso = perfilSrc.replace(avisoRe, '');
assert.equal(
  (sinAviso.match(avisoRe) || []).length,
  0,
  'CONTROL POSITIVO: al retirar el aviso del fuente la detección debe dar 0'
);

// 2) El aviso vive como elemento propio visible junto al botón de guardar en .perfil-actions
const actionsMatch = perfilSrc.match(
  /<div class="perfil-actions">([\s\S]*?)<\/div>\s*<\/form>/
);
assert.ok(actionsMatch, 'Debe existir el bloque .perfil-actions del formulario en perfil.astro');
assert.match(actionsMatch[1], /id="perfilScopeNotice"/);
assert.match(actionsMatch[1], /id="perfilBtnGuardar"/);
assert.match(actionsMatch[1], avisoRe);

// 3) Feedback visible y sincronización tras guardar se mantienen intactas en perfil.astro
assert.match(perfilSrc, /id="perfilFeedback"/);
assert.match(perfilSrc, /Tus datos fiscales se guardaron correctamente\./);
assert.match(perfilSrc, /if \(data\.cliente\)/);

console.log('✅ PORTAL AVISO VISIBLE Y CONFIRMACION DATOS FISCALES (/perfil) PASSED');
