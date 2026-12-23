# REZO MARKET

**Основная ветка: `main`**

REZO MARKET — headless commerce-платформа с собственным storefront, каталогом, поиском, корзиной, заказами, CRM, Telegram-интеграцией и AI/RAG-контуром.

## Источник истины и ветки

- `main` — единственная основная ветка проекта и источник актуального состояния.
- Остальные ветки вторичные: QA, временные рабочие, миграционные или архивные.
- `qa/p2-p3-virtual-journey` сохранена для истории и воспроизводимости P2–P3.
- `rezo-market` и `vercel-migration` не являются основными.
- Архивные ветки не удалять без отдельного решения.
- Правила ветвления и релизов: [docs/branching-and-release.md](docs/branching-and-release.md).
- Последняя ревизия структуры и веток: [docs/repository-audit-and-cleanup-2026-12-23.md](docs/repository-audit-and-cleanup-2026-12-23.md).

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

## Preview

- GitHub Pages preview: https://alexthanks10039.github.io/rezoMarket/
- Публикация запускается GitHub Actions при push в `main`.
- Preview статический и демонстрационный: backend API, авторизация, заявки, заказы, Telegram и платежи не подключены.
- Актуальный статус публикации проверять в [Actions](https://github.com/alexthanks10039/rezoMarket/actions/workflows/rezo-market-preview.yml). Сам URL не считается подтверждением успешного деплоя.

## Admin Dev Mode (временный)

- В админке есть переключатель Dev Mode для локальной разработки и изолированного preview.
- Backend принимает его только при `REZO_DEV_MODE=true` и `REZO_ENVIRONMENT` равном `development`, `test` или `preview`; тогда Dev Mode получает роль owner.
- В production обход не работает независимо от заголовков браузера. Не подключайте Dev Mode к production-БД, реальным платежам, уведомлениям и внешним интеграциям.
- Для отключения достаточно оставить `REZO_DEV_MODE=false` или убрать флаг. После завершения разработки режим следует удалить либо заменить полноценной безопасной impersonation/dev-auth схемой.
- Настройки примера: `BOT TG/backend/.env.example`.

## P5 — комплексный QA

- Требования P5, включая тестирование каждой функции на нескольких параметрах и повторах, полный CJM и построчный аудит исходников: [docs/p5-quality-assurance-plan.md](docs/p5-quality-assurance-plan.md).
- P5 запланирован и не считается пройденным до выполнения всех критериев приёмки.

## Статус проверки

- Последний известный isolated QA: syntax/compose проходил, полный commerce E2E завершился ошибкой выбора каталожного провайдера (`neon` вместо ожидаемого `opensearch`). Ошибки последующих проверок могли быть каскадными.
- Полный пользовательский путь P2–P3 не считается принятым до устранения первопричины и успешного повторного прогона.
- Миграции, runtime-интеграции и Production не считаются применёнными только на основании наличия исходников.
- Production-деплой не выполняется через GitHub Pages preview.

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
- [Repository audit and cleanup](docs/repository-audit-and-cleanup-2026-12-23.md)
- [P2–P3 virtual journey QA](docs/p2-p3-virtual-journey-qa-2026-12-19.md)
- [P3 implementation](docs/p3-implementation-2026-12-19.md)
- [P5 quality assurance plan](docs/p5-quality-assurance-plan.md)
- [Current architecture](docs/architecture-current.md)
- [Deployment](docs/deployment.md)
- [Vendure/Svet architecture](docs/vendure-svet-architecture.md)
