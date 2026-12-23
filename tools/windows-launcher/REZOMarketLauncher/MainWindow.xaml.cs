using System.IO;
using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Media;

namespace REZOMarketLauncher;

public partial class MainWindow : Window
{
    private const string RepoUrl = "https://github.com/alexthanks10039/rezoMarket.git";
    private const string Branch = "main";
    private const string ComposeFile = "infra/docker-compose.yml";
    private const string EnvFile = "infra/.env";
    private readonly string _settingsFile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "REZO MARKET Launcher", "settings.json");
    private string _projectPath = "";
    private bool _busy;

    public MainWindow()
    {
        InitializeComponent();
        _projectPath = LoadProjectPath();
        ProjectPathText.Text = string.IsNullOrWhiteSpace(_projectPath) ? "Папка проекта не выбрана" : _projectPath;
        Log("Launcher запущен.");
        Log("Выберите папку проекта или нажмите «Установить / скачать проект».");
        Log("Обычное обновление останавливается при локальных изменениях. Принудительное сначала сохраняет их в резерв.");
    }

    private string LoadProjectPath()
    {
        try
        {
            if (File.Exists(_settingsFile))
            {
                var settings = JsonSerializer.Deserialize<LauncherSettings>(File.ReadAllText(_settingsFile));
                if (!string.IsNullOrWhiteSpace(settings?.ProjectPath)) return settings.ProjectPath;
            }
        }
        catch { }
        const string knownPath = @"D:\DEV\REZO MARKET";
        if (Directory.Exists(Path.Combine(knownPath, ".git"))) return knownPath;
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "REZO MARKET");
    }

    private void SaveSettings()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(_settingsFile)!);
        File.WriteAllText(_settingsFile, JsonSerializer.Serialize(new LauncherSettings { ProjectPath = _projectPath }));
        ProjectPathText.Text = _projectPath;
    }

    private void Log(string message) => Dispatcher.Invoke(() =>
    {
        LogBox.AppendText($"[{DateTime.Now:HH:mm:ss}] {message}{Environment.NewLine}");
        LogBox.ScrollToEnd();
    });

    private void LogOperation(string status, string title, string summary) => Dispatcher.Invoke(() =>
    {
        LogBox.AppendText($"[{DateTime.Now:HH:mm:ss}] [{status}] {title}: {summary}{Environment.NewLine}");
        LogBox.ScrollToEnd();
    });

    private static string ShortSummary(string message)
    {
        var lines = message.Replace("\r", "").Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var summary = lines.FirstOrDefault(line => !line.StartsWith("git завершился", StringComparison.OrdinalIgnoreCase)
                                                   && !line.StartsWith("docker завершился", StringComparison.OrdinalIgnoreCase))
                      ?? lines.FirstOrDefault()
                      ?? "Подробности смотрите выше в журнале.";
        return summary.Length > 190 ? summary[..187] + "..." : summary;
    }

    private async Task RunBusy(string title, Func<Task<string>> action)
    {
        if (_busy) return;
        _busy = true;
        SetButtons(false);
        BusyText.Text = "В РАБОТЕ";
        BusyText.Foreground = Brushes.DeepSkyBlue;
        BusyBar.IsIndeterminate = true;
        LogOperation("В РАБОТЕ", title, "Операция запущена.");

        var finalStatus = "ГОТОВ";
        try
        {
            var summary = await action();
            LogOperation("УСПЕШНО", title, summary);
            BusyText.Foreground = (Brush)FindResource("AccentBrush");
        }
        catch (Exception ex)
        {
            finalStatus = "СБОЙ";
            BusyText.Foreground = Brushes.OrangeRed;
            LogOperation("СБОЙ", title, ShortSummary(ex.Message));
            MessageBox.Show(this, ex.Message, "REZO MARKET Launcher", MessageBoxButton.OK, MessageBoxImage.Error);
        }
        finally
        {
            BusyBar.IsIndeterminate = false;
            BusyText.Text = finalStatus;
            _busy = false;
            SetButtons(true);
        }
    }

    private void SetButtons(bool enabled)
    {
        ChooseFolderButton.IsEnabled = enabled;
        InstallButton.IsEnabled = enabled;
        UpdateButton.IsEnabled = enabled;
        ForceUpdateButton.IsEnabled = enabled;
        StartButton.IsEnabled = enabled;
        RestartButton.IsEnabled = enabled;
        StopButton.IsEnabled = enabled;
        StatusButton.IsEnabled = enabled;
    }

    private async Task<ProcessResult> RunProcess(string file, IEnumerable<string> args, string? workingDirectory = null)
    {
        var defaultDirectory = !string.IsNullOrWhiteSpace(_projectPath) && Directory.Exists(_projectPath)
            ? _projectPath
            : Environment.CurrentDirectory;
        var psi = new ProcessStartInfo(file)
        {
            WorkingDirectory = workingDirectory ?? defaultDirectory,
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8
        };
        foreach (var arg in args) psi.ArgumentList.Add(arg);

        using var process = new Process { StartInfo = psi, EnableRaisingEvents = true };
        var output = new StringBuilder();
        var outputLock = new object();
        void CaptureLine(string line)
        {
            lock (outputLock) output.AppendLine(line);
            Log(line);
        }

        process.OutputDataReceived += (_, e) => { if (e.Data != null) CaptureLine(e.Data); };
        process.ErrorDataReceived += (_, e) => { if (e.Data != null) CaptureLine(e.Data); };

        try
        {
            process.Start();
            process.BeginOutputReadLine();
            process.BeginErrorReadLine();
            await process.WaitForExitAsync();
            process.WaitForExit();
        }
        catch (System.ComponentModel.Win32Exception ex)
        {
            throw new InvalidOperationException($"Не удалось запустить {file}. Установите программу и проверьте PATH. {ex.Message}");
        }

        var capturedOutput = output.ToString();
        if (process.ExitCode != 0)
            throw new InvalidOperationException($"{Path.GetFileName(file)} завершился с кодом {process.ExitCode}.{Environment.NewLine}{capturedOutput}");

        return new ProcessResult(process.ExitCode, capturedOutput);
    }

    private async Task CheckGitDocker()
    {
        await RunProcess("git", new[] { "--version" });
        await RunProcess("docker", new[] { "compose", "version" });
        await RunProcess("docker", new[] { "info", "--format", "{{.ServerVersion}}" });
    }

    private bool IsProjectInstalled() =>
        Directory.Exists(Path.Combine(_projectPath, ".git")) &&
        File.Exists(Path.Combine(_projectPath, ComposeFile));

    private Task EnsureEnvFile()
    {
        var envPath = Path.Combine(_projectPath, "infra", ".env");
        if (File.Exists(envPath))
        {
            Log("Найден существующий infra/.env — оставляем без изменений.");
            return Task.CompletedTask;
        }

        var example = Path.Combine(_projectPath, "infra", ".env.example");
        if (!File.Exists(example)) throw new InvalidOperationException("Не найден infra/.env.example.");
        Directory.CreateDirectory(Path.GetDirectoryName(envPath)!);
        File.Copy(example, envPath);
        Log("Создан infra/.env из примера. Заполните секреты для внешних интеграций.");
        return Task.CompletedTask;
    }

    private void ChooseFolder_Click(object sender, RoutedEventArgs e)
    {
        var dialog = new Microsoft.Win32.OpenFolderDialog
        {
            Title = "Выберите папку REZO MARKET",
            InitialDirectory = Directory.Exists(_projectPath) ? _projectPath : Environment.GetFolderPath(Environment.SpecialFolder.UserProfile)
        };
        if (dialog.ShowDialog(this) == true)
        {
            _projectPath = dialog.FolderName;
            SaveSettings();
            Log("Папка выбрана: " + _projectPath);
        }
    }

    private async void Install_Click(object sender, RoutedEventArgs e) => await RunBusy("Установка", async () =>
    {
        await CheckGitDocker();
        if (IsProjectInstalled())
        {
            Log("Проект уже установлен. Повторное скачивание не требуется.");
            await EnsureEnvFile();
            return "Проект уже был установлен; файл infra/.env проверен и сохранён.";
        }

        if (Directory.Exists(_projectPath) && Directory.EnumerateFileSystemEntries(_projectPath).Any())
            throw new InvalidOperationException("Папка не пуста и не является клоном REZO MARKET. Выберите пустую папку, чтобы не затронуть файлы.");

        var parent = Path.GetDirectoryName(_projectPath.TrimEnd(Path.DirectorySeparatorChar));
        if (string.IsNullOrWhiteSpace(parent)) throw new InvalidOperationException("Некорректный путь установки.");
        Directory.CreateDirectory(parent);
        await RunProcess("git", new[] { "clone", "--branch", Branch, "--single-branch", RepoUrl, _projectPath }, parent);
        SaveSettings();
        await EnsureEnvFile();
        return $"Репозиторий {Branch} склонирован в выбранную папку.";
    });

    private async void Update_Click(object sender, RoutedEventArgs e) => await RunBusy("Обновление GitHub", async () =>
    {
        if (!IsProjectInstalled()) throw new InvalidOperationException("Сначала установите проект или выберите существующую папку.");
        await CheckGitDocker();

        var status = await RunProcess("git", new[] { "status", "--porcelain", "--untracked-files=all" }, _projectPath);
        if (!string.IsNullOrWhiteSpace(status.Output))
            throw new InvalidOperationException("Есть локальные изменения или новые файлы. Обычное обновление остановлено, чтобы ничего не перезаписать. Сохраните изменения в commit/stash или используйте принудительное обновление.");

        await RunProcess("git", new[] { "fetch", "origin", Branch }, _projectPath);
        await RunProcess("git", new[] { "pull", "--ff-only", "origin", Branch }, _projectPath);
        await EnsureEnvFile();
        var revision = (await RunProcess("git", new[] { "rev-parse", "--short", "HEAD" }, _projectPath)).Output.Trim();
        return $"Ветка {Branch} обновлена до {revision}. Локальные настройки и Docker volumes не удалялись.";
    });

    private async void ForceUpdate_Click(object sender, RoutedEventArgs e)
    {
        if (_busy) return;

        var answer = MessageBox.Show(
            this,
            "Принудительное обновление синхронизирует папку проекта с GitHub/main, даже если обычное обновление заблокировано из-за локальных изменений или расхождения истории.\n\n" +
            "Перед заменой файлов лаунчер создаст резервную Git-ветку для текущего коммита и сохранит изменённые/новые файлы в Git stash. Эти изменения не будут автоматически возвращены в рабочую папку. Их можно восстановить позже через git stash.\n\n" +
            "Файл infra/.env сохраняется отдельно. Docker volumes и базы данных не удаляются.\n\n" +
            "Продолжить?",
            "Подтверждение принудительного обновления",
            MessageBoxButton.YesNo,
            MessageBoxImage.Warning);

        if (answer != MessageBoxResult.Yes)
        {
            LogOperation("ОТМЕНЕНО", "Принудительное обновление", "Пользователь отменил операцию. Файлы проекта не изменялись.");
            return;
        }

        await RunBusy("Принудительное обновление", async () =>
        {
            if (!IsProjectInstalled())
                throw new InvalidOperationException("Сначала установите проект или выберите существующую папку.");

            await RunProcess("git", new[] { "--version" }, _projectPath);
            var remote = (await RunProcess("git", new[] { "remote", "get-url", "origin" }, _projectPath)).Output.Trim();
            var acceptedRemotes = new[]
            {
                RepoUrl,
                "https://github.com/alexthanks10039/rezoMarket",
                "git@github.com:alexthanks10039/rezoMarket.git",
                "ssh://git@github.com/alexthanks10039/rezoMarket.git"
            };
            if (!acceptedRemotes.Contains(remote, StringComparer.OrdinalIgnoreCase))
                throw new InvalidOperationException($"Защита остановила обновление: origin указывает на неожиданный репозиторий ({remote}). Ожидается {RepoUrl}.");

            await RunProcess("git", new[] { "fetch", "origin", $"+refs/heads/{Branch}:refs/remotes/origin/{Branch}" }, _projectPath);
            var targetRevision = (await RunProcess("git", new[] { "rev-parse", "--short", $"origin/{Branch}" }, _projectPath)).Output.Trim();
            var currentRevision = (await RunProcess("git", new[] { "rev-parse", "--short", "HEAD" }, _projectPath)).Output.Trim();
            var currentBranch = (await RunProcess("git", new[] { "branch", "--show-current" }, _projectPath)).Output.Trim();
            var stamp = DateTime.Now.ToString("yyyyMMdd-HHmmss") + "-" + Guid.NewGuid().ToString("N")[..6];
            var headBackupBranch = $"launcher-backup/force-update-head-{stamp}";
            await RunProcess("git", new[] { "branch", headBackupBranch, "HEAD" }, _projectPath);

            var localChanges = await RunProcess("git", new[] { "status", "--porcelain", "--untracked-files=all" }, _projectPath);
            var changesSaved = false;
            if (!string.IsNullOrWhiteSpace(localChanges.Output))
            {
                await RunProcess("git", new[] { "stash", "push", "--include-untracked", "-m", $"REZO launcher backup before forced update {stamp}" }, _projectPath);
                var remainingChanges = await RunProcess("git", new[] { "status", "--porcelain", "--untracked-files=all" }, _projectPath);
                if (!string.IsNullOrWhiteSpace(remainingChanges.Output))
                    throw new InvalidOperationException("Не все локальные изменения удалось сохранить в Git stash. Принудительная замена отменена; рабочая папка не переключена.");
                changesSaved = true;
            }

            var localMain = await RunProcess("git", new[] { "branch", "--list", Branch }, _projectPath);
            string? mainBackupBranch = null;
            if (!string.IsNullOrWhiteSpace(localMain.Output))
            {
                mainBackupBranch = $"launcher-backup/force-update-main-{stamp}";
                await RunProcess("git", new[] { "branch", mainBackupBranch, Branch }, _projectPath);
            }

            var envPath = Path.Combine(_projectPath, EnvFile);
            string? envBackupPath = null;
            if (File.Exists(envPath))
            {
                var backupDirectory = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "REZO MARKET Launcher", "backups");
                Directory.CreateDirectory(backupDirectory);
                envBackupPath = Path.Combine(backupDirectory, $"infra-env-{stamp}.bak");
                File.Copy(envPath, envBackupPath, true);
            }

            try
            {
                await RunProcess("git", new[] { "switch", "--force-create", Branch, $"origin/{Branch}" }, _projectPath);
                await RunProcess("git", new[] { "reset", "--hard", $"origin/{Branch}" }, _projectPath);
            }
            finally
            {
                if (envBackupPath != null && File.Exists(envBackupPath))
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(envPath)!);
                    File.Copy(envBackupPath, envPath, true);
                    File.Delete(envBackupPath);
                    Log("Локальный infra/.env восстановлен из временной резервной копии.");
                }
            }

            await EnsureEnvFile();
            var finalRevision = (await RunProcess("git", new[] { "rev-parse", "--short", "HEAD" }, _projectPath)).Output.Trim();
            var backupSummary = changesSaved
                ? "Изменения и новые файлы сохранены в Git stash; автоматическое восстановление не выполнялось."
                : "Рабочая папка была чистой, Git stash не создавался.";
            var branchSummary = mainBackupBranch == null
                ? $"Текущий коммит сохранён в {headBackupBranch}."
                : $"Текущий коммит сохранён в {headBackupBranch}; прежняя локальная main сохранена в {mainBackupBranch}.";
            return $"Код синхронизирован с GitHub/{Branch}: {finalRevision} (цель {targetRevision}). {branchSummary} {backupSummary} Файл infra/.env сохранён; Docker volumes не затронуты. Исходная ветка: {currentBranch}, коммит: {currentRevision}.";
        });
    }

    private async Task Compose(params string[] args)
    {
        if (!IsProjectInstalled()) throw new InvalidOperationException("Сначала установите проект.");
        await CheckGitDocker();
        var all = new List<string> { "compose", "-f", ComposeFile, "--env-file", EnvFile };
        all.AddRange(args);
        await RunProcess("docker", all, _projectPath);
    }

    private async void Start_Click(object sender, RoutedEventArgs e) => await RunBusy("Запуск магазина", async () =>
    {
        if (!IsProjectInstalled()) throw new InvalidOperationException("Сначала установите проект.");
        await EnsureEnvFile();
        await Compose("up", "-d", "--build");
        return "Команда docker compose up -d --build выполнена. Готовность сервисов проверьте через «Проверить состояние».";
    });

    private async void Restart_Click(object sender, RoutedEventArgs e) => await RunBusy("Перезапуск контейнеров", async () =>
    {
        await Compose("restart");
        return "Контейнеры перезапущены. Docker Desktop и данные БД не перезапускались/не сбрасывались.";
    });

    private async void Stop_Click(object sender, RoutedEventArgs e) => await RunBusy("Остановка", async () =>
    {
        await Compose("stop");
        return "Контейнеры остановлены. Данные PostgreSQL и Docker volumes сохранены.";
    });

    private async void Status_Click(object sender, RoutedEventArgs e) => await RunBusy("Проверка состояния", async () =>
    {
        await Compose("ps");
        return "Список контейнеров получен. Подробные статусы приведены выше в журнале.";
    });

    private void OpenStore_Click(object sender, RoutedEventArgs e) => OpenUrl("http://127.0.0.1:4173");
    private void OpenAdmin_Click(object sender, RoutedEventArgs e) => OpenUrl("http://127.0.0.1:3002/admin");

    private void OpenUrl(string url)
    {
        try
        {
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            LogOperation("УСПЕШНО", "Открытие браузера", url);
        }
        catch (Exception ex)
        {
            LogOperation("СБОЙ", "Открытие браузера", ShortSummary(ex.Message));
        }
    }

    private void OpenFolder_Click(object sender, RoutedEventArgs e)
    {
        if (Directory.Exists(_projectPath))
        {
            Process.Start(new ProcessStartInfo("explorer.exe", _projectPath) { UseShellExecute = true });
            LogOperation("УСПЕШНО", "Открытие папки", _projectPath);
        }
        else
        {
            LogOperation("СБОЙ", "Открытие папки", "Папка проекта пока не существует.");
            MessageBox.Show(this, "Папка проекта пока не существует.", "REZO MARKET Launcher");
        }
    }

    private sealed class LauncherSettings
    {
        public string ProjectPath { get; set; } = "";
    }

    private sealed record ProcessResult(int ExitCode, string Output);
}