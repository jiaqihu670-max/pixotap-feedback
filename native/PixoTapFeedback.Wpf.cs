// WPF (.NET 8+). Include web/pixotap.png as a WPF Resource in the application.
// PixoTap.PixoTapFeedback.Attach(RootGrid, "https://feedback.example.org", "/orders", "1.0");
#nullable enable
using System;
using System.Globalization;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace PixoTap;

/// <summary>Anonymous feedback layer. Only needs the public service origin.</summary>
public sealed class PixoTapFeedback : Grid, IDisposable
{
    public static PixoTapFeedback Attach(Grid host, string baseUrl, string page, string version = "1.0",
        Thickness? inset = null, HorizontalAlignment horizontal = HorizontalAlignment.Right,
        VerticalAlignment vertical = VerticalAlignment.Bottom)
    {
        ArgumentNullException.ThrowIfNull(host);
        foreach (UIElement child in host.Children)
            if (child is PixoTapFeedback)
                throw new InvalidOperationException("Dispose the existing PixoTap layer before attaching another.");

        var layer = new PixoTapFeedback(new FeedbackDelivery(baseUrl, page, version));
        layer.launch.Margin = inset ?? new Thickness(20);
        layer.launch.HorizontalAlignment = horizontal;
        layer.launch.VerticalAlignment = vertical;
        SetRowSpan(layer, Math.Max(1, host.RowDefinitions.Count));
        SetColumnSpan(layer, Math.Max(1, host.ColumnDefinitions.Count));
        SetZIndex(layer, int.MaxValue);
        host.Children.Add(layer);
        return layer;
    }

    private readonly FeedbackDelivery delivery;
    private readonly Labels words = Labels.Localized(CultureInfo.CurrentUICulture);
    private readonly Button launch, send, redraw;
    private readonly Canvas surface = new() { Background = new SolidColorBrush(Color.FromArgb(28, 20, 20, 20)) };
    private readonly Border mark = new()
    {
        BorderThickness = new Thickness(2), BorderBrush = Brushes.OrangeRed,
        Background = new SolidColorBrush(Color.FromArgb(35, 255, 100, 55)),
        CornerRadius = new CornerRadius(5), IsHitTestVisible = false
    };
    private readonly DockPanel hint = new() {
        HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Top,
        Margin = new Thickness(8) };
    private readonly TextBox input = new()
    {
        AcceptsReturn = true, TextWrapping = TextWrapping.Wrap, VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
        MaxLength = 1200, Height = 92, FontSize = 15, Padding = new Thickness(7), Margin = new Thickness(0, 8, 0, 4)
    };
    private readonly TextBlock status = new() { TextWrapping = TextWrapping.Wrap, FontSize = 13, Foreground = Brushes.DimGray };
    private readonly ScrollViewer form = new() { VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
        HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, MaxWidth = 420, Margin = new Thickness(10) };
    private Point? anchor;
    private TouchDevice? finger;
    private Rect selection;
    private Size viewport;
    private CancellationTokenSource? pending;

    private PixoTapFeedback(FeedbackDelivery client)
    {
        delivery = client;
        ClipToBounds = true;
        UseLayoutRounding = true;
        var badge = new StackPanel { Orientation = Orientation.Horizontal };
        badge.Children.Add(new Image { Source = new BitmapImage(new Uri("pack://application:,,,/web/pixotap.png")),
            Width = 26, Height = 26, Stretch = Stretch.Uniform, Margin = new Thickness(0, 0, 6, 0) });
        badge.Children.Add(Text(words.Badge, 14));
        launch = ActionButton(words.Badge, Open);
        launch.Background = Brushes.Transparent;
        launch.BorderThickness = new Thickness(0);
        launch.Padding = new Thickness(0);
        launch.Content = Card(badge, 22, new Thickness(9, 7, 13, 7));

        surface.Children.Add(mark);
        surface.Cursor = Cursors.Cross;
        surface.MouseLeftButtonDown += (_, e) => {
            if (finger != null || !Drawing || !surface.CaptureMouse()) return;
            Begin(e.GetPosition(surface)); e.Handled = true;
        };
        surface.MouseMove += (_, e) => {
            if (surface.IsMouseCaptured) Draw(e.GetPosition(surface));
        };
        surface.MouseLeftButtonUp += (_, e) => {
            if (!surface.IsMouseCaptured) return;
            Finish(e.GetPosition(surface)); surface.ReleaseMouseCapture(); e.Handled = true;
        };
        surface.LostMouseCapture += (_, _) => { if (finger == null) AbortDrag(); };
        surface.TouchDown += (_, e) => {
            e.Handled = true;
            if (!Drawing || finger != null || anchor != null || !e.TouchDevice.Capture(surface)) return;
            finger = e.TouchDevice;
            Begin(e.GetTouchPoint(surface).Position);
        };
        surface.TouchMove += (_, e) => {
            e.Handled = true;
            if (finger == e.TouchDevice) Draw(e.GetTouchPoint(surface).Position);
        };
        surface.TouchUp += (_, e) => {
            e.Handled = true;
            if (finger != e.TouchDevice) return;
            Finish(e.GetTouchPoint(surface).Position);
            e.TouchDevice.Capture(null);
        };
        surface.LostTouchCapture += (_, e) => {
            if (finger == e.TouchDevice) { finger = null; AbortDrag(); }
        };
        SizeChanged += (_, _) => {
            if (anchor != null) ReleaseDrag();
            else if (form.IsVisible) ShowMark();
        };

        var cancel = ActionButton(words.Cancel, Close);
        DockPanel.SetDock(cancel, Dock.Right);
        hint.Children.Add(cancel);
        var instruction = Card(Text(words.Select, 14), 10, new Thickness(10, 6, 10, 6));
        instruction.IsHitTestVisible = false;
        hint.Children.Add(instruction);
        var editor = new StackPanel();
        var actions = new WrapPanel { HorizontalAlignment = HorizontalAlignment.Right };
        actions.Children.Add(redraw = ActionButton(words.Redraw, DrawAgain));
        actions.Children.Add(ActionButton(words.Cancel, Close));
        actions.Children.Add(send = ActionButton(words.Send, Send));
        AutomationProperties.SetName(input, words.Badge);
        AutomationProperties.SetLiveSetting(status, AutomationLiveSetting.Polite);
        input.TextChanged += (_, _) => UpdateSendButton();
        editor.Children.Add(Text(words.Badge, 16));
        editor.Children.Add(input);
        editor.Children.Add(status);
        editor.Children.Add(actions);
        form.Content = Card(editor, 14, new Thickness(14));

        Children.Add(launch);
        Children.Add(surface);
        Children.Add(hint);
        Children.Add(form);
        surface.Visibility = hint.Visibility = mark.Visibility = form.Visibility = Visibility.Collapsed;
        PreviewKeyDown += (_, e) => {
            if (!surface.IsVisible) return;
            if (e.Key == Key.Escape) { e.Handled = true; Close(); }
            else if (e.Key == Key.Enter && Keyboard.Modifiers == ModifierKeys.Control && form.IsVisible)
            {
                e.Handled = true;
                if (send.IsEnabled) Send();
            }
        };
        Unloaded += (_, _) => Reset();
    }

    private static TextBlock Text(string value, double size) => new()
    {
        Text = value, FontSize = size, FontWeight = FontWeights.SemiBold,
        Foreground = Brushes.Black, VerticalAlignment = VerticalAlignment.Center, TextWrapping = TextWrapping.Wrap
    };

    private static Border Card(UIElement child, int radius, Thickness padding) => new()
    {
        Child = child, CornerRadius = new CornerRadius(radius), Padding = padding, Background = Brushes.White,
        BorderBrush = Brushes.LightGray, BorderThickness = new Thickness(1)
    };

    private static Button ActionButton(string label, Action action)
    {
        var button = new Button { Content = label, MinHeight = 44, Padding = new Thickness(10, 5, 10, 5),
            Margin = new Thickness(3), FontSize = 14 };
        AutomationProperties.SetName(button, label);
        button.Click += (_, e) => { e.Handled = true; action(); };
        return button;
    }

    public void Open()
    {
        if (surface.IsVisible) return;
        launch.Visibility = Visibility.Collapsed;
        KeyboardNavigation.SetTabNavigation(this, KeyboardNavigationMode.Cycle);
        surface.Visibility = Visibility.Visible;
        DrawAgain();
    }

    private bool Drawing => surface.IsVisible && !form.IsVisible;
    private void DrawAgain()
    {
        form.Visibility = mark.Visibility = Visibility.Collapsed;
        hint.Visibility = Visibility.Visible;
        surface.Cursor = Cursors.Cross;
        hint.Children[0].Focus();
    }

    private void Begin(Point point)
    {
        anchor = point;
        hint.Visibility = Visibility.Collapsed;
        Draw(point);
    }

    private void Draw(Point end)
    {
        if (anchor is not Point start || ActualWidth < 1 || ActualHeight < 1) return;
        viewport = RenderSize;
        var box = new Rect(start, end);
        // A tap gets a small, bounded selection. All geometry is in device-independent pixels.
        double w = Math.Clamp(box.Width, Math.Min(12, ActualWidth), ActualWidth);
        double h = Math.Clamp(box.Height, Math.Min(12, ActualHeight), ActualHeight);
        double x = Math.Clamp(box.X + (box.Width - w) / 2, 0, ActualWidth - w);
        double y = Math.Clamp(box.Y + (box.Height - h) / 2, 0, ActualHeight - h);
        selection = new Rect(x / ActualWidth, y / ActualHeight, w / ActualWidth, h / ActualHeight);
        ShowMark();
    }

    private void ShowMark()
    {
        Canvas.SetLeft(mark, selection.Left * ActualWidth);
        Canvas.SetTop(mark, selection.Top * ActualHeight);
        mark.Width = selection.Width * ActualWidth;
        mark.Height = selection.Height * ActualHeight;
        mark.Visibility = Visibility.Visible;
    }

    private void Finish(Point end)
    {
        if (anchor == null) return;
        if (ActualWidth < 1 || ActualHeight < 1) { AbortDrag(); return; }
        Draw(end);
        anchor = null;
        surface.Cursor = Cursors.Arrow;
        form.VerticalAlignment = selection.Top + selection.Height / 2 > .5
            ? VerticalAlignment.Top : VerticalAlignment.Bottom;
        form.Visibility = Visibility.Visible;
        status.Text = words.Privacy;
        UpdateSendButton();
        input.Focus();
    }

    private void AbortDrag()
    {
        if (anchor == null) return;
        anchor = null;
        mark.Visibility = Visibility.Collapsed;
        hint.Visibility = Visibility.Visible;
    }

    private void ReleaseDrag()
    {
        AbortDrag();
        surface.ReleaseMouseCapture();
        finger?.Capture(null);
        finger = null;
    }

    private void UpdateSendButton() =>
        send.IsEnabled = pending == null && !string.IsNullOrWhiteSpace(input.Text) && input.Text.Length <= 1200;

    private async void Send()
    {
        if (pending != null || !form.IsVisible || !send.IsEnabled) return;
        using var attempt = new CancellationTokenSource();
        pending = attempt;
        input.IsReadOnly = true;
        redraw.IsEnabled = send.IsEnabled = false;
        status.Text = words.Sending;
        bool ok = await delivery.Submit(input.Text.Trim(), viewport.Width, viewport.Height,
            selection.X, selection.Y, selection.Width, selection.Height, attempt.Token);
        if (attempt.IsCancellationRequested) return;
        status.Text = ok ? words.Sent : words.Failed;
        if (ok)
        {
            await Task.Delay(1200);
            if (!attempt.IsCancellationRequested) Close();
            return;
        }
        pending = null;
        input.IsReadOnly = false;
        redraw.IsEnabled = true;
        UpdateSendButton();
        send.Focus();
    }

    private void Reset()
    {
        pending?.Cancel();
        pending = null;
        ReleaseDrag();
        delivery.Reset();
        input.Clear();
        input.IsReadOnly = false;
        redraw.IsEnabled = true;
        surface.Visibility = hint.Visibility = form.Visibility = mark.Visibility = Visibility.Collapsed;
        launch.Visibility = Visibility.Visible;
        KeyboardNavigation.SetTabNavigation(this, KeyboardNavigationMode.Continue);
    }

    public void Close() { Reset(); launch.Focus(); }
    public void Dispose() { Reset(); (Parent as Grid)?.Children.Remove(this); }

    private sealed record Labels(string Badge, string Select, string Cancel, string Redraw, string Send,
        string Sending, string Sent, string Failed, string Privacy)
    {
        public static Labels Localized(CultureInfo culture) => culture.TwoLetterISOLanguageName switch
        {
            "zh" when Regex.IsMatch(culture.Name, "-(Hant|TW|HK|MO)(-|$)", RegexOptions.IgnoreCase) =>
                new("回饋", "拖曳框選或點選位置", "取消", "重選", "傳送", "傳送中…", "回饋已送達",
                    "未確認送達，請重試。", "只傳送留言、頁面、版本和位置，不含截圖。"),
            "zh" => new("反馈", "拖动框选或点选位置", "取消", "重选", "发送", "发送中…", "反馈已送达",
                "未确认送达，请重试。", "只发送留言、页面、版本和位置，不含截图。"),
            "ja" => new("フィードバック", "ドラッグまたはタップして選択", "キャンセル", "再選択", "送信",
                "送信中…", "送信しました", "送信を確認できません。再度お試しください。",
                "コメント、画面名、バージョン、位置のみ送信します。画像は含みません。"),
            "ko" => new("피드백", "드래그하거나 탭하여 선택", "취소", "다시 선택", "보내기", "전송 중…",
                "전송했습니다", "전송을 확인할 수 없습니다. 다시 시도하세요.",
                "의견, 페이지, 버전, 위치만 전송합니다. 화면 캡처는 포함하지 않습니다."),
            "es" => new("Comentarios", "Arrastra o toca para seleccionar", "Cancelar", "Volver a marcar",
                "Enviar", "Enviando…", "Enviado", "No se confirmó el envío. Inténtalo de nuevo.",
                "Solo se envían el comentario, la página, la versión y la posición. Sin capturas."),
            "de" => new("Feedback", "Ziehen oder tippen zum Markieren", "Abbrechen", "Neu markieren",
                "Senden", "Wird gesendet…", "Gesendet", "Versand unbestätigt. Bitte erneut versuchen.",
                "Nur Kommentar, Seite, Version und Position werden gesendet. Kein Screenshot."),
            "fr" => new("Avis", "Glissez ou touchez pour sélectionner", "Annuler", "Resélectionner", "Envoyer",
                "Envoi…", "Avis envoyé", "Envoi non confirmé. Veuillez réessayer.",
                "Seuls le commentaire, la page, la version et la position sont envoyés. Aucune capture."),
            "pt" => new("Feedback", "Arraste ou toque para selecionar", "Cancelar", "Marcar de novo", "Enviar",
                "Enviando…", "Enviado", "Envio não confirmado. Tente novamente.",
                "Envia apenas o comentário, a página, a versão e a posição. Sem capturas de tela."),
            _ => new("Feedback", "Drag or tap to select", "Cancel", "Redraw", "Send", "Sending…", "Feedback sent",
                "Delivery not confirmed. Please retry.", "Sends your note, page, version and location. No screenshot.")
        };
    }
}

internal sealed class FeedbackDelivery
{
    private static readonly HttpClient Client = new(new HttpClientHandler
    {
        AllowAutoRedirect = false, UseCookies = false, UseDefaultCredentials = false
    }) { Timeout = TimeSpan.FromSeconds(15), MaxResponseContentBufferSize = 16384 };

    private readonly Uri endpoint;
    private readonly string page;
    private readonly string version;
    private (string, double, double, double, double, double, double)? previous;
    private string id = "";

    internal FeedbackDelivery(string baseUrl, string page, string version)
    {
        var origin = new Uri(baseUrl, UriKind.Absolute);
        if ((origin.Scheme != "https" && !(origin.Scheme == "http" && origin.IsLoopback))
            || origin.UserInfo.Length != 0 || origin.AbsolutePath != "/" || origin.Query != "" || origin.Fragment != "")
            throw new ArgumentException("Expected a public HTTPS origin or loopback HTTP origin.", nameof(baseUrl));
        if (page.Length is < 1 or > 180 || !Regex.IsMatch(page, @"\A[\p{L}\p{N}._~:/@%+-]+\z"))
            throw new ArgumentException("Use a static page name without query or fragment.", nameof(page));
        if (string.IsNullOrWhiteSpace(version) || version.Length > 60 || !Regex.IsMatch(version, @"\A[\p{L}\p{N} ._+—-]+\z"))
            throw new ArgumentException("Invalid app version.", nameof(version));
        endpoint = new Uri(origin, "/api/feedback");
        this.page = page;
        this.version = version;
    }

    internal void Reset() => previous = null;

    internal async Task<bool> Submit(string text, double width, double height, double x, double y,
        double w, double h, CancellationToken cancellation)
    {
        // Preserve the ID on an uncertain retry, but never reuse it for a different body.
        var current = (text, width, height, x, y, w, h);
        if (previous != current) id = Guid.NewGuid().ToString("N");
        previous = current;
        var body = JsonSerializer.Serialize(new
        {
            id, page, version, viewport = new { width, height },
            notes = new[] { new { target = "area", rect = new[] { x, y, w, h }, text } }
        });
        try
        {
            using var content = new StringContent(body, Encoding.UTF8, "application/json");
            using var response = await Client.PostAsync(endpoint, content, cancellation);
            if (response.StatusCode != HttpStatusCode.Created) return false;
            using var result = JsonDocument.Parse(await response.Content.ReadAsStringAsync(cancellation));
            return result.RootElement.ValueKind == JsonValueKind.Object
                && result.RootElement.TryGetProperty("id", out var returned)
                && returned.ValueKind == JsonValueKind.String && returned.GetString() == id;
        }
        catch (Exception e) when (e is HttpRequestException or OperationCanceledException or JsonException or System.IO.IOException)
        {
            return false;
        }
    }
}
