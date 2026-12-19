# Kaspi API and catalog integration research

Материалы проекта по интеграции REZO MARKET с Kaspi.

## Артефакты
- [P0: автоматический импорт карточек Kaspi → REZO MARKET](./realtime-catalog-import-p0.md) — актуальное исследование источника каталога, real-time ограничений, аудит текущего импортёра и целевая архитектура. **Текущий блокер: публичный API полного каталога не подтверждён.**
- [Импорт собственного каталога REZO MARKET из Kaspi](./rezo-market-own-catalog-import.md) — первоначальный артефакт по структуре прайс-листа и импорту.

- [REZO Kaspi Connector — P0 foundation](./rezo-kaspi-connector.md) — собственный адаптер нормализации и фильтрации по Merchant ID; сетевой источник ещё не подключён.

## Официальная документация Kaspi
### API
- [Что такое API в Магазине Kaspi](https://guide.kaspi.kz/partner/ru/shop/api/general/q3192)
- [Как использовать API](https://guide.kaspi.kz/partner/ru/shop/api/general/q3193)
- [Получение схемы импорта карточек](https://guide.kaspi.kz/partner/ru/shop/api/goods/q3223)
- [Добавление товара через API](https://guide.kaspi.kz/partner/ru/shop/api/goods/q3219)
- [Проверка статуса импорта](https://guide.kaspi.kz/partner/ru/shop/api/goods/q3221)
- [Результат импорта](https://guide.kaspi.kz/partner/ru/shop/api/goods/q3222)
- [Получение merchant product для позиции заказа](https://guide.kaspi.kz/partner/ru/shop/api/orders/q3208)

### Собственный прайс-лист продавца
- [Что такое прайс-лист](https://guide.kaspi.kz/partner/ru/shop/goods/general/q2961)
- [Скачать свой прайс-лист в Excel/XML](https://guide.kaspi.kz/partner/ru/shop/goods/price_list/q4025)
- [Заполнение прайс-листа](https://guide.kaspi.kz/partner/ru/shop/goods/price_list/q3348)
- [Загрузка прайс-листа](https://guide.kaspi.kz/partner/ru/shop/goods/price_list/q2962)
- [Автоматическая загрузка XML-прайс-листа](https://guide.kaspi.kz/partner/ru/shop/goods/price_list/q3251)
- [XSD структура XML](https://guide.kaspi.kz/cdn/content/pay/product/documents/Magazin/struktura-xsd.pdf)

## Важное ограничение
Официально описанный Merchant API в просмотренных материалах предназначен для добавления товаров и работы с заказами. Документированный универсальный метод массового чтения полного каталога продавца не найден. Для импорта собственного ассортимента в REZO MARKET проектируется загрузка экспортированного из кабинета Kaspi прайс-листа REZO (XLSX/XML), с проверкой merchant ID и SKU.

Ссылки ведут на оригинальные материалы Kaspi. На текущем этапе в папке сохранён индекс официальной документации и собственный технический артефакт; это не локальная копия всех страниц/PDF Kaspi.
