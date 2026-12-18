# REZO MARKET

**Версия проекта: 1.2.2**  
**Основная ветка: `main`**  
**Текущий базовый commit: `fc7cacb6412d006d57e58e577feb5e099de202d8` (с последующими документационными/CI-коммитами).**

REZO MARKET — headless commerce-платформа с собственным storefront, каталогом, поиском, корзиной, заказами, CRM, Telegram-интеграцией и AI/RAG-контуром.

## Источник истины и ветки

- `main` — единственная основная ветка проекта. Все актуальные изменения сначала интегрируются сюда.
- Остальные ветки вторичные: QA, временные рабочие, миграционные или архивные. Они не являются источником релиза.
- Текущая QA-ветка `qa/p2-p3-virtual-journey` сохранена как отдельная ветка для истории и воспроизводимости проверки P2–P3.
- Предыдущая рабочая линия `rezo-market` и `vercel-migration` не являются основными.
- `archive/mir-salnikov` и `archive/pre-main-reset-2026-12-19` — резервные архивные точки. Не удалять без отдельного решения.
- Правила ветвления, релизов, проверок и ограничения production описаны в [docs/branching-and-release.md](docs/branching-and-release.md).

## Архитектура

- `index.html`, `styles.css`, `script.js` — storefront shell и стили.
- `src/` — страницы магазина, API-клиент, корзина, админ-интерфейс и клиентские модули.
- `BOT TG/backend` — Express backend, shop API, checkout, CRM, Telegram, аналитика и AI/RAG orchestration.
- `vendure-svet` — Vendure Commerce Core.
- `infra` — Docker Compose и инфраструктурные конфигурации.
- `rag` — FastAPI/Chroma контур знаний.

Целевая архитектура: Vendure как commerce core, PostgreSQL/Neon как транзакционное хранилище, OpenSearch для поиска, Redis для кэша/очередей, backend «Свет» для API и интеграций, RAG для интеллектуального слоя.

## Реализованные продуктовые контуры

- Storefront: главная, каталог, категории, карточка товара, поиск, корзина, подбор, контакты.
- Commerce: серверная проверка цены/наличия, создание заказа, идемпотентность и синхронизация с Vendure.
- CRM: карточки клиентов, заметки, назначение менеджера и история.
- Telegram: уведомления, outbox/retry и owner-only управление статусами.
- Account: OTP и ограниченный доступ к заказам в соответствии с привязкой токена.
- Admin/CMS: управление каталогом и административные сценарии.
- AI/RAG: поиск и ответы по данным проекта.

## Статус проверки

- Синтаксис backend/frontend и проверка Compose проходят в последнем изолированном CI.
- Последний полный isolated commerce E2E завершился ошибкой. Полный пользовательский путь P2–P3 не считается принятым до устранения причины и успешного повторного прогона.
- Миграции, runtime-интеграции и Production не считаются применёнными только на основании наличия исходников.
- GitHub Pages публикует только статическую демонстрацию frontend. Backend API, авторизация, заявки, заказы, Telegram и платежи там не подключены.

## Локальный запуск

Из корня репозитория:

```bash
./quick-start.sh
```

Локальный frontend: `http://127.0.0.1:4173`  
Backend «Свет»: `http://127.0.0.1:3000/health`  
Vendure Admin UI: `http://127.0.0.1:3002/admin`  
Vendure Shop API: `http://127.0.0.1:3002/shop-api`  
OpenSearch: `http://127.0.0.1:9201`  
RAG API: `http://127.0.0.1:8010/health`

Перед запуском проверьте `infra/.env.example` и локальные секреты. Не коммитьте реальные токены, пароли и production credentials.

## Документация

- [Branching & Release](docs/branching-and-release.md)
- [P2–P3 virtual journey QA](docs/p2-p3-virtual-journey-qa-2026-12-19.md)
- [P3 implementation](docs/p3-implementation-2026-12-19.md)
- [Current architecture](docs/architecture-current.md)
- [Deployment](docs/deployment.md)
- [Vendure/Svet architecture](docs/vendure-svet-architecture.md)
