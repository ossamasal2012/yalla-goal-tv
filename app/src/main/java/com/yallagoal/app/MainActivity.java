package com.yallagoal.app;

import android.annotation.SuppressLint;
import android.content.ComponentCallbacks2;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * مضيف Android TV للنسخة التلفزيونية من تطبيق يلا گول (React + Vite).
 * يعرض محتوى assets/www عبر https://appassets.androidplatform.net مع تسريع عتادي كامل
 * وجسر مباشر لمشغل Media3 / ExoPlayer الأصلي (TvPlayerActivity).
 */
public class MainActivity extends AppCompatActivity {

    private static final String APP_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + APP_HOST + "/index.html";
    private static final String WWW_PREFIX = "www/";

    private static WeakReference<MainActivity> activeInstance = new WeakReference<>(null);

    private static final Map<String, String> MIME_TYPES = new HashMap<>();

    static {
        MIME_TYPES.put("html", "text/html");
        MIME_TYPES.put("js", "application/javascript");
        MIME_TYPES.put("mjs", "application/javascript");
        MIME_TYPES.put("css", "text/css");
        MIME_TYPES.put("json", "application/json");
        MIME_TYPES.put("png", "image/png");
        MIME_TYPES.put("jpg", "image/jpeg");
        MIME_TYPES.put("jpeg", "image/jpeg");
        MIME_TYPES.put("webp", "image/webp");
        MIME_TYPES.put("svg", "image/svg+xml");
        MIME_TYPES.put("ico", "image/x-icon");
        MIME_TYPES.put("ttf", "font/ttf");
        MIME_TYPES.put("woff", "font/woff");
        MIME_TYPES.put("woff2", "font/woff2");
        MIME_TYPES.put("mp4", "video/mp4");
        MIME_TYPES.put("webm", "audio/webm");
        MIME_TYPES.put("mp3", "audio/mpeg");
        MIME_TYPES.put("m3u8", "application/vnd.apple.mpegurl");
    }

    private WebView webView;
    private FrameLayout rootLayout;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private TvUpdateManager updateManager;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    /**
     * يُستدعى من TvPlayerActivity لمزامنة حالة المفضلة مع واجهة React فوراً.
     */
    public static void syncToggleFavorite(@Nullable String channelName) {
        if (channelName == null || channelName.isEmpty()) return;
        MainActivity inst = activeInstance.get();
        if (inst == null || inst.isFinishing() || inst.isDestroyed()) return;
        String quoted = JSONObject.quote(channelName);
        inst.runOnUiThread(() -> {
            if (inst.webView != null) {
                inst.webView.evaluateJavascript(
                        "window.__ygToggleFavorite && window.__ygToggleFavorite(" + quoted + ");",
                        null
                );
            }
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstance = new WeakReference<>(this);
        updateManager = new TvUpdateManager(this);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.parseColor("#0A0A0D")));
        hideSystemBars();

        rootLayout = new FrameLayout(this);
        rootLayout.setBackgroundColor(Color.parseColor("#0A0A0D"));
        setContentView(rootLayout);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        webView.setFocusable(true);
        webView.setFocusableInTouchMode(true);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_BOUND, false);
        }
        rootLayout.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setSaveFormData(false);
        s.setGeolocationEnabled(false);
        s.setNeedInitialFocus(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            s.setOffscreenPreRaster(false);
        }
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " YallaGoalTV/" + BuildConfig.VERSION_NAME);

        // جسر آمن بين واجهة React TV ومشغّل ExoPlayer الأصلي الوحيد (TvPlayerActivity)
        webView.addJavascriptInterface(new YallaTvBridge(), "YallaTV");

        webView.setWebViewClient(new WebViewClient() {
            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && APP_HOST.equalsIgnoreCase(uri.getHost())) {
                    return serveLocalAsset(uri.getPath());
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                view.requestFocus();
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customViewCallback = callback;
                rootLayout.addView(customView, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                ));
                webView.setVisibility(View.GONE);
                hideSystemBars();
            }

            @Override
            public void onHideCustomView() {
                hideCustomView();
            }
        });

        if (savedInstanceState == null) {
            webView.loadUrl(START_URL);
        } else {
            webView.restoreState(savedInstanceState);
        }
        webView.requestFocus();
        // Check for a new signed OTA package after the TV interface has started.
        mainHandler.postDelayed(() -> {
            if (updateManager != null) updateManager.checkForUpdate(false);
        }, 15000L);
    }

    @Nullable
    private WebResourceResponse serveLocalAsset(@Nullable String rawPath) {
        String path = (rawPath == null || rawPath.isEmpty() || "/".equals(rawPath))
                ? "index.html"
                : rawPath.replaceFirst("^/+", "");
        if (path.contains("..")) return null;

        AssetManager am = getAssets();
        try {
            InputStream is = am.open(WWW_PREFIX + path);
            String mime = guessMimeType(path);
            String encoding = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json")
                    ? "UTF-8" : null;
            return new WebResourceResponse(mime, encoding, is);
        } catch (IOException e) {
            if (!path.contains(".")) {
                try {
                    return new WebResourceResponse("text/html", "UTF-8", am.open(WWW_PREFIX + "index.html"));
                } catch (IOException ignored) {
                    return null;
                }
            }
            return null;
        }
    }

    private String guessMimeType(String path) {
        int dot = path.lastIndexOf('.');
        if (dot >= 0 && dot < path.length() - 1) {
            String ext = path.substring(dot + 1).toLowerCase(Locale.US);
            String mime = MIME_TYPES.get(ext);
            if (mime != null) return mime;
        }
        return "application/octet-stream";
    }

    private void hideCustomView() {
        if (customView == null) return;
        rootLayout.removeView(customView);
        customView = null;
        if (customViewCallback != null) {
            customViewCallback.onCustomViewHidden();
            customViewCallback = null;
        }
        webView.setVisibility(View.VISIBLE);
        webView.requestFocus();
        hideSystemBars();
    }

    private void hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat controller =
                new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
        controller.hide(WindowInsetsCompat.Type.systemBars());
        controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        );
    }

    private void dispatchJsKey(@NonNull String key) {
        if (webView == null) return;
        String js = "(function(){try{var e=new KeyboardEvent('keydown',{key:'" + key
                + "',bubbles:true,cancelable:true});window.dispatchEvent(e);}catch(_){}})();";
        webView.evaluateJavascript(js, null);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getAction() == KeyEvent.ACTION_DOWN) {
            int code = event.getKeyCode();
            if (code == KeyEvent.KEYCODE_BACK) {
                if (customView != null) {
                    hideCustomView();
                    return true;
                }
                dispatchJsKey("Escape");
                return true;
            }
            if (code == KeyEvent.KEYCODE_DPAD_CENTER) {
                dispatchJsKey("Enter");
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE) {
                dispatchJsKey("MediaPlayPause");
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_PLAY) {
                dispatchJsKey("MediaPlay");
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_PAUSE) {
                dispatchJsKey("MediaPause");
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_REWIND) {
                dispatchJsKey("MediaRewind");
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD) {
                dispatchJsKey("MediaFastForward");
                return true;
            }
        } else if (event.getAction() == KeyEvent.ACTION_UP) {
            int code = event.getKeyCode();
            if (code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_BACK) {
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        activeInstance = new WeakReference<>(this);
        hideSystemBars();
        if (updateManager != null) updateManager.onResume();
        if (webView != null) {
            webView.resumeTimers();
            webView.onResume();
            webView.requestFocus();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
        super.onPause();
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (webView != null && (level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN
                || level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW
                || level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL)) {
            webView.clearCache(false);
        }
    }

    @Override
    protected void onDestroy() {
        if (activeInstance.get() == this) {
            activeInstance.clear();
        }
        if (webView != null) {
            rootLayout.removeView(webView);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private final class YallaTvBridge {
        @JavascriptInterface
        public boolean isNativePlayerAvailable() {
            return true;
        }

        @JavascriptInterface
        public String getAppVersion() {
            return BuildConfig.VERSION_NAME;
        }

        @JavascriptInterface
        public void checkForUpdates() {
            runOnUiThread(() -> {
                if (updateManager != null) updateManager.checkForUpdate(true);
            });
        }

        @JavascriptInterface
        public void playNative(final String jsonPayload) {
            runOnUiThread(() -> TvPlayerActivity.launch(MainActivity.this, jsonPayload));
        }
    }
}
