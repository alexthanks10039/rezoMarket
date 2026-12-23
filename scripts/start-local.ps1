[CmdletBinding()]
param([int]$HealthTimeoutSeconds = 240, [switch]$SkipBuild, [switch]$ShowLogs)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Write-Step([string]$Message) { Write-Host "`n==> $Message" -ForegroundColor Cyan }
function Write-Ok([string]$Message) { Write-Host "OK  $Message" -ForegroundColor Green }
function Test-Url([string]$Url) {
    try {
        $response = Invoke-WebRequest -Uri $Url -TimeoutSec 5 -UseBasicParsing
        return ($response.StatusCode -ge 200 -and $response.StatusCode -lt 400)
    } catch { return $false }
}

Write-Step "Проверка Docker"
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Docker CLI не найден. Установи/запусти Docker Desktop." }
docker info *> $null
if ($LASTEXITCODE -ne 0) { throw "Docker Engine не запущен. Запусти Docker Desktop и повтори." }
docker compose version
if ($LASTEXITCODE -ne 0) { throw "Docker Compose plugin недоступен." }

$EnvFile = Join-Path $Root "infra/.env"
$EnvExample = Join-Path $Root "infra/.env.example"
if (-not (Test-Path $EnvFile)) {
    if (-not (Test-Path $EnvExample)) { throw "Не найден шаблон infra/.env.example" }
    Copy-Item $EnvExample $EnvFile
    Write-Warning "Создан infra/.env из шаблона. Заполни секреты при необходимости."
}

Write-Step "Проверка Compose-конфигурации"
$ComposeArgs = @("--env-file", "infra/.env", "-f", "infra/docker-compose.yml")
# Блокируем автоматическую синхронизацию схемы Vendure при запуске существующей БД.
$env:VENDURE_DB_SYNCHRONIZE = "false"
docker compose @ComposeArgs config --quiet
if ($LASTEXITCODE -ne 0) { throw "Docker Compose config завершился с ошибкой." }

Write-Step "Сборка и запуск сервисов"
$UpArgs = @("up", "-d")
if (-not $SkipBuild) { $UpArgs += "--build" }
docker compose @ComposeArgs @UpArgs
if ($LASTEXITCODE -ne 0) {
    docker compose @ComposeArgs ps
    throw "Не удалось запустить стек. Проверь: docker compose --env-file infra/.env -f infra/docker-compose.yml logs --tail=150"
}

$Checks = @(
    @{ Name = "Backend"; Url = "http://127.0.0.1:3000/health" },
    @{ Name = "Vendure"; Url = "http://127.0.0.1:3002/health" },
    @{ Name = "Frontend"; Url = "http://127.0.0.1:4173/" },
    @{ Name = "RAG API"; Url = "http://127.0.0.1:8010/health" },
    @{ Name = "OpenSearch"; Url = "http://127.0.0.1:9201/_cluster/health" }
)

Write-Step "Ожидание готовности сервисов"
$Failed = @()
foreach ($check in $Checks) {
    $watch = [Diagnostics.Stopwatch]::StartNew()
    Write-Host ("Ожидаю {0}: {1}" -f $check.Name, $check.Url)
    while ($watch.Elapsed.TotalSeconds -lt $HealthTimeoutSeconds) {
        if (Test-Url $check.Url) { Write-Ok "$($check.Name) доступен"; break }
        Start-Sleep -Seconds 5
    }
    if (-not (Test-Url $check.Url)) { Write-Warning "$($check.Name) не ответил вовремя"; $Failed += $check.Name }
}

Write-Step "Статус контейнеров"
docker compose @ComposeArgs ps
if ($Failed.Count -gt 0) {
    Write-Warning ("Не готовы: " + ($Failed -join ", "))
    docker compose @ComposeArgs logs --tail=100
    throw "Стек запущен не полностью. Docker volumes не удалялись."
}

Write-Host "`nREZO MARKET запущен." -ForegroundColor Green
Write-Host "Магазин:       http://127.0.0.1:4173"
Write-Host "Backend:       http://127.0.0.1:3000/health"
Write-Host "Vendure Admin: http://127.0.0.1:3002/admin/"
Write-Host "RAG API:       http://127.0.0.1:8010/health"
Write-Host "OpenSearch:    http://127.0.0.1:9201"
if ($ShowLogs) { docker compose @ComposeArgs logs -f --tail=100 }
