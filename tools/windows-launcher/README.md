# REZO MARKET Launcher (Windows)

Self-contained Windows 10/11 x64 desktop launcher for the local REZO MARKET Docker Compose stack.

## Features

- Clones the `main` branch once and remembers the selected project folder in `%LOCALAPPDATA%\REZO MARKET Launcher\settings.json`.
- Creates `infra/.env` from `infra/.env.example` only when the file is missing. Existing secrets are never overwritten.
- **Обновить с GitHub** uses `git fetch` + `git pull --ff-only`. If local modifications or untracked files exist, the operation stops without replacing files.
- **Принудительно обновить с GitHub** synchronizes the local checkout with `origin/main`, even if the normal update is blocked by a dirty working tree or divergent local history. Before switching:
  - creates a local backup branch for the current commit (and for an existing local `main`);
  - saves modified and untracked files into `git stash --include-untracked`;
  - stores `infra/.env` in a temporary backup and restores it after synchronization;
  - does not automatically apply the stash to the new code. Restore it manually only after reviewing the changes.
- The forced action does not run `git clean`, does not delete ignored files, does not bypass GitHub authentication or remote branch protections, and does not push anything to GitHub.
- Operation journal entries contain a status (`В РАБОТЕ`, `УСПЕШНО`, `СБОЙ`, `ОТМЕНЕНО`) and a short result summary; command output remains available below each entry.
- Starts the stack with `docker compose up -d --build`.
- Restarts containers with `docker compose restart` (does not restart Docker Desktop itself).
- Stops containers without deleting volumes; displays Compose status and opens storefront/admin.

## Forced update warning

The forced action replaces tracked project files with the contents of GitHub `main`. Local tracked/untracked changes are preserved in Git stash and the previous commit is preserved by a local backup branch, but the stashed changes are intentionally not restored automatically. The operation requires Git for Windows and access to the configured GitHub repository. It does not require Docker to be running.

The force operation intentionally does not bypass remote GitHub authentication, access control, or branch protection. It only bypasses the launcher's local dirty-tree / fast-forward guard after explicit confirmation.

## Requirements

- Windows 10/11 x64
- Docker Desktop running with Linux containers enabled for Docker actions
- Git for Windows on PATH
- Docker Compose v2

The launcher itself is self-contained and does not require a separate .NET runtime.

## Build

Run the GitHub Actions workflow **Build REZO MARKET Launcher** and download artifact `REZO-MARKET-Launcher-win-x64`.

## Safety

No `docker compose down -v`, volume deletion, database reset, or automatic pruning is performed. The launcher never commits or pushes local changes. Configure secrets in `infra/.env`; never commit this file.
