using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Windows;

namespace REZOMarketLauncher;

public partial class MainWindow : Window
{
    private const string RepoUrl = "https://github.com/alexthanks10039/rezoMarket.git";
    private const string Branch = "main";
    private const string CurrentVersion = "1.1.0";
    private const string ReleaseApi = "https://api.github.com/repos/alexthanks10039/rezoMarket/releases/latest";
    private readonly HttpClient _http = new() { Timeout = TimeSpan.FromMinutes(3) };
    private string? _kaspiJsonPath;
    private string? _latestAssetUrl;
    private string? _latestVersion;
    private const string ComposeFile = "infra/docker-compose.yml";
    private const string EnvFile = "infra/.env";
    private readonly string _settingsFile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "REZO MARKET Launcher", "settings.json");
    private string _projectPath = "";
    private bool _busy;

    public MainWindow()
    {
        InitializeComponent();
        _http.DefaultRequestHeaders.UserAgent.ParseAdd("REZO-MARKET-Launcher/1.1.0");
        VersionText.Text = "v" + CurrentVersion;
        Loaded += async (_, _) => await CheckLauncherUpdates(false);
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
        RestartButton.IsEnabled = enabled; HardRestartButton.IsEnabled = enabled; StopButton.IsEnabled = enabled; StatusButton.IsEnabled = enabled;
        KaspiPreviewButton.IsEnabled = enabled;
    }

    private async Task<ProcessResult> RunProcess(string file, IEnumerable<string> args, string? workingDirectory = null)
    {
        var effectiveWorkingDirectory = workingDirectory;
        if (string.IsNullOrWhiteSpace(effectiveWorkingDirectory))
            effectiveWorkingDirectory = Directory.Exists(_projectPath) ? _projectPath : Environment.CurrentDirectory;
        if (!Directory.Exists(effectiveWorkingDirectory))
            throw new InvalidOperationException($"Рабочая папка не существует: {effectiveWorkingDirectory}");
        var psi = new ProcessStartInfo(file) { WorkingDirectory = effectiveWorkingDirectory, UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8 };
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

    private async Task CheckGit()
    {
        await RunProcess("git", new[] { "--version" }, Environment.CurrentDirectory);
    }

    private async Task CheckDocker()
    {
        await RunProcess("docker", new[] { "compose", "version" }, Environment.CurrentDirectory);
        await RunProcess("docker", new[] { "info", "--format", "{{.ServerVersion}}" }, Environment.CurrentDirectory);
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
        var dialog = new Microsoft.Win32.OpenFolderDialog { Title = "Выберите папку REZO MARKET", InitialDirectory = Directory.Exists(_projectPath) ? _projectPath : Environment.GetFolderPath(Environment.SpecialFolder.UserProfile) };
        if (dialog.ShowDialog(this) == true) { _projectPath = dialog.FolderName; SaveSettings(); Log("Папка выбрана: " + _projectPath); }
    }

    private async void Install_Click(object sender, RoutedEventArgs e) => await RunBusy("Установка", async () =>
    {
        await CheckGit();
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
        await CheckGit();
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
        await CheckDocker();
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


    private async void HardRestart_Click(object sender, RoutedEventArgs e)
    {
        var answer = MessageBox.Show(this,
            "ПОЛНАЯ ПЕРЕЗАГРУЗКА REZO MARKET\n\nВсе Compose-контейнеры будут остановлены и удалены, затем образы пересобраны и контейнеры созданы заново.\n\nPostgreSQL, Docker volumes, infra/.env и файлы проекта СОХРАНЯЮТСЯ.\n\nПродолжить?",
            "Подтверждение полной перезагрузки", MessageBoxButton.YesNo, MessageBoxImage.Warning, MessageBoxResult.No);
        if (answer != MessageBoxResult.Yes) return;
        await RunBusy("Полная перезагрузка", async () =>
        {
            await Compose("down", "--remove-orphans");
            await Compose("up", "-d", "--build", "--force-recreate", "--remove-orphans");
            Log("Полная перезагрузка завершена. Docker volumes не удалялись.");
        });
    }

    private string BackendUrl => BackendUrlBox.Text.Trim().TrimEnd('/');
    private void AddKaspiAuth(HttpRequestMessage request)
    {
        var key = AdminKeyBox.Password.Trim();
        if (!string.IsNullOrEmpty(key)) request.Headers.Add("x-admin-key", key);
        else request.Headers.Add("x-admin-dev-mode", "true");
    }
    private async Task<JsonDocument> KaspiRequest(HttpMethod method, string path, object? body = null)
    {
        if (!Uri.TryCreate(BackendUrl, UriKind.Absolute, out var baseUri) || (baseUri.Scheme != "http" && baseUri.Scheme != "https"))
            throw new InvalidOperationException("Некорректный Backend URL.");
        using var request = new HttpRequestMessage(method, new Uri(baseUri, path.TrimStart('/')));
        AddKaspiAuth(request);
        if (body != null) request.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
        using var response = await _http.SendAsync(request);
        var raw = await response.Content.ReadAsStringAsync();
        if (!response.IsSuccessStatusCode) throw new InvalidOperationException($"Backend вернул {(int)response.StatusCode}: {raw}");
        return JsonDocument.Parse(raw);
    }
    private async void KaspiHealth_Click(object sender, RoutedEventArgs e) => await RunBusy("Проверка backend", async () =>
    {
        using var response = await _http.GetAsync(BackendUrl + "/health");
        if (!response.IsSuccessStatusCode) throw new InvalidOperationException("Backend health: " + response.StatusCode);
        KaspiLogBox.AppendText("Backend доступен.\n");
    });
    private void ChooseKaspiJson_Click(object sender, RoutedEventArgs e)
    {
        var dialog = new Microsoft.Win32.OpenFileDialog { Title = "Выберите JSON с товарами Kaspi", Filter = "JSON (*.json)|*.json|Все файлы (*.*)|*.*" };
        if (dialog.ShowDialog(this) == true) { _kaspiJsonPath = dialog.FileName; KaspiFileText.Text = Path.GetFileName(_kaspiJsonPath); }
    }
    private async void KaspiPreview_Click(object sender, RoutedEventArgs e) => await RunBusy("Предварительный разбор Kaspi", async () =>
    {
        if (string.IsNullOrWhiteSpace(_kaspiJsonPath) || !File.Exists(_kaspiJsonPath)) throw new InvalidOperationException("Сначала выберите JSON-файл.");
        using var source = JsonDocument.Parse(await File.ReadAllTextAsync(_kaspiJsonPath));
        var root = source.RootElement;
        JsonElement rows;
        if (root.ValueKind == JsonValueKind.Array) rows = root;
        else if (root.ValueKind == JsonValueKind.Object && root.TryGetProperty("rows", out var value)) rows = value;
        else throw new InvalidOperationException("JSON должен быть массивом товаров или объектом с полем rows.");
        var payload = new Dictionary<string, object?> { ["sourcePlatform"] = "kaspi", ["rows"] = JsonSerializer.Deserialize<object>(rows.GetRawText()) };
        if (root.ValueKind == JsonValueKind.Object && root.TryGetProperty("sourceUrl", out var sourceUrl)) payload["sourceUrl"] = sourceUrl.GetString();
        using var result = await KaspiRequest(HttpMethod.Post, "/api/admin/shop/imports/preview", payload);
        var batch = result.RootElement.GetProperty("batch");
        var id = batch.GetProperty("id").ToString();
        KaspiBatchIdBox.Text = id;
        KaspiLogBox.AppendText($"Создан preview batch: {id}\nПроверьте отчёт импорта в админке и историю перед публикацией.\n\n");
        await LoadKaspiHistory();
    });
    private async void KaspiHistory_Click(object sender, RoutedEventArgs e) => await RunBusy("История импортов", LoadKaspiHistory);
    private async Task LoadKaspiHistory()
    {
        using var result = await KaspiRequest(HttpMethod.Get, "/api/admin/shop/imports?limit=50");
        KaspiLogBox.AppendText("ИСТОРИЯ ИМПОРТОВ\n");
        foreach (var item in result.RootElement.GetProperty("items").EnumerateArray())
        {
            var id = item.GetProperty("id").ToString();
            var status = item.TryGetProperty("status", out var s) ? s.ToString() : "unknown";
            var created = item.TryGetProperty("created_at", out var t) ? t.ToString() : "";
            KaspiLogBox.AppendText($"{created} | {status} | {id}\n");
        }
        KaspiLogBox.AppendText("\n");
        KaspiLogBox.ScrollToEnd();
    }
    private async void KaspiApprove_Click(object sender, RoutedEventArgs e)
    {
        var id = KaspiBatchIdBox.Text.Trim();
        if (string.IsNullOrWhiteSpace(id)) { MessageBox.Show(this, "Укажите ID preview batch."); return; }
        var answer = MessageBox.Show(this, $"Опубликовать импорт {id}?\n\nУбедитесь, что товары принадлежат REZO MARKET, а цены и категории проверены. Это изменит каталог сайта.",
            "Подтверждение публикации Kaspi", MessageBoxButton.YesNo, MessageBoxImage.Warning, MessageBoxResult.No);
        if (answer != MessageBoxResult.Yes) return;
        await RunBusy("Публикация Kaspi", async () =>
        {
            using var result = await KaspiRequest(HttpMethod.Post, $"/api/admin/shop/imports/{Uri.EscapeDataString(id)}/approve", new { confirm = true });
            KaspiLogBox.AppendText($"Публикация подтверждена: {id}\n");
            await LoadKaspiHistory();
        });
    }

    private async void CheckLauncherUpdates_Click(object sender, RoutedEventArgs e) =>
        await RunBusy("Проверка обновлений лаунчера", async () => await CheckLauncherUpdates(true));

    private async Task CheckLauncherUpdates(bool showResult)
    {
        try
        {
            using var response = await _http.GetAsync(ReleaseApi);
            response.EnsureSuccessStatusCode();
            using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var tag = doc.RootElement.GetProperty("tag_name").GetString() ?? "";
            var version = tag.StartsWith("launcher-v", StringComparison.OrdinalIgnoreCase) ? tag["launcher-v".Length..] : tag.TrimStart('v');
            if (!Version.TryParse(version, out var latest)) throw new InvalidOperationException("Неверный тег релиза: " + tag);
            Version.TryParse(CurrentVersion, out var current);
            var asset = doc.RootElement.GetProperty("assets").EnumerateArray()
                .FirstOrDefault(a => a.GetProperty("name").GetString()?.Equals("REZO.Market.Launcher.exe", StringComparison.OrdinalIgnoreCase) == true);
            if (current != null && latest > current && asset.ValueKind != JsonValueKind.Undefined)
            {
                _latestVersion = version;
                _latestAssetUrl = asset.GetProperty("browser_download_url").GetString();
                UpdateLauncherButton.IsEnabled = true;
                Log("Доступно обновление лаунчера: " + version);
                if (showResult) MessageBox.Show(this, $"Доступна версия {version}. Нажмите «Обновить лаунчер».", "Обновление найдено");
            }
            else
            {
                _latestVersion = null; _latestAssetUrl = null; UpdateLauncherButton.IsEnabled = false;
                if (showResult) MessageBox.Show(this, "Установлена последняя версия лаунчера.", "Обновления");
            }
        }
        catch (Exception ex)
        {
            Log("Не удалось проверить обновления лаунчера: " + ex.Message);
            if (showResult) throw;
        }
    }

    private async void UpdateLauncher_Click(object sender, RoutedEventArgs e) => await RunBusy("Обновление лаунчера", async () =>
    {
        if (string.IsNullOrWhiteSpace(_latestAssetUrl)) throw new InvalidOperationException("Сначала проверьте обновления.");
        var target = Environment.ProcessPath ?? throw new InvalidOperationException("Не найден путь текущего EXE.");
        var staged = Path.Combine(Path.GetTempPath(), "REZO-MARKET-Launcher-" + Guid.NewGuid().ToString("N") + ".exe");
        using (var response = await _http.GetAsync(_latestAssetUrl))
        {
            response.EnsureSuccessStatusCode();
            await using var stream = new FileStream(staged, FileMode.CreateNew, FileAccess.Write, FileShare.None);
            await response.Content.CopyToAsync(stream);
        }
        if (new FileInfo(staged).Length < 1024 * 1024) throw new InvalidOperationException("Скачанный EXE выглядит неполным. Текущая версия сохранена.");
        var script = Path.Combine(Path.GetTempPath(), "rezo-launcher-update-" + Guid.NewGuid().ToString("N") + ".cmd");
        var batch = $"@echo off\r\ntimeout /t 2 /nobreak >nul\r\n:retry\r\ncopy /Y \"{staged}\" \"{target}\" >nul 2>&1\r\nif errorlevel 1 (timeout /t 1 /nobreak >nul & goto retry)\r\ndel \"{staged}\" >nul 2>&1\r\nstart \"\" \"{target}\"\r\ndel \"%~f0\"\r\n";
        await File.WriteAllTextAsync(script, batch, Encoding.ASCII);
        Process.Start(new ProcessStartInfo("cmd.exe", $"/c \"{script}\"") { UseShellExecute = false, CreateNoWindow = true });
        Log("Обновление скачано. Лаунчер перезапустится с новой версией.");
        Application.Current.Shutdown();
    });

    private sealed class LauncherSettings { public string ProjectPath { get; set; } = ""; }
    private sealed record ProcessResult(int ExitCode, string Output);
}