import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const APP_DIR = resolve(ROOT_DIR, 'app');
const TESTS_DIR = resolve(ROOT_DIR, 'tests');

const args = process.argv.slice(2);
const skipBuild = args.includes('--skip-build');
const onlyArg = args.find((a) => a.startsWith('--only='));
const onlySet = onlyArg
  ? new Set(
      onlyArg
        .slice('--only='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    )
  : null;

const pgPort = process.env.PGPORT || '5432';
const rawPgHost = process.env.PGHOST || '';
const effectivePgHost =
  !rawPgHost ||
  (rawPgHost.startsWith('/') && !existsSync(join(rawPgHost, `.s.PGSQL.${pgPort}`)))
    ? '127.0.0.1'
    : rawPgHost;

const childEnv = {
  ...process.env,
  ASTRO_TELEMETRY_DISABLED: '1',
  PGHOST: effectivePgHost,
  PGPORT: pgPort,
};

if (!skipBuild) {
  console.log('🔨 Compilando app Astro de Telvy Portal...');
  const buildRes = spawnSync('npm', ['--prefix', APP_DIR, 'run', 'build'], {
    cwd: ROOT_DIR,
    env: childEnv,
    stdio: 'inherit',
  });
  if (buildRes.status !== 0) {
    console.error('❌ Falló la compilación de app/');
    process.exit(1);
  }
}

const testFiles = readdirSync(TESTS_DIR)
  .filter((f) => f.endsWith('.ts'))
  .filter((f) => !onlySet || onlySet.has(f) || onlySet.has(f.replace(/\.ts$/, '')))
  .sort();

console.log(`\n🚀 Ejecutando suite completa de Telvy Portal (${testFiles.length} suites)...\n`);

let passed = 0;
let failed = 0;
const failedSuites = [];

for (const file of testFiles) {
  const filePath = join(TESTS_DIR, file);
  process.stdout.write(`▶ ${file}... `);
  const res = spawnSync(process.execPath, ['--experimental-strip-types', filePath], {
    cwd: ROOT_DIR,
    env: childEnv,
    encoding: 'utf8',
    timeout: 120000,
  });

  if (res.status === 0) {
    passed++;
    console.log('VERDE');
  } else {
    failed++;
    failedSuites.push(file);
    console.log(`ROJO (exit=${res.status ?? 'signal'})`);
    const tail = `${res.stderr || ''}\n${res.stdout || ''}`
      .trim()
      .split('\n')
      .slice(-10)
      .join('\n  ');
    if (tail) console.error(`  ${tail}`);
  }
}

console.log('\n====================================================================');
console.log(`RESUMEN FINAL: ${passed} VERDES | ${failed} ROJOS (total ${testFiles.length})`);
console.log('====================================================================');

if (failed > 0) {
  console.error(`\n❌ FALLARON ${failed}/${testFiles.length}: ${failedSuites.join(', ')}\n`);
  process.exit(1);
}
console.log(`\n🎉 TODAS LAS SUITES DE TELVY PORTAL PASARON EXITOSAMENTE (${passed}/${testFiles.length})\n`);
