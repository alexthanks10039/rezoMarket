# Базы PostgreSQL и миграции

## Разделение баз данных

Локальный Docker-стек использует один сервер PostgreSQL 16 с pgvector и две отдельные базы:

| База | Владелец | Назначение |
|---|---|---|
| `svet_ai_db` | `svet` | Данные REZO MARKET: каталог, импорт Kaspi, CMS, заказы, CRM, аналитика и настройки |
| `vendure_db` | `vendure` | Коммерческие данные Vendure: товары, варианты, коллекции, клиенты, заказы и медиа |
| `postgres` | `postgres` | Служебная база PostgreSQL |

Таблицы каталога REZO находятся в `svet_ai_db`. Не выполняйте запросы к `shop_products` в базах `postgres` или `vendure_db`.

## Автоматическое применение миграций в Docker

Сервис `backend-svet` запускается командой:

```sh
node src/migrate.js && node src/index.js
```

SQL-файлы монтируются только для чтения из `database/migrations` в `/app/migrations`. Исполнитель сериализует запуск advisory lock, применяет пронумерованные файлы по порядку, выполняет каждый файл в транзакции и сохраняет имя файла с SHA-256 в `public.app_schema_migrations`.

Параметры подключения формируются из `SVET_DB_USER`, `SVET_DB_PASSWORD` и `SVET_DB_NAME`. По умолчанию: `svet`, `svet`, `svet_ai_db`. Vendure подключается отдельно к `vendure_db`.

## Vercel и удалённая БД

Vercel импортирует Express-приложение через `api/index.js`. Docker entrypoint с `node src/migrate.js` при таком способе запуска не исполняется автоматически. Поэтому успешный Vercel deployment не означает, что миграции применены к Preview или Production БД.

**Перед ручным применением миграций к удалённой БД:**

1. Уточните в Vercel Settings → Environment Variables значение и область действия `DATABASE_URL` (не публикуйте саму строку).
2. Создайте резервную копию целевой БД через `pg_dump`.
3. Убедитесь, что `EXPECTED_DATABASE_NAME` совпадает с `current_database()`. Runner откажется работать с другой БД.
4. Получите переменные Preview локально: `vercel env pull .env.preview.local --environment=preview`.
5. После проверки backup примените миграции командой:
   `node --env-file=.env.preview.local "BOT TG/backend/src/migrate.js"`.
6. Проверьте `/health/deep`, затем API каталога, фильтров и корзины.

Не выполняйте эту процедуру для Production, пока отдельно не проверены backup и целевая база. Не переносите Preview DATABASE_URL в Production и наоборот.

## Проверка локальной БД

Из корня репозитория в PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File infra/verify-database.ps1
```

Скрипт только читает состояние БД. Он проверяет базу магазина, базу Vendure и deep health backend. Он не доказывает, что товары Kaspi уже импортированы.

## Безопасность данных

- Миграции не удаляют Docker volumes и не выполняют сброс базы.
- Не запускайте `docker compose down -v` при обычном обновлении.
- Перед обновлением существующей БД сделайте резервную копию.
- Проверяйте создание с нуля и обновление старой схемы на отдельной тестовой БД.
- Не применяйте миграции магазина к базе Vendure.
- Уже применённые SQL-файлы не редактируйте: для исправлений создавайте следующую миграцию.

## Текущий статус проверки

GitHub Actions проверяет миграции на временной PostgreSQL с pgvector. Это не проверка локальных баз пользователя и не проверка удалённой БД Vercel.

Инцидент с отсутствующими полями `publication_status` и `price_observed_at` описан в [preview-database-incident.md](./preview-database-incident.md). Миграция 014 добавлена как безопасное дополнение, но удалённая БД считается исправленной только после backup, применения миграций и повторной проверки API.
