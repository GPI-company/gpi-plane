#!/usr/bin/env bash
# GPI Plane: разовая настройка сервера с правами root (запускать через sudo).
#   1) папка /opt/plane, владелец — пользователь, от имени которого работает Plane;
#   2) сайт nginx <домен> -> 127.0.0.1:<порт>;
#   3) сертификат Let's Encrypt (certbot, плагин nginx; продлевает уже настроенный certbot.timer).
#
# Трогает только свои файлы: /opt/plane и /etc/nginx/sites-{available,enabled}/<домен>.
# Каждое изменение nginx проверяется `nginx -t`; при ошибке наш сайт удаляется, nginx остаётся как был.
#
# Запуск: sudo bash server-setup-root.sh plane.gpi.kz azat [8090]
set -euo pipefail

usage="usage: sudo bash server-setup-root.sh <domain> <deploy-user> [port]"
domain="${1:?$usage}"
deploy_user="${2:?$usage}"
port="${3:-8090}"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
site="/etc/nginx/sites-available/$domain"
link="/etc/nginx/sites-enabled/$domain"
deploy_dir="/opt/plane"

[ "$(id -u)" -eq 0 ] || { echo "Нужно запускать через sudo" >&2; exit 1; }
id "$deploy_user" >/dev/null
[[ "$domain" =~ ^[a-z0-9.-]+$ ]] || { echo "Странное имя домена: $domain" >&2; exit 1; }
[[ "$port" =~ ^[0-9]+$ ]] || { echo "Порт должен быть числом: $port" >&2; exit 1; }
if [ -e "$site" ] || [ -e "$link" ]; then
  echo "$site уже существует — ничего не трогаю" >&2
  exit 1
fi
if ss -tlnH | awk '{print $4}' | grep -qE ":${port}\$"; then
  echo "Порт $port уже занят — выберите другой" >&2
  exit 1
fi

rollback() {
  rm -f "$link" "$site"
  if nginx -t 2>/dev/null; then systemctl reload nginx; fi
  echo "Ошибка: сайт $domain удалён из nginx, остальные сайты не тронуты" >&2
  exit 1
}

render() {  # $1 = шаблон, вывод в stdout
  sed -e "s/__DOMAIN__/$domain/g" -e "s/__PORT__/$port/g" "$1"
}

echo "== 1/4 Папка $deploy_dir"
if [ -d "$deploy_dir" ]; then
  echo "уже есть"
else
  group="$deploy_user"
  getent group gpi >/dev/null && group="gpi"
  install -d -o "$deploy_user" -g "$group" -m 2775 "$deploy_dir"
  echo "создана, владелец $deploy_user:$group"
fi

echo "== 2/4 nginx: временный сайт $domain (только порт 80, для выпуска сертификата)"
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
cat > "$tmp" <<EOF
# GPI Plane: временный конфиг для выпуска сертификата (server-setup-root.sh)
server {
    listen 80;
    listen [::]:80;
    server_name $domain;
    location / { return 301 https://\$host\$request_uri; }
}
EOF
install -m 644 "$tmp" "$site"
ln -s "$site" "$link"
nginx -t || rollback
systemctl reload nginx

echo "== 3/4 Сертификат Let's Encrypt для $domain"
certbot certonly --nginx -d "$domain" --non-interactive --agree-tos --keep-until-expiring || rollback

echo "== 4/4 nginx: полный сайт $domain -> 127.0.0.1:$port"
render "$here/nginx/plane.conf.template" > "$tmp"
install -m 644 "$tmp" "$site"
nginx -t || rollback
systemctl reload nginx

echo "Готово: https://$domain -> 127.0.0.1:$port"
