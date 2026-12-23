using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Windows;
using Forms = System.Windows.Forms;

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
        Log("Если Git обнаружит локальные изменения, обновление остановится без перезаписи файлов.");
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

    private async Task RunBusy(string title, Func<Task> action)
    {
        if (_busy) return;
        _busy = true; SetButtons(false); BusyText.Text = title.ToUpperInvariant(); BusyBar.IsIndeterminate = true;
        try { await action(); Log("Операция завершена."); }
        catch (Exception ex) { Log("ОШИБКА: " + ex.Message); MessageBox.Show(this, ex.Message, "REZO MARKET Launcher", MessageBoxButton.OK, MessageBoxImage.Error); }
        finally { BusyBar.IsIndeterminate = false; BusyText.Text = "ГОТОВ"; _busy = false; SetButtons(true); }
    }

    private void SetButtons(bool enabled)
    {
        InstallButton.IsEnabled = enabled; UpdateButton.IsEnabled = enabled; StartButton.IsEnabled = enabled;
        RestartButton.IsEnabled = enabled; StopButton.IsEnabled = enabled; StatusButton.IsEnabled = enabled;
    }

    private async Task<ProcessResult> RunProcess(string file, IEnumerable<string> args, string? workingDirectory = null)
    {
        var psi = new ProcessStartInfo(file) { WorkingDirectory = workingDirectory ?? (_projectPath.Length > 0 ? _projectPath : Environment.CurrentDirectory), UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8 };
        foreach (var arg in args) psi.ArgumentList.Add(arg);
        using var process = new Process { StartInfo = psi, EnableRaisingEvents = true };
        var output = new StringBuilder();
        process.OutputDataReceived += (_, e) => { if (e.Data != null) { output.AppendLine(e.Data); Log(e.Data); } };
        process.ErrorDataReceived += (_, e) => { if (e.Data != null) { output.AppendLine(e.Data); Log(e.Data); } };
        try { process.Start(); process.BeginOutputReadLine(); process.BeginErrorReadLine(); await process.WaitForExitAsync(); }
        catch (System.ComponentModel.Win32Exception ex) { throw new InvalidOperationException($"Не удалось запустить {file}. Установите программу и проверьте PATH. {ex.Message}"); }
        if (process.ExitCode != 0) throw new InvalidOperationException($"{Path.GetFileName(file)} завершился с кодом {process.ExitCode}.{Environment.NewLine}{output}");
        return new ProcessResult(process.ExitCode, output.ToString());
    }

    private async Task CheckGitDocker()
    {
        await RunProcess("git", new[] { "--version" });
        await RunProcess("docker", new[] { "compose", "version" });
        await RunProcess("docker", new[] { "info", "--format", "{{.ServerVersion}}" });
    }

    private bool IsProjectInstalled() => Directory.Exists(Path.Combine(_projectPath, ".git")) && File.Exists(Path.Combine(_projectPath, ComposeFile));

    private Task EnsureEnvFile()
    {
        var envPath = Path.Combine(_projectPath, "infra", ".env");
        if (File.Exists(envPath)) { Log("Найден существующий infra/.env — оставляем без изменений."); return Task.CompletedTask; }
        var example = Path.Combine(_projectPath, "infra", ".env.example");
        if (!File.Exists(example)) throw new InvalidOperationException("Не найден infra/.env.example.");
        Directory.CreateDirectory(Path.GetDirectoryName(envPath)!); File.Copy(example, envPath);
        Log("Создан infra/.env из примера. Заполните секреты для внешних интеграций.");
        return Task.CompletedTask;
    }

    private void ChooseFolder_Click(object sender, RoutedEventArgs e)
    {
        using var dialog = new Forms.FolderBrowserDialog { Description = "Выберите папку REZO MARKET", UseDescriptionForTitle = true, SelectedPath = Directory.Exists(_projectPath) ? _projectPath : "" };
        if (dialog.ShowDialog() == Forms.DialogResult.OK) { _projectPath = dialog.SelectedPath; SaveSettings(); Log("Папка выбрана: " + _projectPath); }
    }

    private async void Install_Click(object sender, RoutedEventArgs e) => await RunBusy("Установка", async () =>
    {
        await CheckGitDocker();
        if (IsProjectInstalled()) { Log("Проект уже установлен. Повторное скачивание не требуется."); await EnsureEnvFile(); return; }
        if (Directory.Exists(_projectPath) && Directory.EnumerateFileSystemEntries(_projectPath).Any())
            throw new InvalidOperationException("Папка не пуста и не является клоном REZO MARKET. Выберите пустую папку, чтобы не затронуть файлы.");
        var parent = Path.GetDirectoryName(_projectPath.TrimEnd(Path.DirectorySeparatorChar));
        if (string.IsNullOrWhiteSpace(parent)) throw new InvalidOperationException("Некорректный путь установки.");
        Directory.CreateDirectory(parent);
        await RunProcess("git", new[] { "clone", "--branch", Branch, "--single-branch", RepoUrl, _projectPath }, parent);
        SaveSettings(); await EnsureEnvFile();
        Log("Репозиторий клонирован. Следующие запуски используют эту копию.");
    });

    private async void Update_Click(object sender, RoutedEventArgs e) => await RunBusy("Обновление GitHub", async () =>
    {
        if (!IsProjectInstalled()) throw new InvalidOperationException("Сначала установите проект или выберите существующую папку.");
        await CheckGitDocker();
        var status = await RunProcess("git", new[] { "status", "--porcelain" }, _projectPath);
        if (!string.IsNullOrWhiteSpace(status.Output))
            throw new InvalidOperationException("Есть локальные изменения или новые файлы. Обновление остановлено, чтобы ничего не перезаписать. Сначала сохраните изменения в commit/stash.");
        await RunProcess("git", new[] { "fetch", "origin", Branch }, _projectPath);
        await RunProcess("git", new[] { "pull", "--ff-only", "origin", Branch }, _projectPath);
        await EnsureEnvFile();
        Log("Код обновлён. infra/.env и Docker volumes не удалялись.");
    });

    private async Task Compose(params string[] args)
    {
        if (!IsProjectInstalled()) throw new InvalidOperationException("Сначала установите проект.");
        await CheckGitDocker();
        var all = new List<string> { "compose", "-f", ComposeFile, "--env-file", EnvFile };
        all.AddRange(args); await RunProcess("docker", all, _projectPath);
    }

    private async void Start_Click(object sender, RoutedEventArgs e) => await RunBusy("Запуск магазина", async () =>
    {
        if (!IsProjectInstalled()) throw new InvalidOperationException("Сначала установите проект.");
        await EnsureEnvFile(); await Compose("up", "-d", "--build");
        Log("Запуск отправлен. Проверить готовность можно кнопкой «Проверить состояние».");
    });

    private async void Restart_Click(object sender, RoutedEventArgs e) => await RunBusy("Перезапуск контейнеров", async () =>
    {
        await Compose("restart"); Log("Перезапущены контейнеры. Docker Desktop как служба не перезапускался.");
    });

    private async void Stop_Click(object sender, RoutedEventArgs e) => await RunBusy("Остановка", async () =>
    {
        await Compose("stop"); Log("Контейнеры остановлены. Данные и volumes сохранены.");
    });

    private async void Status_Click(object sender, RoutedEventArgs e) => await RunBusy("Проверка состояния", async () =>
    {
        await Compose("ps"); Log("Проверка завершена. Смотрите статусы healthy.");
    });

    private void OpenStore_Click(object sender, RoutedEventArgs e) => OpenUrl("http://127.0.0.1:4173");
    private void OpenAdmin_Click(object sender, RoutedEventArgs e) => OpenUrl("http://127.0.0.1:3002/admin");
    private void OpenUrl(string url)
    {
        try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); }
        catch (Exception ex) { Log("Не удалось открыть браузер: " + ex.Message); }
    }
    private void OpenFolder_Click(object sender, RoutedEventArgs e)
    {
        if (Directory.Exists(_projectPath)) Process.Start(new ProcessStartInfo("explorer.exe", _projectPath) { UseShellExecute = true });
        else MessageBox.Show(this, "Папка проекта пока не существует.", "REZO MARKET Launcher");
    }

    private sealed class LauncherSettings { public string ProjectPath { get; set; } = ""; }
    private sealed record ProcessResult(int ExitCode, string Output);
}