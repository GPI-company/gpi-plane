# Plane GPI — развёртывание

Трекер задач для сотрудников GPI на основе [Plane](https://github.com/makeplane/plane) Community Edition v1.5.1 (AGPL-3.0).

## Что изменено относительно Plane

Только фронтенд (`apps/web`), бэкенд и база — официальные:

- управление колонками прямо с доски (админы проекта): добавить, переименовать, удалить с переносом задач, перетаскивать, отметка «Задачи здесь выполнены», «Сделать колонкой по умолчанию»;
- страница «Статистика» у каждого проекта (админы): задачи по колонкам, по сотрудникам, просроченные;
- «Доска» у каждого проекта (админы и участники): совместная доска для штурмов на [Excalidraw](https://github.com/excalidraw/excalidraw) (MIT) со стикерами, работа в реальном времени. Хранится как скрытая страница Plane и синхронизируется через штатный сервис `live`.

Код: `apps/web/components/gpi/`, правки в файлах Plane помечены комментарием `GPI:`.

## Как устроено

```
git push в ветку gpi
  → GitHub Actions: тесты + сборка образа web
  → ghcr.io/gpi-company/gpi-plane-web:latest (и :sha-xxxxxxx)
  → на сервере ./update.sh забирает новый образ и перезапускает контейнер web
```

GitHub не имеет доступа к серверу: сервер сам скачивает публичный образ.

На сервере:

| Что                    | Где                                                                          |
| ---------------------- | ---------------------------------------------------------------------------- |
| Конфиги                | `/opt/plane/repo/gpi-deploy` (этот каталог, git-клон ветки `gpi`)            |
| Секреты                | `/opt/plane/repo/gpi-deploy/.env` (права 600, в git не попадает)             |
| Порт                   | только `127.0.0.1:8090` (`LISTEN_HTTP_PORT`), наружу — nginx сервера с HTTPS |
| Контейнеры, сети, тома | проект compose `gpi-plane`, префикс `gpi-plane-`                             |
| Память                 | лимиты на каждый контейнер в `docker-compose.override.yml`, реально ~1,1 ГБ  |

## Первая установка

```bash
# 1. root: папка /opt/plane, сайт nginx, сертификат (пароль sudo вводится один раз)
sudo bash server-setup-root.sh plane.gpi.kz <пользователь> 8090

# 2. без root: конфиги и запуск
git clone --depth 1 --branch gpi --filter=blob:none --sparse https://github.com/GPI-company/gpi-plane.git /opt/plane/repo
cd /opt/plane/repo && git sparse-checkout set gpi-deploy && cd gpi-deploy
./init-env.sh plane.gpi.kz
./update.sh
```

После запуска: открыть `https://plane.gpi.kz/god-mode/`, создать администратора, настроить почту (SMTP).

## Обновление

```bash
cd /opt/plane/repo/gpi-deploy && ./update.sh
```

Откат на прошлую сборку: в `.env` указать `GPI_WEB_TAG=sha-xxxxxxx` (список тегов: GitHub → Packages → gpi-plane-web) и снова `./update.sh`.

## Полезное

```bash
docker compose ps                 # состояние
docker stats --no-stream          # память
docker compose logs -f api        # логи сервиса
```

Бэкап: том `gpi-plane_pgdata` (база, `pg_dump`) и `gpi-plane_uploads` (файлы).
