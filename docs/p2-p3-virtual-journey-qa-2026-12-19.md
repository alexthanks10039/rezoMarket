# REZO MARKET — виртуальная приёмка P2–P3

Дата: 2026-12-19  
База проверки: `rezo-market` @ `6051751b5dfd623afbb91348f6f35afc10a1437e`  
Тип: статический walkthrough пользовательского пути + проверка связей между frontend/API/SQL.  
Среда: виртуальная, без запуска сервисов и без записи в Preview/Production.

## Результат

**Приёмка P2–P3 не пройдена.** На пути оформления и повторения заказа обнаружены блокирующие риски.

| Сценарий | Результат | Комментарий |
|---|---|---|
| Открытие магазина и каталог | PASS (по коду) | SPA и публичные API подключены |
| Поиск товара | PASS (по коду) | Search API подключён |
| Карточка товара | PARTIAL | Нужна браузерная проверка медиа/вариантов |
| Создание корзины | PASS (по коду) | Session API + PostgreSQL |
| Добавление/изменение/удаление товара | PASS (по коду) | API методы присутствуют |
| Сохранение корзины после перезагрузки | PARTIAL | Используется старый ключ localStorage |
| Проверка цены/остатка перед заказом | BLOCKED | Риск несовпадения Vendure ID и локального product ID |
| Создание заказа | BLOCKED | Тот же риск может нарушить FK при записи order item |
| Повторный запрос после сетевого сбоя | PARTIAL | Idempotency реализована, но требуется интеграционный тест |
| Очистка корзины после успешного заказа | PASS (по коду) | Сервер очищает сессию после сохранения |
| CRM клиента и история | PARTIAL | API/UI присутствуют, нужна DB-проверка |
| Назначение менеджера и заметки | PARTIAL | CRUD присутствует |
| Уведомление Telegram | PARTIAL | Outbox и retry есть, реальная доставка не проверялась |
| Управление заказом из Telegram | PARTIAL | Callback flow присутствует, реальный webhook не проверялся |
| Личный кабинет | PARTIAL | Получение истории по токену есть |
| Повтор заказа из кабинета | BLOCKED | Возможна передача Vendure ID вместо локального product ID |
| P2 CMS, настройки, медиа | PARTIAL | CRUD присутствует, нужен браузер + PostgreSQL |
| Ролевой доступ P2 | PARTIAL | Проверки есть в middleware; нужны тесты для каждой роли |
| Cron очереди | PARTIAL | Endpoint и расписание есть; Cron secret и доставка не проверялись |

## Найденные дефекты и риски

### BUG-01 — ID товара из Vendure используется как ID локального товара
**Приоритет: P0 для оформления заказа, если ID-системы различаются.**

- `quoteVendureCheckout()` формирует `productId: product.id` из Vendure.
- `p3.routes.js` записывает это значение напрямую в `shop_order_items.product_id`.
- В миграции `001_initial_commerce.sql` поле `shop_order_items.product_id` ссылается внешним ключом на `shop_products(id)`.
- Это разные пространства идентификаторов. Если Vendure ID не совпадает с локальным ID, INSERT заказа завершится ошибкой FK и endpoint вернёт 503.

**Исправление:** в quote line хранить отдельно `localProductId` и `vendureProductId`; в `shop_order_items.product_id` записывать только локальный ID, а Vendure ID держать в metadata. Добавить тест на заведомо разные ID.

### BUG-02 — повтор заказа может добавлять товар по чужому ID
**Приоритет: P1.**

Личный кабинет возвращает `shop_order_items.product_id` как `productId`. Frontend повторяет заказ через `cartStore.addToCart(item.productId, item.quantity)`. Если в поле оказался Vendure ID или FK обнулил ссылку, локальный каталог не найдёт товар.

**Исправление:** повторять заказ по стабильному локальному product ID или slug из metadata; если товар архивирован/недоступен, показать понятный список пропусков, а не прерывать весь повтор.

### BUG-03 — legacy localStorage key от старого магазина
**Приоритет: P2.**

`src/cart-store.js` использует ключ `mir_salnikov_shop_session`, хотя storefront уже REZO MARKET. Браузер может подхватить старую сессию и смешать состояние корзины после переименования/переезда.

**Исправление:** перейти на `rezo_market_shop_session` с безопасной миграцией старого ключа или создать новую сессию, если старый cart невалиден.

### BUG-04 — ошибка Vendure quote не перехватывается на checkout endpoint
**Приоритет: P1.**

В async handler `POST /api/shop/orders` вызов `quoteVendureCheckout({ items })` выполняется до блока try/catch. Сетевой отказ/таймаут Vendure может отклонить async handler без контролируемого ответа. Для Express 4 это не эквивалентно безопасной обработке ошибки.

**Исправление:** обернуть quote и fallback в try/catch, возвращать контролируемый 503/409 с сохранением корзины. Добавить тесты timeout, Vendure 5xx и invalid quote.

## Обязательные негативные сценарии для автоматического теста

1. В корзине товар с локальным ID `local-123`, Vendure ID `42`: заказ сохраняется с `product_id=local-123`, а `vendureProductId=42` в metadata.
2. Vendure недоступен до quote: API возвращает контролируемый 503/409; корзина остаётся.
3. Vendure недоступен после локальной фиксации заказа: заказ не теряется, outbox/состояние синхронизации позволяет повторить создание Draft Order без дубля.
4. Два параллельных запроса с одним Idempotency-Key: создаётся один локальный заказ и один набор items.
5. Повтор заказа из кабинета: товар находится по локальному ID/slug; архивированный товар пропускается с объяснением.
6. Неавторизованный клиент не читает кабинет; истёкший/отозванный токен получает 401.
7. Manager может вести заказы/CRM, но не менять настройки и не удалять; editor управляет только CMS.
8. Telegram API недоступен: заказ сохраняется, outbox получает failed/pending и повторяется Cron.
9. Повторный callback Telegram с тем же статусом не создаёт второе уведомление.
10. Draft CMS-страница не доступна через публичный API; published доступна.
11. Media upload: валидный JPEG/PNG/WebP/GIF до 3 MB принимается; неверная сигнатура и файл больше лимита отклоняются.
12. Корзина восстанавливается после перезагрузки и не подхватывает сессию старого бренда.

## Границы проверки

- Не запускались реальные HTTP-сервисы, PostgreSQL, Vendure, OpenSearch, Telegram, Cron или браузер.
- Не выполнялась миграция 008.
- Не создавались реальные заказы и сообщения.
- Не менялись Preview/Production, переменные окружения и базы.
- Таблица PASS означает только согласованность маршрута по исходному коду, а не runtime acceptance.



## Исправления — 2026-12-19

Все четыре замечания из виртуального прогона исправлены в QA-ветке:

- **BUG-01:** checkout теперь отдельно разрешает локальный `shop_products.id` по slug/SKU. Внешние Vendure product/variant ID не записываются в FK `shop_order_items.product_id`, а сохраняются в JSON metadata. Если связь с локальным каталогом не найдена, checkout возвращает 409 до создания заказа.
- **BUG-02:** история заказов теперь возвращает slug товара вместе с локальным ID. Повтор заказа использует ID, slug или SKU; недоступные/архивированные позиции пропускаются, остальные добавляются. При полном отсутствии доступных товаров показывается понятное сообщение.
- **BUG-03:** ключ сессии изменён на `rezo_market_shop_session`. Старый `mir_salnikov_shop_session` мигрирует в новый ключ один раз, чтобы не потерять существующую серверную корзину; дальнейшая запись удаляет старый ключ.
- **BUG-04:** quote Vendure, локальный fallback и сопоставление товаров находятся внутри `try/catch`. При недоступности проверки цены/остатка API возвращает контролируемый 503 и не очищает корзину.

### Повторная статическая проверка

- `BOT TG/backend/src/p3.routes.js` — синтаксис PASS.
- `src/cart-store.js` — синтаксис PASS.
- `src/app.js` — синтаксис PASS.
- В ответе личного кабинета для позиций заказа возвращаются локальный ID и slug.
- В заказные строки записывается только локальный product ID; Vendure IDs остаются в metadata.
- Изменения находятся только в `qa/p2-p3-virtual-journey`.

**Ограничение:** runtime проверки с PostgreSQL/Vendure/браузером не выполнялись. Поэтому исправления подтверждены анализом кода и синтаксическим парсингом, но не объявляются прошедшими E2E. Preview, Production, миграции и переменные окружения не затрагивались.


## Security finding — customer cabinet access scope (2026-12-19)

**Severity: P1 privacy / account isolation.** The original cabinet endpoint resolved a token to a CRM customer grouped by normalized phone and returned every order on that customer profile. Public checkout does not prove phone ownership, so the token could expose a pre-existing order history. The same join could expose email/city retained on the shared CRM contact.

**Fix in QA branch:**
- Migration 009 adds an `order_id` foreign key to `shop_customer_access_tokens`.
- Checkout links each per-checkout token to exactly one order; the token hash remains unique.
- Account API returns only that order and reads customer fields from the order record, not the shared CRM profile.
- Legacy tokens without an order binding are rejected.
- Frontend-generated pending token remains stable across an idempotent retry, so a retry can recover the token for the same order.

**Not implemented:** customer-wide order history and repeat-purchase access remain disabled until phone/email OTP verification is available. This is an intentional security limitation, not a passing acceptance item.

**Validation:** static source assertions passed for the token/order foreign key, token-scoped lookup, order-only query, order-derived profile fields and frontend retry token. No runtime API/DB/browser tests have been run. Migration 009 is not applied.


## Repository promotion correction — 2026-12-19

The QA snapshot described above was subsequently promoted to the canonical `main` branch at baseline commit `fc7cacb6412d006d57e58e577feb5e099de202d8`. The earlier statements that the fixes exist only on `qa/p2-p3-virtual-journey` are historical and superseded by this promotion.

The repository default branch is `main`. The QA branch remains available as a secondary historical reference. See [branching-and-release.md](branching-and-release.md) for the current branch policy.

The promotion does not change the acceptance result: the latest isolated CI syntax/Compose job passed, but the commerce E2E job failed. Its first failure was a catalog-provider mismatch (`expected opensearch`, `actual neon`), followed by cascading missing-product and checkout/account failures. Runtime acceptance is still open; no Production deployment or database migration is claimed.
