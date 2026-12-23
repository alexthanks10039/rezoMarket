# Рабочая точка остановки: 23.12.2026

Этот документ фиксирует фактическое состояние проекта на момент паузы. Он нужен, чтобы продолжить работу с текущей точки, не повторяя уже выполненные действия и не принимая незавершённые проверки за успешные.

## Где находится работа

- Репозиторий: https://github.com/alexthanks10039/rezoMarket
- Рабочая ветка: `fix/catalog-db-migrations-and-vendure-sync`
- Основная ветка: `main`. Изменения рабочей ветки в `main` не переносились.
- Последний code commit, проверенный полным isolated QA: `3a241f9f64060c8ccf0ccb046592fdaf087da4be` (`test(integration): read customer id from profile response body`). После исходного `c7949bb...` в код внесены исправления checkout provider, сохранения Vendure metadata, чтения persistent orders из PostgreSQL, выдачи customer ID в профиле и тестовой ссылки на profile response.
- Ветка содержит изменения по миграциям PostgreSQL, health-check БД, запуску backend и синхронизации каталога. Не переключать проект на `main`, если цель — продолжить эту работу.

## Что уже изменено в рабочей ветке

1. Добавлен runner SQL-миграций `BOT TG/backend/src/migrate.js`: повторные попытки подключения, advisory lock, таблица учёта миграций и SHA-256 checksums, выполнение миграций в транзакциях и проверка критичных таблиц.
2. Backend «Свет» запускает миграции до старта API: `node src/migrate.js && node src/index.js`.
3. SQL-миграции монтируются в контейнер read-only из `database/migrations`.
4. В `BOT TG/backend/src/shop/db.js` добавлены расширенные проверки состояния схемы и пула подключений.
5. Deep health backend включает состояние БД, отсутствующие таблицы/колонки, статус pgvector и число применённых миграций.
6. Исправлена защита повторного создания constraint в `004_kaspi_catalog_import.sql`.
7. Восстановлена загрузка локального `.env` через `dotenv/config`.
8. Обновлены Compose-настройки и пример переменных окружения.
9. Добавлен read-only скрипт проверки `infra/verify-database.ps1`.
10. Добавлена инструкция по базам и миграциям: [database-operations.md](database-operations.md).
11. Checkout quote теперь отдаёт приоритет Vendure; Neon используется как fallback только в окружениях без Vendure.
12. P3 сохраняет и возвращает `vendureOrderId`, `vendureOrderCode`, `vendureOrderState`, `vendureCurrencyCode` и `vendureTotalWithTax` в persistent order metadata.
13. Admin commerce endpoint загружает заказ из PostgreSQL и обновляет Vendure metadata, а не полагается только на in-memory store.
14. Account profile возвращает `customer.id`; интеграционный тест обращается к правильному `profile.body.customer.id`.

Это перечень изменений исходников и конфигурации. Он сам по себе не подтверждает, что миграции уже выполнены в локальной базе пользователя.

## Проверки GitHub Actions

Последний полный успешный прогон: [REZO MARKET isolated QA #51366864937](https://github.com/alexthanks10039/rezoMarket/actions/runs/51366864937), commit `3a241f9f64060c8ccf0ccb046592fdaf087da4be`.

| Этап | Результат |
|---|---|
| Backend unit tests (три повтора) | Успешно |
| Проверка синтаксиса всех tracked JavaScript modules | Успешно |
| Компиляционная проверка Python | Успешно |
| Проверка Postgres init script | Успешно |
| Валидация isolated Docker Compose | Успешно |
| Запуск disposable REZO stack и ожидание сервисов | Успешно |
| Полный checkout/account journey | Успешно |
| Очистка disposable контейнеров и volumes | Успешно |

E2E test suite: **16/16 passed, 0 failed** (15 сценариев + родительский suite). Проверены:
- seed каталога Vendure, database-backed listing и поиск выбранного SKU;
- checkout quote через Vendure;
- создание Vendure Draft Order и сохранение ID/code/state/currency;
- idempotency и отдельный заказ для второго checkout с тем же телефоном;
- ограничение истории заказов customer token;
- OTP, профиль, адреса и favorites;
- cart recovery consent, order tracking и Telegram dry-run notification;
- повторный checkout возвращает тот же заказ и per-order token;
- локальный заказ остаётся связан с тем же Vendure order;
- синхронизация Vendure products обратно в OpenSearch.

Предыдущие ошибки provider mismatch, отсутствующей Vendure metadata, чтения admin order из in-memory store и ошибочного обращения к `profile.customer.id` устранены. Новый run подтверждает их в disposable integration environment.

**Граница проверки:** disposable БД и volumes в GitHub Actions не являются локальной существующей БД пользователя и не являются Production. Локальное применение миграций, фактические локальные количества товаров и Production не подтверждены.

## Состояние локальной машины и баз данных

Локальная проверка пока не завершена.

Последняя попытка запустить `infra/verify-database.ps1` завершилась сообщением PowerShell, что файл не найден. Это не является ошибкой PostgreSQL и не доказывает неисправность самой базы. На момент ошибки не было подтверждено, что локальный каталог обновлён до нужной ветки и что команда выполнялась из корня репозитория.

Разделение баз:

| База | Пользователь | Назначение |
|---|---|---|
| `svet_ai_db` | `svet` | Каталог приложения, Kaspi import, CMS, CRM и данные backend «Свет» |
| `vendure_db` | `vendure` | Данные Vendure Commerce |
| `postgres` | `postgres` | Служебная/bootstrap DB; таблицу каталога здесь искать не нужно |

**Не подтверждено:** применение миграций на локальном компьютере, наличие и количество товаров в `shop_products`, готовность Vendure и backend к полноценной работе, реальный импорт товаров Kaspi. Не выполнять `docker compose down -v`, не удалять Docker volumes и не сбрасывать базы ради диагностики.

## С чего продолжить

Следующая обязательная проверка — локальная существующая БД пользователя. Полный E2E в GitHub disposable environment уже зелёный, поэтому не нужно повторять его без новой причины.

Открой PowerShell и выполни команды из корня проекта. Сначала проверь рабочее дерево: если `git status` показывает незакоммиченные изменения, не переключай ветку, пока они не будут разобраны или сохранены.

```powershell
Set-Location "D:\DEV\REZO MARKET"

git status --short --branch
git fetch origin

$branch = "fix/catalog-db-migrations-and-vendure-sync"

git show-ref --verify --quiet "refs/heads/$branch"
if ($LASTEXITCODE -eq 0) {
    git switch $branch
} else {
    git switch --track -c $branch "origin/$branch"
}

git pull --ff-only origin $branch

if (!(Test-Path ".\infra\verify-database.ps1")) {
    throw "Файл проверки не найден. Проверь корень репозитория и текущую ветку."
}

powershell -ExecutionPolicy Bypass -File ".\infra\verify-database.ps1"
```

После этого:

1. Разобрать вывод `verify-database.ps1`: обе базы, таблицы и миграции, количество товаров, deep health backend.
2. При проблеме сначала смотреть логи `backend-svet` и PostgreSQL. Не удалять данные и volumes.
3. На локальной среде сверить товары Vendure и storefront, проверить `/api/shop/products`, `/api/shop/search`, главную, `/catalog` и обновление через webhook.
4. Протестировать force update лаунчера на disposable-клоне со stash, резервными ветками и сохранением `infra/.env`.
5. Разобрать пересекающиеся PR #24, #26 и #27 и выбрать безопасную схему интеграции в `main`. Самостоятельно не мержить их без отдельного решения.
6. Продолжить Kaspi dry-run и import на isolated DB; не загружать полный фид в Production.


## Критерии завершения текущего этапа

- Локальная рабочая копия находится на нужной ветке и содержит скрипт проверки.
- Миграции применены без ошибок и зафиксированы в `app_schema_migrations`.
- Deep health backend сообщает о готовой схеме БД.
- Подтверждены данные и связи каталога в `svet_ai_db` и Vendure в `vendure_db`.
- Причина падения полного E2E checkout/account найдена, исправлена и тест пройден повторно.
- Импорт Kaspi проверен отдельно; наличие XML-источника не считается доказательством успешной загрузки товаров.

После выполнения этих критериев можно отдельно решать вопрос переноса изменений из рабочей ветки в `main`.


## Дополнение: Windows Launcher (23.12.2026)

В рабочей ветке добавлена принудительная синхронизация лаунчера с GitHub:

- Кнопка `Принудительно обновить с GitHub` находится в разделе «Проект».
- Она синхронизирует локальную папку с `origin/main`, даже если обычное обновление заблокировано локальными изменениями или расхождением истории.
- Перед переключением создаются резервные Git-ветки для текущего HEAD и локальной `main` (если она есть), а tracked/untracked изменения сохраняются в `git stash --include-untracked`.
- Stash автоматически не применяется к новому коду. `infra/.env` копируется отдельно и восстанавливается после переключения. Docker volumes и базы данных не затрагиваются.
- Принудительная кнопка не обходит GitHub authentication, remote branch protection и не делает push. Она обходит локальную проверку dirty working tree / fast-forward после явного подтверждения.
- Журнал операций показывает статусы `В РАБОТЕ`, `УСПЕШНО`, `СБОЙ`, `ОТМЕНЕНО` и краткий итог каждой операции.
- Документация: [Windows Launcher](../tools/windows-launcher/README.md).
- Код лаунчера проверен сборкой GitHub Actions: [Build REZO MARKET Launcher #51361687806](https://github.com/alexthanks10039/rezoMarket/actions/runs/51361687806), результат `success`, code commit `46749e1d65aa233fadc4fbfc4dfbe2060b2f8c1b`.

