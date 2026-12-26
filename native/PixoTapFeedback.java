// PixoTap Feedback | MIT | Android 7+ (API 24), Java 8. Add your app's package declaration above.
// Add android.permission.INTERNET and web/pixotap.png as res/drawable-nodpi/pixotap.png.
// If your app registers a global java.net.CookieHandler, use an isolated transport instead.
// After setContentView: PixoTapFeedback.attach(this, "https://feedback.example.org", "/player", R.drawable.pixotap);
import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.CookieHandler;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.UUID;
import javax.net.ssl.HttpsURLConnection;

public final class PixoTapFeedback extends FrameLayout {
    private final URL endpoint;
    private final String page;
    private final String[] words;
    private final Paint border = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF box = new RectF();
    private final LinearLayout launch, bar;
    private float startX, startY;
    private boolean marking, dragging;
    private AlertDialog editor;
    private EditText inputField;
    private String lastText, requestId;

    public static PixoTapFeedback attach(Activity activity, String origin, String page, int icon) {
        if (Looper.myLooper() != Looper.getMainLooper()) throw new IllegalStateException("UI thread required");
        PixoTapFeedback view = new PixoTapFeedback(activity, origin, page, icon);
        ViewGroup root = activity.findViewById(android.R.id.content);
        for (int i = root.getChildCount() - 1; i >= 0; i--) {
            if (root.getChildAt(i) instanceof PixoTapFeedback) root.removeViewAt(i);
        }
        root.addView(view, LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT);
        return view;
    }

    public void detach() {
        if (getParent() instanceof ViewGroup) ((ViewGroup) getParent()).removeView(this);
    }

    @Override protected void onDetachedFromWindow() {
        if (editor != null) editor.dismiss();
        editor = null;
        inputField = null;
        super.onDetachedFromWindow();
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private LinearLayout row(int background) {
        LinearLayout row = new LinearLayout(getContext());
        row.setGravity(Gravity.CENTER);
        row.setPadding(dp(12), 0, dp(12), 0);
        row.setMinimumHeight(dp(48));
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(background);
        shape.setCornerRadius(dp(24));
        shape.setStroke(dp(1), 0x19000000);
        row.setBackground(shape);
        row.setElevation(dp(4));
        return row;
    }

    private TextView label(String text, int color) {
        TextView v = new TextView(getContext());
        v.setText(text);
        v.setTextColor(color);
        v.setTextSize(14);
        v.setGravity(Gravity.CENTER);
        v.setPadding(dp(6), dp(6), 0, dp(6));
        return v;
    }

    private PixoTapFeedback(Activity activity, String origin, String page, int icon) {
        super(activity);
        endpoint = endpoint(origin);
        if (page == null || !page.matches("[\\p{L}\\p{N}._~:/@%+-]{1,180}"))
            throw new IllegalArgumentException("Use a short static page label without a query or fragment");
        this.page = page;
        setSaveEnabled(false);
        words = strings(getResources().getConfiguration().getLocales().get(0));
        setWillNotDraw(false);
        border.setColor(0xffff6539);
        border.setStyle(Paint.Style.STROKE);
        border.setStrokeWidth(dp(2));
        launch = row(Color.WHITE);
        ImageView image = new ImageView(activity);
        image.setImageResource(icon);
        launch.addView(image, dp(26), dp(26));
        launch.addView(label(words[0], 0xff20231f));
        launch.setContentDescription(words[0]);
        launch.setFocusable(true);
        launch.setOnClickListener(v -> select(true));
        addView(launch, new LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.END));
        bar = row(0xff202622);
        bar.addView(label(words[1], Color.WHITE), new LinearLayout.LayoutParams(0, -2, 1));
        TextView cancel = label(words[2], Color.WHITE);
        cancel.setMinimumHeight(dp(48));
        cancel.setMinimumWidth(dp(48));
        cancel.setFocusable(true);
        cancel.setOnClickListener(v -> select(false));
        bar.addView(cancel);
        bar.setVisibility(GONE);
        addView(bar, new LayoutParams(-1, -2, Gravity.TOP));
        setPadding(dp(14), dp(14), dp(14), dp(14));
    }

    @Override public WindowInsets onApplyWindowInsets(WindowInsets insets) {
        // Account for root content that is already laid out inside the system bars.
        int[] loc = new int[2];
        getLocationInWindow(loc);
        int gap = dp(14);
        setPadding(gap + Math.max(0, insets.getSystemWindowInsetLeft() - loc[0]),
                gap + Math.max(0, insets.getSystemWindowInsetTop() - loc[1]),
                gap + Math.max(0, insets.getSystemWindowInsetRight() + loc[0] + getWidth() - getRootView().getWidth()),
                gap + Math.max(0, insets.getSystemWindowInsetBottom() + loc[1] + getHeight() - getRootView().getHeight()));
        return insets;
    }

    @Override protected void onSizeChanged(int w, int h, int oldW, int oldH) {
        dragging = false;
        if (editor == null) box.setEmpty();
        post(this::requestApplyInsets);
    }

    private void select(boolean active) {
        marking = active;
        dragging = false;
        box.setEmpty();
        lastText = requestId = null;
        launch.setVisibility(active ? GONE : VISIBLE);
        bar.setVisibility(active ? VISIBLE : GONE);
        if (active) announceForAccessibility(words[1]);
        invalidate();
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (!marking) return;
        canvas.drawColor(0x33000000);
        if (!box.isEmpty()) canvas.drawRoundRect(box, dp(6), dp(6), border);
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        if (!marking || editor != null) return false;
        float x = Math.max(0, Math.min(getWidth(), e.getX()));
        float y = Math.max(0, Math.min(getHeight(), e.getY()));
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                startX = x; startY = y; dragging = true;
                break;
            case MotionEvent.ACTION_POINTER_DOWN:
            case MotionEvent.ACTION_CANCEL:
                dragging = false; box.setEmpty();
                break;
            case MotionEvent.ACTION_MOVE:
            case MotionEvent.ACTION_UP:
                if (!dragging) break;
                box.set(Math.min(x, startX), Math.min(y, startY), Math.max(x, startX), Math.max(y, startY));
                if (e.getActionMasked() == MotionEvent.ACTION_UP) {
                    dragging = false;
                    int radius = dp(22);
                    if (box.width() < dp(4)) { box.left = Math.max(0, x - radius); box.right = Math.min(getWidth(), x + radius); }
                    if (box.height() < dp(4)) { box.top = Math.max(0, y - radius); box.bottom = Math.min(getHeight(), y + radius); }
                    compose();
                }
                break;
        }
        invalidate();
        return true;
    }

    private void compose() {
        final int width = getWidth(), height = getHeight();
        final RectF region = new RectF(box);
        final EditText text = new EditText(getContext());
        inputField = text;
        text.setSaveEnabled(false);
        FrameLayout input = new FrameLayout(getContext());
        input.setPadding(dp(20), dp(6), dp(20), 0);
        input.addView(text, LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
        text.setHint(words[3]);
        text.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        text.setFilters(new InputFilter[]{new InputFilter.LengthFilter(1200)});
        text.setMinLines(2);
        text.setMaxLines(5);
        AlertDialog dialog = new AlertDialog.Builder(getContext()).setTitle(words[0])
                .setMessage(words[4]).setView(input)
                .setPositiveButton(words[5], null).setNegativeButton(words[2], null).create();
        editor = dialog;
        dialog.setOnDismissListener(d -> {
            if (editor == d) { editor = null; inputField = null; select(false); }
        });
        dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE
                | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        dialog.show();
        text.requestFocus();
        Button send = dialog.getButton(AlertDialog.BUTTON_POSITIVE);
        send.setOnClickListener(v -> {
            String message = text.getText().toString().trim();
            if (message.isEmpty()) { text.setError(words[3]); return; }
            if (!message.equals(lastText)) {
                lastText = message;
                requestId = UUID.randomUUID().toString();
            }
            final String payload;
            try {
                JSONArray rect = new JSONArray().put(region.left / width).put(region.top / height)
                        .put(region.width() / width).put(region.height() / height);
                JSONObject note = new JSONObject().put("target", "area").put("rect", rect).put("text", message);
                JSONObject viewport = new JSONObject().put("width", width).put("height", height);
                payload = new JSONObject().put("id", requestId).put("page", page).put("version", "Android")
                        .put("viewport", viewport).put("notes", new JSONArray().put(note)).toString();
            } catch (JSONException invalid) { text.setError(words[7]); return; }
            send.setEnabled(false);
            text.setEnabled(false);
            submit(new WeakReference<>(this), endpoint, requestId, payload);
        });
    }

    static URL endpoint(String origin) {
        try {
            URI uri = new URI(origin);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getRawUserInfo() != null
                    || uri.getRawQuery() != null || uri.getRawFragment() != null || !uri.getRawPath().matches("/?"))
                throw new IllegalArgumentException();
            return uri.resolve("/api/feedback").toURL();
        } catch (Exception invalid) { throw new IllegalArgumentException("Expected an HTTPS origin only"); }
    }

    private static void submit(WeakReference<PixoTapFeedback> owner, URL url, String id, String payload) {
        new Thread(() -> {
            boolean delivered;
            try { delivered = postReport(url, id, payload); }
            catch (Exception error) { delivered = false; }
            final boolean ok = delivered;
            new Handler(Looper.getMainLooper()).post(() -> {
                PixoTapFeedback view = owner.get();
                if (view == null || !view.isAttachedToWindow() || !id.equals(view.requestId)) return;
                AlertDialog dialog = view.editor;
                if (dialog == null || !dialog.isShowing()) return;
                if (ok) {
                    dialog.dismiss();
                    Toast.makeText(view.getContext().getApplicationContext(), view.words[6], Toast.LENGTH_SHORT).show();
                } else {
                    dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(true);
                    view.inputField.setEnabled(true);
                    view.inputField.requestFocus();
                    dialog.setMessage(view.words[7]);
                }
            });
        }, "PixoTapFeedback").start();
    }

    private static boolean postReport(URL url, String id, String payload) throws Exception {
        // Never inherit an app-wide cookie jar or follow a redirect with the report.
        if (!"https".equals(url.getProtocol()) || CookieHandler.getDefault() != null) return false;
        HttpsURLConnection c = (HttpsURLConnection) url.openConnection();
        try {
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(8000);
            c.setReadTimeout(12000);
            c.setRequestMethod("POST");
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(bytes.length);
            c.setDoOutput(true);
            try (OutputStream stream = c.getOutputStream()) { stream.write(bytes); }
            int status = c.getResponseCode();
            if (status != 200 && status != 201) return false;
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream body = new ByteArrayOutputStream();
                byte[] buffer = new byte[1024];
                for (int n; (n = in.read(buffer)) != -1;) {
                    if (body.size() + n > 8192) return false;
                    body.write(buffer, 0, n);
                }
                return id.equals(new JSONObject(body.toString("UTF-8")).optString("id"));
            }
        } finally { c.disconnect(); }
    }

    static String[] strings(Locale locale) {
        switch (locale.getLanguage()) {
            case "zh":
                if ("Hant".equals(locale.getScript()) || (locale.getScript().isEmpty() && locale.getCountry().matches("TW|HK|MO")))
                    return new String[]{"回饋","拖曳框選或點一下","取消","想改進什麼？","傳送留言、頁面與框選位置，不含截圖。","傳送","已傳送","傳送失敗，請重試。"};
                return new String[]{"反馈","拖动框选或点一下","取消","希望怎么改？","发送留言、页面与框选位置，不含截图。","发送","已发送","发送失败，请重试。"};
            case "ja": return new String[]{"フィードバック","ドラッグまたはタップ","キャンセル","改善してほしい点は？","コメント、ページ、位置を送信。画面画像は含みません。","送信","送信済み","送信できません。再試行してください。"};
            case "ko": return new String[]{"의견 보내기","드래그하거나 탭하세요","취소","어떤 점을 개선할까요?","의견과 페이지, 위치만 전송합니다. 스크린샷은 제외됩니다.","보내기","전송됨","다시 시도해 주세요."};
            case "es": return new String[]{"Comentarios","Marca un área o toca","Cancelar","¿Qué mejorarías?","Se envían el texto, la página y la zona sin capturas.","Enviar","Enviado","No se pudo enviar. Inténtalo de nuevo."};
            case "fr": return new String[]{"Mon avis","Tracez une zone ou touchez","Annuler","Que faut-il améliorer ?","Envoi du texte, de la page et de la zone sans capture.","Envoyer","Envoyé","Échec de l’envoi. Réessayez."};
            case "de": return new String[]{"Feedback","Bereich ziehen oder tippen","Abbrechen","Was sollte sich ändern?","Text, Seite und Bereich werden ohne Screenshot gesendet.","Senden","Gesendet","Senden fehlgeschlagen. Erneut versuchen."};
            case "pt": return new String[]{"Feedback","Arraste ou toque","Cancelar","O que podemos melhorar?","Envia o texto, a página e a área sem captura de tela.","Enviar","Enviado","Falha ao enviar. Tente de novo."};
            default: return new String[]{"Feedback","Drag an area or tap","Cancel","What would you change?","Sends the note, page and selection. No screenshot.","Send","Sent","Could not send. Please try again."};
        }
    }
}
