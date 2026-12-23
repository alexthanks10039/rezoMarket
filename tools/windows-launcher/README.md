# REZO MARKET Launcher (Windows)

Self-contained Windows 10/11 x64 desktop launcher for the local REZO MARKET Docker Compose stack.

## Features
- Clones the main branch once; remembers the selected project folder in %LOCALAPPDATA%\REZO MARKET Launcher\settings.json.
- Creates infra/.env from infra/.env.example only when missing. Existing secrets are never overwritten.
- Updates with git fetch + git pull --ff-only. If local modifications or untracked files exist, update is blocked.
- Starts the stack with docker compose up -d --build.
- Restarts containers with docker compose restart (does not restart Docker Desktop itself).
- Stops containers without deleting volumes; displays Compose status and opens storefront/admin.

## Requirements
- Windows 10/11 x64
- Docker Desktop running with Linux containers enabled
- Git for Windows on PATH
- Docker Compose v2

The launcher itself is self-contained and does not require a separate .NET runtime.

## Build
Run the GitHub Actions workflow "Build REZO MARKET Launcher" and download artifact REZO-MARKET-Launcher-win-x64.

## Safety
No docker compose down -v, volume deletion, database reset, or automatic pruning is performed. The launcher never commits or pushes local changes. Configure secrets in infra/.env; never commit this file.