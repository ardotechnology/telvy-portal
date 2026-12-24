#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

SKIP_PULL=false
SKIP_TESTS=false
TEST_ONLY=false
NO_CACHE=false

for arg in "$@"; do
  case "$arg" in
    --skip-pull)  SKIP_PULL=true ;;
    --skip-tests) SKIP_TESTS=true ;;
    --test-only)  TEST_ONLY=true ;;
    --no-cache)   NO_CACHE=true ;;
    -h|--help)
      echo "Uso: ./scripts/deploy_portal.sh [--skip-pull] [--skip-tests] [--test-only] [--no-cache]"
      exit 0
      ;;
    *)
      echo "❌ Opción desconocida: $arg"
      exit 1
      ;;
  esac
done

if [[ "$SKIP_PULL" == "false" ]]; then
  echo "▶ 1/4 Actualizando código (git pull --ff-only)..."
  if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
    echo "❌ Hay cambios locales sin commitear."
    exit 1
  fi
  git pull --ff-only origin main
fi

echo "▶ 2/4 Instalando dependencias de app/..."
npm --prefix app ci

if [[ "$SKIP_TESTS" == "false" ]]; then
  echo "▶ 3/4 Compilando Astro y ejecutando las 50 suites..."
  ASTRO_TELEMETRY_DISABLED=1 node scripts/run_all_tests.mjs
else
  echo "▶ 3/4 Compilando Astro (--skip-tests activo)..."
  ASTRO_TELEMETRY_DISABLED=1 npm --prefix app run build
fi

if [[ "$TEST_ONLY" == "true" ]]; then
  echo "✅ --test-only completado sin tocar contenedores."
  exit 0
fi

echo "▶ 4/4 Reconstruyendo y levantando contenedores Docker..."
if [[ "$NO_CACHE" == "true" ]]; then
  docker compose build --no-cache
  docker compose up -d
else
  docker compose up -d --build
fi

echo "✅ Deploy de Telvy Portal completado."
