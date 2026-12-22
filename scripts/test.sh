#!/usr/bin/env bash
# Lance les tests : scripts/test.sh [backend|frontend|e2e]
# Sans argument : backend + frontend. "e2e" demande que le site tourne en local.
set -euo pipefail
cd "$(dirname "$0")/.."

backend() {
  docker compose up -d --no-recreate --wait db minio
  # Base "postgres" et non "galerie" : sqlx y cree ses bases temporaires,
  # les donnees de developpement ne sont pas touchees.
  (cd backend && DATABASE_URL="${TEST_DATABASE_URL:-postgres://galerie:galerie@localhost:5433/postgres}" cargo test)
}
frontend() { (cd frontend && npx tsc -p tsconfig.json --noEmit && npm test); }
e2e() { (cd frontend && npm run test:e2e); }

case "${1:-all}" in
  backend) backend ;;
  frontend) frontend ;;
  e2e) e2e ;;
  all) backend; frontend ;;
  *) echo "Usage: scripts/test.sh [backend|frontend|e2e]" >&2; exit 2 ;;
esac
