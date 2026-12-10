#!/usr/bin/env bash
# GPI Plane: обновление (и первый запуск).
#   1) забирает свежие конфиги из git (ветка gpi);
#   2) скачивает образы (наш web — из ghcr.io, остальные — официальные Plane);
#   3) пересоздаёт только те контейнеры, у которых изменился образ или конфиг.
# Затрагивает только проект compose gpi-plane.
#
# Запуск: ./update.sh
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

[ -f .env ] || { echo "Нет .env — сначала ./init-env.sh <domain>" >&2; exit 1; }

git pull --ff-only --quiet
docker compose pull --quiet
docker compose up -d --remove-orphans

# Убираем старые версии нашего образа web, которые больше не используются.
docker images ghcr.io/gpi-company/gpi-plane-web --filter dangling=true -q | xargs -r docker rmi >/dev/null 2>&1 || true

docker compose ps --format 'table {{.Service}}\t{{.Status}}'
