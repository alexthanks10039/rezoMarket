$ErrorActionPreference = "Stop"

$container = "rezomarket-postgres"

Write-Host "=== PostgreSQL container ===" -ForegroundColor Cyan
$containerStatus = docker inspect --format '{{.State.Status}}' $container
if ($LASTEXITCODE -ne 0) { throw "Контейнер $container не найден" }
Write-Host "Container status: $containerStatus"

Write-Host "=== REZO application database: svet_ai_db ===" -ForegroundColor Cyan
docker exec $container psql -X -U svet -d svet_ai_db -v ON_ERROR_STOP=1 -P pager=off -c "SELECT current_database() AS database, current_user AS db_user, COUNT(*) FILTER (WHERE table_schema='public' AND table_type='BASE TABLE') AS public_tables FROM information_schema.tables;"
if ($LASTEXITCODE -ne 0) { throw "Не удалось подключиться к svet_ai_db" }

Write-Host "=== Catalog products ===" -ForegroundColor Cyan
docker exec $container psql -X -U svet -d svet_ai_db -v ON_ERROR_STOP=1 -P pager=off -c "SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE is_active = true) AS active, COUNT(*) FILTER (WHERE is_demo = false AND is_active = true AND publication_status = 'published') AS published_real FROM public.shop_products;"
if ($LASTEXITCODE -ne 0) { throw "Таблица shop_products отсутствует или миграции не завершены" }

Write-Host "=== Vendure database ===" -ForegroundColor Cyan
docker exec $container psql -X -U vendure -d vendure_db -v ON_ERROR_STOP=1 -P pager=off -c "SELECT current_database() AS database, current_user AS db_user, COUNT(*) AS public_tables FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';"
if ($LASTEXITCODE -ne 0) { throw "Не удалось подключиться к vendure_db" }

Write-Host "=== Backend database readiness ===" -ForegroundColor Cyan
try {
  Invoke-RestMethod -Uri "http://127.0.0.1:3000/health/deep" -TimeoutSec 10 | ConvertTo-Json -Depth 8
} catch {
  Write-Warning "Backend пока недоступен или deep health сообщает о проблеме."
}

Write-Host "Проверка завершена. Скрипт не изменяет данные." -ForegroundColor Green
