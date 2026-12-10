#!/usr/bin/env bash
# GPI Plane: создаёт .env из .env.example — подставляет домен и генерирует случайные пароли.
# Существующий .env не перезаписывает. Пароли никуда не выводятся.
#
# Запуск: ./init-env.sh plane.gpi.kz
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

domain="${1:?usage: ./init-env.sh <domain>}"
if [ -e .env ]; then
  echo ".env уже есть — не перезаписываю" >&2
  exit 1
fi

umask 077
while IFS= read -r line || [ -n "$line" ]; do
  line="${line//__DOMAIN__/$domain}"
  while [[ "$line" == *__SECRET__* ]]; do
    line="${line/__SECRET__/$(openssl rand -hex 24)}"
  done
  printf '%s\n' "$line"
done < .env.example > .env

echo "Создан .env для $domain (права 600)"
