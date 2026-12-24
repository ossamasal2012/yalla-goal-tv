package com.yallagoal.app;

import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.annotation.OptIn;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.PlaybackParameters;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.okhttp.OkHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.AspectRatioFrameLayout;
import androidx.media3.ui.PlayerView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * مشغّل فيديو وصوت أصلي مخصّص لأجهزة Android TV / Google TV باستخدام Media3 / ExoPlayer 1.4.1.
 * يدعم: HLS (.m3u8) وTS وMP4 وراديو/قرآن، تحكّم كامل بالريموت (D-Pad / OK / Back / Media Keys)،
 * تبديل السيرفرات، استئناف موضع المشاهدة، نسبة العرض، السرعة، وتجديد روابط التوكن المؤقتة.
 */
@OptIn(markerClass = UnstableApi.class)
public class TvPlayerActivity extends AppCompatActivity {

    public static final String EXTRA_PAYLOAD = "yg_player_payload";

    private static final String PREFS_POS = "yg_native_positions";
    private static final int COLOR_BG = Color.parseColor("#0A0A0D");
    private static final int COLOR_SURFACE = Color.parseColor("#22222B");
    private static final int COLOR_ACCENT = Color.parseColor("#FF7A1A");
    private static final int COLOR_ACCENT_INK = Color.parseColor("#1A0B00");
    private static final int COLOR_LIVE = Color.parseColor("#D91E3A");
    private static final int COLOR_QURAN_1 = Color.parseColor("#0F5C45");
    private static final int COLOR_QURAN_2 = Color.parseColor("#083A2C");
    private static final int COLOR_QURAN_GOLD = Color.parseColor("#F6D98A");
    private static final int COLOR_TEXT_2 = Color.parseColor("#BBBBC8");

    private static final int[] RESIZE_MODES = {
            AspectRatioFrameLayout.RESIZE_MODE_FIT,
            AspectRatioFrameLayout.RESIZE_MODE_FILL,
            AspectRatioFrameLayout.RESIZE_MODE_ZOOM
    };
    private static final String[] RESIZE_LABELS = {"ملاءمة", "ملء", "تكبير"};
    private static final float[] SPEEDS = {0.75f, 1.0f, 1.25f, 1.5f, 2.0f};

    private static final class ServerEntry {
        final String type;
        final String url;
        final String label;

        ServerEntry(String type, String url, String label) {
            this.type = type;
            this.url = url;
            this.label = label;
        }
    }

    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private OkHttpClient okHttpClient;

    private ExoPlayer player;
    private PlayerView playerView;
    private View controlsOverlay;
    private View audioStage;
    private View errorOverlay;
    private TextView errorTextView;
    private ProgressBar bufferingSpinner;
    private Button playPauseBtn;
    private Button aspectBtn;
    private Button speedBtn;
    private Button serversBtn;
    private Button retryBtn;
    private SeekBar seekBar;
    private TextView currentTimeTv;
    private TextView durationTv;

    private String title = "يلا گول TV";
    private String subtitle = "";
    private String currentUrl = "";
    private String apiUrl = "";
    private String resumeKey = "";
    private boolean isLive = false;
    private boolean isAudio = false;
    private boolean isQuran = false;
    private int serverIndex = 0;
    private int aspectIdx = 0;
    private int speedIdx = 1;
    private int refreshRetries = 0;
    private boolean controlsVisible = true;
    private boolean isScrubbing = false;
    private final List<ServerEntry> servers = new ArrayList<>();

    private final Runnable hideControlsTask = () -> {
        if (errorOverlay.getVisibility() == View.VISIBLE || isAudio || isScrubbing) return;
        if (player != null && !player.isPlaying()) return;
        setControlsVisible(false);
    };

    private final Runnable progressTask = new Runnable() {
        @Override
        public void run() {
            updateProgressUi();
            uiHandler.postDelayed(this, 500);
        }
    };

    public static void launch(Context context, String jsonPayload) {
        Intent intent = new Intent(context, TvPlayerActivity.class);
        intent.putExtra(EXTRA_PAYLOAD, jsonPayload);
        context.startActivity(intent);
    }

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemBars();

        okHttpClient = new OkHttpClient.Builder()
                .connectTimeout(12, TimeUnit.SECONDS)
                .readTimeout(15, TimeUnit.SECONDS)
                .followRedirects(true)
                .followSslRedirects(true)
                .build();

        parsePayload(getIntent().getStringExtra(EXTRA_PAYLOAD));
        buildUi();
        initExoPlayer();
        startCurrentStream(true);
    }

    private void parsePayload(@Nullable String json) {
        if (json == null || json.isEmpty()) return;
        try {
            JSONObject obj = new JSONObject(json);
            title = obj.optString("title", "يلا گول TV");
            subtitle = obj.optString("subtitle", "");
            currentUrl = obj.optString("url", "");
            apiUrl = obj.optString("apiUrl", "");
            resumeKey = obj.optString("resumeKey", "");
            isLive = obj.optBoolean("isLive", false);
            isAudio = obj.optBoolean("isAudio", false);
            isQuran = obj.optBoolean("isQuran", false);
            serverIndex = obj.optInt("serverIndex", 0);

            JSONArray arr = obj.optJSONArray("servers");
            if (arr != null) {
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject s = arr.optJSONObject(i);
                    if (s == null) continue;
                    String u = s.optString("url", "").trim();
                    if (u.isEmpty()) continue;
                    String t = s.optString("type", "v");
                    String l = s.optString("label", "سيرفر " + (i + 1));
                    servers.add(new ServerEntry(t, u, l));
                }
            }
        } catch (Exception ignored) {
        }
        if (servers.isEmpty() && (!currentUrl.isEmpty() || !apiUrl.isEmpty())) {
            servers.add(new ServerEntry(!apiUrl.isEmpty() ? "a" : "v",
                    !apiUrl.isEmpty() ? apiUrl : currentUrl, "السيرفر الرئيسي"));
        }
        if (serverIndex < 0 || serverIndex >= servers.size()) serverIndex = 0;
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    private StateListDrawable tvButtonBg(int normalColor, int focusedBorderColor, int radiusDp) {
        GradientDrawable focused = new GradientDrawable();
        focused.setColor(normalColor);
        focused.setCornerRadius(dp(radiusDp));
        focused.setStroke(dp(3), focusedBorderColor);

        GradientDrawable normal = new GradientDrawable();
        normal.setColor(normalColor);
        normal.setCornerRadius(dp(radiusDp));
        normal.setStroke(dp(1), Color.argb(45, 255, 255, 255));

        StateListDrawable states = new StateListDrawable();
        states.addState(new int[]{android.R.attr.state_focused}, focused);
        states.addState(new int[]{android.R.attr.state_pressed}, focused);
        states.addState(new int[]{}, normal);
        return states;
    }

    private Button makeTvButton(String label, boolean primary) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setFocusable(true);
        b.setFocusableInTouchMode(false);
        b.setTextColor(primary ? COLOR_ACCENT_INK : Color.WHITE);
        b.setBackground(tvButtonBg(
                primary ? COLOR_ACCENT : COLOR_SURFACE,
                primary ? Color.WHITE : COLOR_ACCENT,
                26
        ));
        b.setPadding(dp(20), dp(10), dp(20), dp(10));
        b.setOnFocusChangeListener((v, hasFocus) -> {
            v.animate()
                    .scaleX(hasFocus ? 1.07f : 1.0f)
                    .scaleY(hasFocus ? 1.07f : 1.0f)
                    .setDuration(140)
                    .start();
            if (hasFocus) scheduleHideControls();
        });
        return b;
    }

    private void buildUi() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(COLOR_BG);
        setContentView(root);

        // ExoPlayer Video Surface
        playerView = new PlayerView(this);
        playerView.setUseController(false);
        playerView.setBackgroundColor(Color.BLACK);
        playerView.setResizeMode(RESIZE_MODES[aspectIdx]);
        root.addView(playerView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Audio-only Stage (Quran Emerald-Gold / Radio Dark-Orange)
        audioStage = buildAudioStage();
        audioStage.setVisibility(isAudio ? View.VISIBLE : View.GONE);
        root.addView(audioStage, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Buffering Spinner
        bufferingSpinner = new ProgressBar(this);
        bufferingSpinner.setIndeterminateTintList(ColorStateList.valueOf(COLOR_ACCENT));
        FrameLayout.LayoutParams spLp = new FrameLayout.LayoutParams(dp(58), dp(58));
        spLp.gravity = Gravity.CENTER;
        root.addView(bufferingSpinner, spLp);

        // Controls Overlay
        controlsOverlay = buildControlsOverlay();
        root.addView(controlsOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Error Overlay
        errorOverlay = buildErrorOverlay();
        errorOverlay.setVisibility(View.GONE);
        root.addView(errorOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private View buildAudioStage() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(48), dp(48), dp(48), dp(48));

        GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                isQuran ? new int[]{COLOR_QURAN_1, COLOR_QURAN_2, Color.parseColor("#041D16")}
                        : new int[]{Color.parseColor("#1E1612"), Color.parseColor("#0E0E14"), COLOR_BG}
        );
        box.setBackground(bg);

        TextView t = new TextView(this);
        t.setText(title);
        t.setTextColor(Color.WHITE);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 30);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setGravity(Gravity.CENTER);
        box.addView(t);

        TextView sub = new TextView(this);
        sub.setText(isQuran ? "بث مباشر للقرآن الكريم" : (subtitle.isEmpty() ? "بث صوتي مباشر" : subtitle));
        sub.setTextColor(isQuran ? COLOR_QURAN_GOLD : COLOR_ACCENT);
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        sub.setTypeface(Typeface.DEFAULT_BOLD);
        sub.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        slp.topMargin = dp(10);
        box.addView(sub, slp);
        return box;
    }

    private View buildControlsOverlay() {
        FrameLayout overlay = new FrameLayout(this);

        // Top Bar
        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(dp(28), dp(22), dp(28), dp(36));
        top.setBackground(new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.argb(225, 0, 0, 0), Color.TRANSPARENT}
        ));

        Button backBtn = makeTvButton("رجوع", false);
        backBtn.setOnClickListener(v -> finish());
        top.addView(backBtn);

        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        titles.setPadding(dp(18), 0, dp(18), 0);

        TextView titleTv = new TextView(this);
        titleTv.setText(title);
        titleTv.setTextColor(Color.WHITE);
        titleTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21);
        titleTv.setTypeface(Typeface.DEFAULT_BOLD);
        titleTv.setSingleLine(true);
        titles.addView(titleTv);

        if (!subtitle.isEmpty()) {
            TextView subTv = new TextView(this);
            subTv.setText(subtitle);
            subTv.setTextColor(COLOR_TEXT_2);
            subTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            subTv.setSingleLine(true);
            titles.addView(subTv);
        }
        top.addView(titles, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        if (isLive) {
            TextView liveBadge = new TextView(this);
            liveBadge.setText("● مباشر");
            liveBadge.setTextColor(Color.WHITE);
            liveBadge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            liveBadge.setTypeface(Typeface.DEFAULT_BOLD);
            liveBadge.setPadding(dp(14), dp(6), dp(14), dp(6));
            GradientDrawable badgeBg = new GradientDrawable();
            badgeBg.setColor(COLOR_LIVE);
            badgeBg.setCornerRadius(dp(20));
            liveBadge.setBackground(badgeBg);
            top.addView(liveBadge);
        }

        FrameLayout.LayoutParams topLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        topLp.gravity = Gravity.TOP;
        overlay.addView(top, topLp);

        // Bottom Bar
        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.VERTICAL);
        bottom.setPadding(dp(28), dp(42), dp(28), dp(24));
        bottom.setBackground(new GradientDrawable(
                GradientDrawable.Orientation.BOTTOM_TOP,
                new int[]{Color.argb(235, 0, 0, 0), Color.TRANSPARENT}
        ));

        // VOD Seek Row (always LTR so D-Pad Right = forward, Left = rewind)
        if (!isLive) {
            LinearLayout seekRow = new LinearLayout(this);
            seekRow.setOrientation(LinearLayout.HORIZONTAL);
            seekRow.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);
            seekRow.setGravity(Gravity.CENTER_VERTICAL);
            seekRow.setPadding(0, 0, 0, dp(12));

            currentTimeTv = new TextView(this);
            currentTimeTv.setText("00:00");
            currentTimeTv.setTextColor(Color.WHITE);
            currentTimeTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            currentTimeTv.setTypeface(Typeface.DEFAULT_BOLD);
            seekRow.addView(currentTimeTv);

            seekBar = new SeekBar(this);
            seekBar.setMax(1000);
            seekBar.setKeyProgressIncrement(20);
            seekBar.setFocusable(true);
            seekBar.setBackground(null);
            seekBar.setPadding(dp(8), dp(12), dp(8), dp(12));
            seekBar.setProgressTintList(ColorStateList.valueOf(COLOR_ACCENT));
            seekBar.setThumbTintList(ColorStateList.valueOf(Color.WHITE));
            seekBar.setOnFocusChangeListener((v, hasFocus) -> {
                v.animate()
                        .scaleY(hasFocus ? 1.45f : 1.0f)
                        .setDuration(150)
                        .start();
                seekBar.setThumbTintList(ColorStateList.valueOf(hasFocus ? COLOR_ACCENT : Color.WHITE));
                if (hasFocus) scheduleHideControls();
            });
            seekBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
                @Override
                public void onProgressChanged(SeekBar sb, int progress, boolean fromUser) {
                    if (fromUser && player != null && player.getDuration() > 0 && player.getDuration() != C.TIME_UNSET) {
                        long target = (player.getDuration() * progress) / 1000L;
                        currentTimeTv.setText(formatMs(target));
                        if (!isScrubbing) {
                            player.seekTo(target);
                        }
                    }
                }

                @Override
                public void onStartTrackingTouch(SeekBar sb) {
                    isScrubbing = true;
                    uiHandler.removeCallbacks(hideControlsTask);
                }

                @Override
                public void onStopTrackingTouch(SeekBar sb) {
                    isScrubbing = false;
                    if (player != null && player.getDuration() > 0 && player.getDuration() != C.TIME_UNSET) {
                        long target = (player.getDuration() * sb.getProgress()) / 1000L;
                        player.seekTo(target);
                        currentTimeTv.setText(formatMs(target));
                    }
                    scheduleHideControls();
                }
            });
            LinearLayout.LayoutParams sbLp = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            sbLp.leftMargin = dp(10);
            sbLp.rightMargin = dp(10);
            seekRow.addView(seekBar, sbLp);

            durationTv = new TextView(this);
            durationTv.setText("00:00");
            durationTv.setTextColor(COLOR_TEXT_2);
            durationTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            seekRow.addView(durationTv);

            bottom.addView(seekRow);
        }

        // Actions Row
        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setGravity(Gravity.CENTER_VERTICAL);

        playPauseBtn = makeTvButton("إيقاف مؤقت", true);
        playPauseBtn.setOnClickListener(v -> togglePlayPause());
        actions.addView(playPauseBtn);

        if (!isLive) {
            Button rwBtn = makeTvButton("-10ث", false);
            rwBtn.setOnClickListener(v -> seekBy(-10_000));
            actions.addView(rwBtn, withMarginStart(10));

            Button ffBtn = makeTvButton("+10ث", false);
            ffBtn.setOnClickListener(v -> seekBy(10_000));
            actions.addView(ffBtn, withMarginStart(10));

            speedBtn = makeTvButton("1x", false);
            speedBtn.setOnClickListener(v -> cycleSpeed());
            actions.addView(speedBtn, withMarginStart(10));
        }

        View spacer = new View(this);
        actions.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));

        if (!isAudio) {
            aspectBtn = makeTvButton(RESIZE_LABELS[aspectIdx], false);
            aspectBtn.setOnClickListener(v -> cycleAspect());
            actions.addView(aspectBtn, withMarginStart(10));
        }

        if (servers.size() > 1) {
            serversBtn = makeTvButton("سيرفر " + (serverIndex + 1) + "/" + servers.size(), false);
            serversBtn.setOnClickListener(v -> showServerChooser());
            actions.addView(serversBtn, withMarginStart(10));
        }

        bottom.addView(actions);

        FrameLayout.LayoutParams botLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        botLp.gravity = Gravity.BOTTOM;
        overlay.addView(bottom, botLp);

        return overlay;
    }

    private LinearLayout.LayoutParams withMarginStart(int marginDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMarginStart(dp(marginDp));
        return lp;
    }

    private View buildErrorOverlay() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.argb(235, 10, 10, 13));
        box.setPadding(dp(36), dp(36), dp(36), dp(36));

        TextView head = new TextView(this);
        head.setText("تعذّر تشغيل البث");
        head.setTextColor(Color.WHITE);
        head.setTextSize(TypedValue.COMPLEX_UNIT_SP, 26);
        head.setTypeface(Typeface.DEFAULT_BOLD);
        box.addView(head);

        errorTextView = new TextView(this);
        errorTextView.setText("المصدر غير متاح حالياً أو انتهت صلاحية الرابط");
        errorTextView.setTextColor(COLOR_TEXT_2);
        errorTextView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        errorTextView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tlp.topMargin = dp(10);
        tlp.bottomMargin = dp(24);
        box.addView(errorTextView, tlp);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER);

        retryBtn = makeTvButton("إعادة المحاولة", true);
        retryBtn.setOnClickListener(v -> {
            refreshRetries = 0;
            startCurrentStream(true);
        });
        row.addView(retryBtn);

        if (servers.size() > 1) {
            Button sw = makeTvButton("تبديل السيرفر", false);
            sw.setOnClickListener(v -> showServerChooser());
            row.addView(sw, withMarginStart(14));
        }

        Button close = makeTvButton("عودة", false);
        close.setOnClickListener(v -> finish());
        row.addView(close, withMarginStart(14));

        box.addView(row);
        return box;
    }

    private void initExoPlayer() {
        OkHttpDataSource.Factory dsFactory = new OkHttpDataSource.Factory(okHttpClient)
                .setUserAgent("YallaGoalTV/" + BuildConfig.VERSION_NAME + " ExoPlayer");

        player = new ExoPlayer.Builder(this)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(dsFactory))
                .build();

        playerView.setPlayer(player);
        player.addListener(new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_BUFFERING) {
                    bufferingSpinner.setVisibility(View.VISIBLE);
                } else if (state == Player.STATE_READY) {
                    bufferingSpinner.setVisibility(View.GONE);
                    errorOverlay.setVisibility(View.GONE);
                    updatePlayPauseLabel();
                    scheduleHideControls();
                } else if (state == Player.STATE_ENDED) {
                    bufferingSpinner.setVisibility(View.GONE);
                    setControlsVisible(true);
                    updatePlayPauseLabel();
                }
            }

            @Override
            public void onIsPlayingChanged(boolean isPlaying) {
                updatePlayPauseLabel();
                if (!isPlaying && errorOverlay.getVisibility() != View.VISIBLE) {
                    uiHandler.removeCallbacks(hideControlsTask);
                    setControlsVisible(true);
                } else if (isPlaying) {
                    scheduleHideControls();
                }
            }

            @Override
            public void onPlayerError(@NonNull PlaybackException error) {
                handlePlaybackError(error);
            }
        });

        uiHandler.post(progressTask);
    }

    private void startCurrentStream(boolean resetError) {
        if (resetError) errorOverlay.setVisibility(View.GONE);
        bufferingSpinner.setVisibility(View.VISIBLE);
        setControlsVisible(true);

        ServerEntry active = !servers.isEmpty() ? servers.get(serverIndex) : null;
        if (active != null && "a".equalsIgnoreCase(active.type)) {
            refreshAndPlay(active.url);
            return;
        }
        String urlToPlay = active != null ? active.url : currentUrl;
        if (urlToPlay == null || urlToPlay.isEmpty()) {
            showError("لا يوجد رابط بث متاح");
            return;
        }
        currentUrl = urlToPlay;
        playResolvedUrl(urlToPlay);
    }

    private void refreshAndPlay(String refreshUrl) {
        executor.execute(() -> {
            try {
                Request req = new Request.Builder()
                        .url(refreshUrl)
                        .header("Accept", "application/json")
                        .header("Cache-Control", "no-cache")
                        .build();
                try (Response res = okHttpClient.newCall(req).execute()) {
                    if (!res.isSuccessful()) throw new IOException("HTTP " + res.code());
                    ResponseBody body = res.body();
                    if (body == null) throw new IOException("empty response");
                    JSONObject json = new JSONObject(body.string());
                    if (json.has("ok") && !json.optBoolean("ok", true)) {
                        throw new IOException(json.optString("error", "انتهت صلاحية القناة"));
                    }
                    String fresh = json.optString("stream_url", json.optString("url", "")).trim();
                    if (!fresh.startsWith("http://") && !fresh.startsWith("https://")) {
                        throw new IOException("لم يرجع المصدر رابط بث صالح");
                    }
                    uiHandler.post(() -> {
                        if (isFinishing() || isDestroyed()) return;
                        currentUrl = fresh;
                        playResolvedUrl(fresh);
                    });
                }
            } catch (Exception e) {
                uiHandler.post(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    showError("تعذر تجديد رابط البث: " + (e.getMessage() != null ? e.getMessage() : ""));
                });
            }
        });
    }

    private void playResolvedUrl(String url) {
        if (player == null) return;
        MediaItem item = MediaItem.fromUri(url);
        player.setMediaItem(item);
        long savedPos = (!isLive && !resumeKey.isEmpty()) ? loadResumePosition(resumeKey) : 0L;
        if (savedPos > 5000L) {
            player.seekTo(savedPos);
        }
        player.prepare();
        player.setPlayWhenReady(true);
        if (playPauseBtn != null) playPauseBtn.requestFocus();
    }

    private void handlePlaybackError(PlaybackException error) {
        ServerEntry active = !servers.isEmpty() ? servers.get(serverIndex) : null;
        if (active != null && "a".equalsIgnoreCase(active.type) && refreshRetries < 2) {
            refreshRetries++;
            refreshAndPlay(active.url);
            return;
        }
        showError("تعذّر تشغيل هذا السيرفر (كود " + error.errorCode + ")");
    }

    private void showError(String message) {
        bufferingSpinner.setVisibility(View.GONE);
        uiHandler.removeCallbacks(hideControlsTask);
        errorTextView.setText(message);
        errorOverlay.setVisibility(View.VISIBLE);
        if (retryBtn != null) retryBtn.requestFocus();
    }

    private void showServerChooser() {
        if (servers.size() <= 1) return;
        String[] labels = new String[servers.size()];
        for (int i = 0; i < servers.size(); i++) {
            labels[i] = servers.get(i).label + (i == serverIndex ? "  (الحالي)" : "");
        }
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("اختر السيرفر")
                .setItems(labels, (dialog, which) -> {
                    serverIndex = which;
                    refreshRetries = 0;
                    if (serversBtn != null) {
                        serversBtn.setText("سيرفر " + (serverIndex + 1) + "/" + servers.size());
                    }
                    startCurrentStream(true);
                    Toast.makeText(this, "تم التبديل إلى " + servers.get(which).label, Toast.LENGTH_SHORT).show();
                })
                .setNegativeButton("إلغاء", null)
                .show();
    }

    private void togglePlayPause() {
        if (player == null) return;
        boolean wasPlaying = player.isPlaying();
        if (wasPlaying) player.pause();
        else player.play();
        updatePlayPauseLabel();
        setControlsVisible(true);
        if (playPauseBtn != null) {
            playPauseBtn.post(() -> playPauseBtn.requestFocus());
        }
        if (wasPlaying) {
            uiHandler.removeCallbacks(hideControlsTask);
        } else {
            scheduleHideControls();
        }
    }

    private void updatePlayPauseLabel() {
        if (playPauseBtn == null || player == null) return;
        playPauseBtn.setText(player.isPlaying() ? "إيقاف مؤقت" : "تشغيل");
    }

    private void seekBy(long deltaMs) {
        if (player == null || isLive) return;
        long target = Math.max(0, player.getCurrentPosition() + deltaMs);
        long dur = player.getDuration();
        if (dur > 0 && dur != C.TIME_UNSET) target = Math.min(target, dur);
        player.seekTo(target);
        if (seekBar != null && dur > 0 && dur != C.TIME_UNSET) {
            seekBar.setProgress((int) ((target * 1000L) / dur));
        }
        if (currentTimeTv != null) {
            currentTimeTv.setText(formatMs(target));
        }
        setControlsVisible(true);
    }

    private void cycleAspect() {
        aspectIdx = (aspectIdx + 1) % RESIZE_MODES.length;
        playerView.setResizeMode(RESIZE_MODES[aspectIdx]);
        if (aspectBtn != null) aspectBtn.setText(RESIZE_LABELS[aspectIdx]);
        Toast.makeText(this, "نسبة العرض: " + RESIZE_LABELS[aspectIdx], Toast.LENGTH_SHORT).show();
        scheduleHideControls();
    }

    private void cycleSpeed() {
        if (player == null) return;
        speedIdx = (speedIdx + 1) % SPEEDS.length;
        float sp = SPEEDS[speedIdx];
        player.setPlaybackParameters(new PlaybackParameters(sp));
        if (speedBtn != null) speedBtn.setText(sp + "x");
        scheduleHideControls();
    }

    private void setControlsVisible(boolean visible) {
        boolean wasVisible = controlsVisible;
        controlsVisible = visible;
        controlsOverlay.setVisibility(visible ? View.VISIBLE : View.GONE);
        if (visible) {
            // Always focus playPauseBtn when controls reappear so Android never defaults to the top Back/Exit button
            if (playPauseBtn != null && !wasVisible) {
                playPauseBtn.requestFocus();
                playPauseBtn.post(() -> {
                    if (controlsVisible && playPauseBtn != null) {
                        playPauseBtn.requestFocus();
                    }
                });
            }
            scheduleHideControls();
        } else {
            uiHandler.removeCallbacks(hideControlsTask);
        }
    }

    private void scheduleHideControls() {
        uiHandler.removeCallbacks(hideControlsTask);
        if (player != null && !player.isPlaying()) return;
        if (!isAudio && !isScrubbing && errorOverlay.getVisibility() != View.VISIBLE) {
            uiHandler.postDelayed(hideControlsTask, 5500);
        }
    }

    private void updateProgressUi() {
        if (player == null || isLive || isScrubbing || seekBar == null) return;
        long dur = player.getDuration();
        long pos = player.getCurrentPosition();
        if (dur > 0 && dur != C.TIME_UNSET) {
            seekBar.setProgress((int) ((pos * 1000L) / dur));
            currentTimeTv.setText(formatMs(pos));
            durationTv.setText(formatMs(dur));
        }
    }

    private String formatMs(long ms) {
        long sec = Math.max(0, ms / 1000L);
        long h = sec / 3600;
        long m = (sec % 3600) / 60;
        long s = sec % 60;
        if (h > 0) return String.format(Locale.US, "%d:%02d:%02d", h, m, s);
        return String.format(Locale.US, "%02d:%02d", m, s);
    }

    private long loadResumePosition(String key) {
        SharedPreferences prefs = getSharedPreferences(PREFS_POS, MODE_PRIVATE);
        return prefs.getLong(key, 0L);
    }

    private void saveResumePosition() {
        if (player == null || isLive || resumeKey.isEmpty()) return;
        long pos = player.getCurrentPosition();
        long dur = player.getDuration();
        SharedPreferences prefs = getSharedPreferences(PREFS_POS, MODE_PRIVATE);
        if (dur > 0 && dur != C.TIME_UNSET && pos > dur * 0.95) {
            prefs.edit().remove(resumeKey).apply();
        } else if (pos > 5000L) {
            prefs.edit().putLong(resumeKey, pos).apply();
        }
    }

    private void hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat controller =
                new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
        controller.hide(WindowInsetsCompat.Type.systemBars());
        controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getAction() == KeyEvent.ACTION_DOWN) {
            int code = event.getKeyCode();
            if (code == KeyEvent.KEYCODE_BACK) {
                finish();
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE) {
                togglePlayPause();
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_PLAY && player != null) {
                player.play();
                updatePlayPauseLabel();
                setControlsVisible(true);
                if (playPauseBtn != null) playPauseBtn.post(() -> playPauseBtn.requestFocus());
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_PAUSE && player != null) {
                player.pause();
                updatePlayPauseLabel();
                setControlsVisible(true);
                uiHandler.removeCallbacks(hideControlsTask);
                if (playPauseBtn != null) playPauseBtn.post(() -> playPauseBtn.requestFocus());
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_REWIND) {
                seekBy(-10_000);
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_FAST_FORWARD) {
                seekBy(10_000);
                return true;
            }
            if (controlsVisible && !isLive && seekBar != null && seekBar.hasFocus()) {
                long step = event.getRepeatCount() > 3 ? 25_000L : 10_000L;
                if (code == KeyEvent.KEYCODE_DPAD_LEFT) {
                    seekBy(-step);
                    return true;
                }
                if (code == KeyEvent.KEYCODE_DPAD_RIGHT) {
                    seekBy(step);
                    return true;
                }
                if (code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER
                        || code == KeyEvent.KEYCODE_SPACE) {
                    togglePlayPause();
                    return true;
                }
            }
            if (!controlsVisible && errorOverlay.getVisibility() != View.VISIBLE) {
                if (code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER
                        || code == KeyEvent.KEYCODE_SPACE) {
                    togglePlayPause();
                    return true;
                }
                if (code == KeyEvent.KEYCODE_DPAD_LEFT && !isLive) {
                    seekBy(-10_000);
                    return true;
                }
                if (code == KeyEvent.KEYCODE_DPAD_RIGHT && !isLive) {
                    seekBy(10_000);
                    return true;
                }
                setControlsVisible(true);
                return true;
            } else {
                scheduleHideControls();
            }
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    protected void onPause() {
        saveResumePosition();
        if (player != null) player.pause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        saveResumePosition();
        uiHandler.removeCallbacksAndMessages(null);
        if (player != null) {
            player.release();
            player = null;
        }
        executor.shutdownNow();
        super.onDestroy();
    }
}
