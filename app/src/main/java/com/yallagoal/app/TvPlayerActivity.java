package com.yallagoal.app;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.ClipDrawable;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.LayerDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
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
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.AspectRatioFrameLayout;
import androidx.media3.ui.PlayerView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * مشغّل فيديو وصوت أصلي موحّد لأجهزة Android TV / Google TV (Media3 / ExoPlayer 1.4.1).
 * ينقل كامل واجهة وتجربة مشغل يلا گول TV إلى ExoPlayer الأصلي:
 * - واجهة موحّدة للراديو والقرآن الكريم والقصائد (أيقونة دائرية متوهجة + معادل صوت متحرك)
 * - شريط تقدم بنمط YouTube TV (دائرة متوسّطة بدقة بدون إطار بيضوي)
 * - زر «صوت إضافي» (مازج صوت مزدوج أصلي عبر ExoPlayer ثانٍ) مع حفظ الإعداد لكل محتوى
 * - قائمة تبديل سيرفرات جانبية، زر المفضلة متزامن مع التطبيق، نسبة العرض، والسرعة
 */
@OptIn(markerClass = UnstableApi.class)
public class TvPlayerActivity extends AppCompatActivity {

    public static final String EXTRA_PAYLOAD = "yg_player_payload";

    private static final String PREFS_POS = "yg_native_positions";
    private static final String PREFS_MIXER = "yg_extra_audio_profiles";

    private static final int COLOR_BG = Color.parseColor("#0A0A0D");
    private static final int COLOR_PANEL = Color.parseColor("#111118");
    private static final int COLOR_CARD = Color.parseColor("#1B1B24");
    private static final int COLOR_SURFACE = Color.parseColor("#242430");
    private static final int COLOR_ACCENT = Color.parseColor("#FF7A1A");
    private static final int COLOR_ACCENT_2 = Color.parseColor("#FFA25A");
    private static final int COLOR_ACCENT_INK = Color.parseColor("#1A0B00");
    private static final int COLOR_LIVE = Color.parseColor("#D91E3A");
    private static final int COLOR_GOLD = Color.parseColor("#FFC94D");
    private static final int COLOR_BAD = Color.parseColor("#FF5A6E");
    private static final int COLOR_QURAN_1 = Color.parseColor("#0F5C45");
    private static final int COLOR_QURAN_2 = Color.parseColor("#083A2C");
    private static final int COLOR_QURAN_3 = Color.parseColor("#041D16");
    private static final int COLOR_QURAN_GOLD = Color.parseColor("#F6D98A");
    private static final int COLOR_TEXT_2 = Color.parseColor("#BBBBC8");
    private static final int COLOR_TEXT_3 = Color.parseColor("#8C8C9A");

    private static final int[] RESIZE_MODES = {
            AspectRatioFrameLayout.RESIZE_MODE_FIT,
            AspectRatioFrameLayout.RESIZE_MODE_FILL,
            AspectRatioFrameLayout.RESIZE_MODE_ZOOM
    };
    private static final String[] RESIZE_LABELS = {"ملاءمة", "ملء الشاشة", "تكبير"};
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

    private static final class AudioSourceItem {
        final String name;
        final String url;

        AudioSourceItem(String name, String url) {
            this.name = name;
            this.url = url;
        }
    }

    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private OkHttpClient okHttpClient;

    private ExoPlayer player;
    private ExoPlayer extraPlayer;

    private FrameLayout root;
    private PlayerView playerView;
    private View audioStage;
    private View controlsOverlay;
    private View errorOverlay;
    private View serversDrawer;
    private View mixerDrawer;
    private LinearLayout serversListContainer;
    private LinearLayout mixerListContainer;
    private LinearLayout mixerExtraControls;
    private LinearLayout mixerTabsRow;

    private TextView errorTextView;
    private ProgressBar bufferingSpinner;
    private View playPauseBtn;
    private IconView playPauseIcon;
    private FrameLayout favBtn;
    private IconView favIcon;
    private FrameLayout muteBtn;
    private IconView muteIcon;
    private TextView aspectLabelTv;
    private TextView speedLabelTv;
    private TextView serversBtnLabelTv;
    private LinearLayout mixerBtn;
    private TextView mixerBtnLabelTv;
    private TextView extraBadgeTv;
    private TextView origVolTv;
    private TextView extraVolTv;
    private TextView extraNameTv;
    private IconView origMuteIcon;
    private IconView extraMuteIcon;
    private View retryBtn;
    private SeekBar seekBar;
    private TextView currentTimeTv;
    private TextView durationTv;

    private final List<ObjectAnimator> eqAnimators = new ArrayList<>();
    private final Map<String, List<AudioSourceItem>> audioCatalog = new LinkedHashMap<>();
    private final Map<String, TextView> mixerTabViews = new LinkedHashMap<>();

    private String title = "يلا گول TV";
    private String subtitle = "";
    private String channelName = "";
    private String currentUrl = "";
    private String apiUrl = "";
    private String resumeKey = "";
    private boolean isLive = false;
    private boolean isAudio = false;
    private boolean isQuran = false;
    private boolean isFav = false;
    private int serverIndex = 0;
    private int aspectIdx = 0;
    private int speedIdx = 1;
    private int refreshRetries = 0;
    private boolean controlsVisible = true;
    private boolean isScrubbing = false;

    // Audio mixer state
    private float origVolume = 1.0f;
    private float extraVolume = 0.85f;
    private boolean origMuted = false;
    private boolean extraMuted = false;
    private String extraSourceName = "";
    private String extraSourceUrl = "";
    private String activeMixerTab = "radio";

    private final List<ServerEntry> servers = new ArrayList<>();

    private final Runnable hideControlsTask = () -> {
        if (errorOverlay.getVisibility() == View.VISIBLE || isAudio || isScrubbing) return;
        if (serversDrawer.getVisibility() == View.VISIBLE || mixerDrawer.getVisibility() == View.VISIBLE) return;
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
        getWindow().setBackgroundDrawable(new ColorDrawable(COLOR_BG));
        hideSystemBars();

        okHttpClient = new OkHttpClient.Builder()
                .connectTimeout(12, TimeUnit.SECONDS)
                .readTimeout(15, TimeUnit.SECONDS)
                .followRedirects(true)
                .followSslRedirects(true)
                .build();

        audioCatalog.put("radio", new ArrayList<>());
        audioCatalog.put("quran", new ArrayList<>());
        audioCatalog.put("poems", new ArrayList<>());
        audioCatalog.put("live", new ArrayList<>());

        parsePayload(getIntent().getStringExtra(EXTRA_PAYLOAD));
        loadMixerProfileIfSaved();
        buildUi();
        initExoPlayer();
        startCurrentStream(true);
        if (!extraSourceUrl.isEmpty()) {
            startExtraAudio(extraSourceName, extraSourceUrl, false);
        }
    }

    private void parsePayload(@Nullable String json) {
        if (json == null || json.isEmpty()) return;
        try {
            JSONObject obj = new JSONObject(json);
            title = obj.optString("title", "يلا گول TV");
            subtitle = obj.optString("subtitle", "");
            channelName = obj.optString("channelName", "");
            currentUrl = obj.optString("url", "");
            apiUrl = obj.optString("apiUrl", "");
            resumeKey = obj.optString("resumeKey", "");
            isLive = obj.optBoolean("isLive", false);
            isAudio = obj.optBoolean("isAudio", false);
            isQuran = obj.optBoolean("isQuran", false);
            isFav = obj.optBoolean("isFav", false);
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

            JSONObject cat = obj.optJSONObject("audioCatalog");
            if (cat != null) {
                String[] keys = {"radio", "quran", "poems", "live"};
                for (String k : keys) {
                    JSONArray list = cat.optJSONArray(k);
                    List<AudioSourceItem> target = audioCatalog.get(k);
                    if (list == null || target == null) continue;
                    for (int i = 0; i < list.length(); i++) {
                        JSONObject item = list.optJSONObject(i);
                        if (item == null) continue;
                        String n = item.optString("name", "").trim();
                        String u = item.optString("url", "").trim();
                        if (!n.isEmpty() && !u.isEmpty()) {
                            target.add(new AudioSourceItem(n, u));
                        }
                    }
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

    private StateListDrawable makeShapeBg(int normalColor, int borderNormalColor, int focusedBorderColor, int radiusDp, int focusStrokeDp) {
        GradientDrawable focused = new GradientDrawable();
        focused.setColor(normalColor);
        focused.setCornerRadius(dp(radiusDp));
        focused.setStroke(dp(focusStrokeDp), focusedBorderColor);

        GradientDrawable normal = new GradientDrawable();
        normal.setColor(normalColor);
        normal.setCornerRadius(dp(radiusDp));
        normal.setStroke(dp(1), borderNormalColor);

        StateListDrawable states = new StateListDrawable();
        states.addState(new int[]{android.R.attr.state_focused}, focused);
        states.addState(new int[]{android.R.attr.state_pressed}, focused);
        states.addState(new int[]{}, normal);
        return states;
    }

    private void attachTvFocusScale(View v, float scale) {
        v.setFocusable(true);
        v.setFocusableInTouchMode(false);
        v.setOnFocusChangeListener((view, hasFocus) -> {
            view.animate()
                    .scaleX(hasFocus ? scale : 1.0f)
                    .scaleY(hasFocus ? scale : 1.0f)
                    .setDuration(120)
                    .setInterpolator(new DecelerateInterpolator())
                    .start();
            if (hasFocus) scheduleHideControls();
        });
    }

    private FrameLayout makeCircleIconBtn(int sizeDp, int bgColor, int focusBorderColor, IconView iconView) {
        FrameLayout btn = new FrameLayout(this);
        btn.setBackground(makeShapeBg(bgColor, Color.argb(46, 255, 255, 255), focusBorderColor, sizeDp / 2, 3));
        FrameLayout.LayoutParams ilp = new FrameLayout.LayoutParams(dp(sizeDp * 45 / 100), dp(sizeDp * 45 / 100));
        ilp.gravity = Gravity.CENTER;
        btn.addView(iconView, ilp);
        attachTvFocusScale(btn, 1.08f);
        return btn;
    }

    private LinearLayout makePillActionBtn(String label, int iconKind, int iconColor, boolean primary) {
        LinearLayout btn = new LinearLayout(this);
        btn.setOrientation(LinearLayout.HORIZONTAL);
        btn.setGravity(Gravity.CENTER);
        btn.setPadding(dp(16), dp(9), dp(16), dp(9));
        btn.setMinimumHeight(dp(42));
        btn.setBackground(makeShapeBg(
                primary ? COLOR_ACCENT : Color.argb(180, 28, 28, 36),
                Color.argb(46, 255, 255, 255),
                primary ? Color.WHITE : COLOR_ACCENT,
                22,
                3
        ));

        if (iconKind >= 0) {
            IconView iv = new IconView(this, iconKind, primary ? COLOR_ACCENT_INK : iconColor);
            LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(dp(17), dp(17));
            ilp.setMarginEnd(dp(7));
            btn.addView(iv, ilp);
        }

        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextColor(primary ? COLOR_ACCENT_INK : Color.WHITE);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setSingleLine(true);
        btn.addView(tv);

        attachTvFocusScale(btn, 1.06f);
        return btn;
    }

    private void buildUi() {
        root = new FrameLayout(this);
        root.setBackgroundColor(COLOR_BG);
        setContentView(root);

        // ExoPlayer Video Surface
        playerView = new PlayerView(this);
        playerView.setUseController(false);
        playerView.setBackgroundColor(Color.BLACK);
        playerView.setResizeMode(RESIZE_MODES[aspectIdx]);
        root.addView(playerView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Unified Audio Stage (matches TvPlayer.tsx for Quran / Radio / Poems)
        audioStage = buildAudioStage();
        audioStage.setVisibility(isAudio ? View.VISIBLE : View.GONE);
        root.addView(audioStage, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Buffering Spinner
        bufferingSpinner = new ProgressBar(this);
        bufferingSpinner.setIndeterminateTintList(ColorStateList.valueOf(COLOR_ACCENT));
        FrameLayout.LayoutParams spLp = new FrameLayout.LayoutParams(dp(54), dp(54));
        spLp.gravity = Gravity.CENTER;
        root.addView(bufferingSpinner, spLp);

        // Top & Bottom Controls Overlay
        controlsOverlay = buildControlsOverlay();
        root.addView(controlsOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Error Overlay
        errorOverlay = buildErrorOverlay();
        errorOverlay.setVisibility(View.GONE);
        root.addView(errorOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Server Switcher Side Drawer
        serversDrawer = buildServersDrawer();
        serversDrawer.setVisibility(View.GONE);
        root.addView(serversDrawer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Native Dual-Stream Extra Audio Mixer Drawer («صوت إضافي»)
        mixerDrawer = buildMixerDrawer();
        mixerDrawer.setVisibility(View.GONE);
        root.addView(mixerDrawer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    /**
     * واجهة الصوت الموحّدة المطابقة لمشغل يلا گول TV (قرآن أخضر-ذهبي / راديو وقصائد برتقالي-داكن).
     */
    private View buildAudioStage() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(48), dp(40), dp(48), dp(120));

        GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                isQuran
                        ? new int[]{COLOR_QURAN_1, COLOR_QURAN_2, COLOR_QURAN_3}
                        : new int[]{Color.parseColor("#1D1410"), Color.parseColor("#0F0E14"), COLOR_BG}
        );
        box.setBackground(bg);

        int emblemAccent = isQuran ? COLOR_QURAN_GOLD : COLOR_ACCENT;

        // Circular glowing icon badge (matches w-36 h-36 rounded-full border-2 in TvPlayer.tsx)
        FrameLayout emblem = new FrameLayout(this);
        GradientDrawable emblemBg = new GradientDrawable();
        emblemBg.setShape(GradientDrawable.OVAL);
        emblemBg.setColor(isQuran ? Color.argb(95, 0, 0, 0) : Color.argb(45, 255, 122, 26));
        emblemBg.setStroke(dp(2), Color.argb(isQuran ? 160 : 140, Color.red(emblemAccent), Color.green(emblemAccent), Color.blue(emblemAccent)));
        emblem.setBackground(emblemBg);

        IconView mainIcon = new IconView(
                this,
                isQuran ? IconView.BOOK : IconView.RADIO,
                emblemAccent
        );
        FrameLayout.LayoutParams ilp = new FrameLayout.LayoutParams(dp(58), dp(58));
        ilp.gravity = Gravity.CENTER;
        emblem.addView(mainIcon, ilp);

        LinearLayout.LayoutParams elp = new LinearLayout.LayoutParams(dp(128), dp(128));
        elp.bottomMargin = dp(22);
        box.addView(emblem, elp);

        TextView t = new TextView(this);
        t.setText(title);
        t.setTextColor(Color.WHITE);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 31);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setGravity(Gravity.CENTER);
        t.setMaxLines(2);
        t.setEllipsize(TextUtils.TruncateAt.END);
        box.addView(t);

        TextView sub = new TextView(this);
        sub.setText(isQuran ? "بث مباشر للقرآن الكريم" : (subtitle.isEmpty() ? "بث صوتي مباشر" : subtitle));
        sub.setTextColor(isQuran ? COLOR_QURAN_GOLD : COLOR_ACCENT_2);
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16.5f);
        sub.setTypeface(Typeface.DEFAULT_BOLD);
        sub.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        slp.topMargin = dp(8);
        slp.bottomMargin = dp(20);
        box.addView(sub, slp);

        // Animated 3-bar Equalizer (matches EqualizerBars in TvPlayer.tsx)
        LinearLayout eqRow = new LinearLayout(this);
        eqRow.setOrientation(LinearLayout.HORIZONTAL);
        eqRow.setGravity(Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        eqRow.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);

        long[] delays = {0L, 180L, 360L};
        for (int i = 0; i < 3; i++) {
            View bar = new View(this);
            GradientDrawable bd = new GradientDrawable();
            bd.setColor(emblemAccent);
            bd.setCornerRadius(dp(2));
            bar.setBackground(bd);
            LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(dp(5), dp(22));
            if (i > 0) blp.leftMargin = dp(5);
            eqRow.addView(bar, blp);
            bar.setPivotY(dp(22));

            ObjectAnimator anim = ObjectAnimator.ofFloat(bar, View.SCALE_Y, 0.28f, 1.0f, 0.35f);
            anim.setDuration(820);
            anim.setStartDelay(delays[i]);
            anim.setRepeatCount(ValueAnimator.INFINITE);
            anim.setRepeatMode(ValueAnimator.RESTART);
            anim.start();
            eqAnimators.add(anim);
        }
        box.addView(eqRow);

        return box;
    }

    private void updateEqualizerState(boolean playing) {
        for (ObjectAnimator a : eqAnimators) {
            if (playing) {
                if (a.isPaused()) a.resume();
                else if (!a.isStarted()) a.start();
            } else {
                if (a.isStarted() && !a.isPaused()) a.pause();
            }
        }
    }

    private View buildControlsOverlay() {
        FrameLayout overlay = new FrameLayout(this);
        overlay.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);

        // ===== Top Bar =====
        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(dp(28), dp(22), dp(28), dp(36));
        top.setBackground(new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.argb(225, 0, 0, 0), Color.TRANSPARENT}
        ));

        // Back Circle Button (Right in RTL)
        IconView backIcon = new IconView(this, IconView.ARROW_RIGHT, Color.WHITE);
        FrameLayout backBtn = makeCircleIconBtn(46, Color.argb(150, 0, 0, 0), COLOR_ACCENT, backIcon);
        backBtn.setOnClickListener(v -> finish());
        top.addView(backBtn, new LinearLayout.LayoutParams(dp(46), dp(46)));

        // Titles + Live Pill
        LinearLayout titlesCol = new LinearLayout(this);
        titlesCol.setOrientation(LinearLayout.VERTICAL);
        titlesCol.setPadding(dp(14), 0, dp(14), 0);

        LinearLayout titleLine = new LinearLayout(this);
        titleLine.setOrientation(LinearLayout.HORIZONTAL);
        titleLine.setGravity(Gravity.CENTER_VERTICAL);

        TextView titleTv = new TextView(this);
        titleTv.setText(title);
        titleTv.setTextColor(Color.WHITE);
        titleTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        titleTv.setTypeface(Typeface.DEFAULT_BOLD);
        titleTv.setSingleLine(true);
        titleTv.setEllipsize(TextUtils.TruncateAt.END);
        titleLine.addView(titleTv, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        if (isLive) {
            TextView liveBadge = new TextView(this);
            liveBadge.setText("مباشر");
            liveBadge.setTextColor(Color.WHITE);
            liveBadge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
            liveBadge.setTypeface(Typeface.DEFAULT_BOLD);
            liveBadge.setPadding(dp(10), dp(3), dp(10), dp(3));
            GradientDrawable badgeBg = new GradientDrawable();
            badgeBg.setColor(COLOR_LIVE);
            badgeBg.setCornerRadius(dp(16));
            liveBadge.setBackground(badgeBg);
            LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            blp.setMarginStart(dp(10));
            titleLine.addView(liveBadge, blp);
        }
        titlesCol.addView(titleLine);

        if (!subtitle.isEmpty()) {
            TextView subTv = new TextView(this);
            subTv.setText(subtitle);
            subTv.setTextColor(COLOR_TEXT_2);
            subTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
            subTv.setSingleLine(true);
            subTv.setEllipsize(TextUtils.TruncateAt.END);
            titlesCol.addView(subTv);
        }
        top.addView(titlesCol, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        // Left side cluster: Active Extra Audio badge, Favorite star, Servers switcher
        extraBadgeTv = new TextView(this);
        extraBadgeTv.setTextColor(COLOR_ACCENT_2);
        extraBadgeTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        extraBadgeTv.setTypeface(Typeface.DEFAULT_BOLD);
        extraBadgeTv.setSingleLine(true);
        extraBadgeTv.setMaxWidth(dp(210));
        extraBadgeTv.setEllipsize(TextUtils.TruncateAt.END);
        extraBadgeTv.setPadding(dp(12), dp(6), dp(12), dp(6));
        GradientDrawable exBg = new GradientDrawable();
        exBg.setColor(Color.argb(65, 255, 122, 26));
        exBg.setStroke(dp(1), Color.argb(140, 255, 122, 26));
        exBg.setCornerRadius(dp(18));
        extraBadgeTv.setBackground(exBg);
        extraBadgeTv.setVisibility(View.GONE);
        LinearLayout.LayoutParams exLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        exLp.setMarginEnd(dp(10));
        top.addView(extraBadgeTv, exLp);

        if (!channelName.isEmpty()) {
            favIcon = new IconView(this, isFav ? IconView.STAR_FILLED : IconView.STAR_OUTLINE, isFav ? COLOR_GOLD : Color.WHITE);
            favBtn = makeCircleIconBtn(46, isFav ? Color.argb(60, 255, 201, 77) : Color.argb(150, 0, 0, 0), COLOR_ACCENT, favIcon);
            favBtn.setOnClickListener(v -> toggleFavorite());
            LinearLayout.LayoutParams flp = new LinearLayout.LayoutParams(dp(46), dp(46));
            flp.setMarginEnd(dp(10));
            top.addView(favBtn, flp);
        }

        if (servers.size() > 1) {
            LinearLayout srvBtn = makePillActionBtn("سيرفر " + (serverIndex + 1) + "/" + servers.size(), IconView.SERVER, Color.WHITE, false);
            serversBtnLabelTv = (TextView) srvBtn.getChildAt(1);
            srvBtn.setOnClickListener(v -> openServersDrawer());
            top.addView(srvBtn);
        }

        FrameLayout.LayoutParams topLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        topLp.gravity = Gravity.TOP;
        overlay.addView(top, topLp);

        // ===== Bottom Controls Bar =====
        LinearLayout bottom = new LinearLayout(this);
        bottom.setOrientation(LinearLayout.VERTICAL);
        bottom.setPadding(dp(28), dp(40), dp(28), dp(24));
        bottom.setBackground(new GradientDrawable(
                GradientDrawable.Orientation.BOTTOM_TOP,
                new int[]{Color.argb(235, 0, 0, 0), Color.TRANSPARENT}
        ));

        // VOD / Finite Poem Seek Bar (always LTR, YouTube-TV style without oval pill!)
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
            currentTimeTv.setMinWidth(dp(56));
            currentTimeTv.setGravity(Gravity.CENTER);
            seekRow.addView(currentTimeTv);

            seekBar = createYoutubeTvSeekBar();
            LinearLayout.LayoutParams sbLp = new LinearLayout.LayoutParams(0, dp(34), 1f);
            sbLp.leftMargin = dp(8);
            sbLp.rightMargin = dp(8);
            seekRow.addView(seekBar, sbLp);

            durationTv = new TextView(this);
            durationTv.setText("00:00");
            durationTv.setTextColor(COLOR_TEXT_2);
            durationTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            durationTv.setMinWidth(dp(56));
            durationTv.setGravity(Gravity.CENTER);
            seekRow.addView(durationTv);

            bottom.addView(seekRow);
        }

        // Transport + Settings Row (RTL matching TvPlayer.tsx)
        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        actions.setGravity(Gravity.CENTER_VERTICAL);

        // Big orange circular Play/Pause button
        playPauseIcon = new IconView(this, IconView.PAUSE, COLOR_ACCENT_INK);
        FrameLayout ppCircle = makeCircleIconBtn(54, COLOR_ACCENT, Color.WHITE, playPauseIcon);
        ppCircle.setOnClickListener(v -> togglePlayPause());
        playPauseBtn = ppCircle;
        actions.addView(ppCircle, new LinearLayout.LayoutParams(dp(54), dp(54)));

        if (!isLive) {
            LinearLayout rwBtn = makePillActionBtn("-10ث", IconView.REWIND, Color.WHITE, false);
            rwBtn.setOnClickListener(v -> seekBy(-10_000));
            actions.addView(rwBtn, withMarginStart(10));

            LinearLayout ffBtn = makePillActionBtn("+10ث", IconView.FORWARD, Color.WHITE, false);
            ffBtn.setOnClickListener(v -> seekBy(10_000));
            actions.addView(ffBtn, withMarginStart(10));
        }

        // Mute Circle Button
        muteIcon = new IconView(this, IconView.VOLUME, Color.WHITE);
        muteBtn = makeCircleIconBtn(44, Color.argb(180, 28, 28, 36), COLOR_ACCENT, muteIcon);
        muteBtn.setOnClickListener(v -> toggleOrigMute());
        LinearLayout.LayoutParams ml = new LinearLayout.LayoutParams(dp(44), dp(44));
        ml.setMarginStart(dp(10));
        actions.addView(muteBtn, ml);

        View spacer = new View(this);
        actions.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));

        // Speed button (non-live)
        if (!isLive) {
            LinearLayout spBtn = makePillActionBtn("1x", IconView.SPEED, Color.WHITE, false);
            speedLabelTv = (TextView) spBtn.getChildAt(1);
            spBtn.setOnClickListener(v -> cycleSpeed());
            actions.addView(spBtn, withMarginStart(10));
        }

        // Aspect ratio button (video only)
        if (!isAudio) {
            LinearLayout aspBtn = makePillActionBtn(RESIZE_LABELS[aspectIdx], IconView.ASPECT, Color.WHITE, false);
            aspectLabelTv = (TextView) aspBtn.getChildAt(1);
            aspBtn.setOnClickListener(v -> cycleAspect());
            actions.addView(aspBtn, withMarginStart(10));
        }

        // Extra Audio Mixer Button («صوت إضافي» — ALWAYS available for video, live, radio, Quran, poems!)
        mixerBtn = makePillActionBtn("صوت إضافي", IconView.HEADPHONES, Color.WHITE, false);
        mixerBtnLabelTv = (TextView) mixerBtn.getChildAt(1);
        mixerBtn.setOnClickListener(v -> openMixerDrawer());
        actions.addView(mixerBtn, withMarginStart(10));

        bottom.addView(actions);

        FrameLayout.LayoutParams botLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        botLp.gravity = Gravity.BOTTOM;
        overlay.addView(bottom, botLp);

        return overlay;
    }

    /**
     * شريط تقدم مخصّص بنمط YouTube TV: الدائرة متمركزة هندسياً على نفس المحور الأفقي للشريط
     * في جميع الكثافات (720p/1080p/4K OLED) وبدون إطار بيضوي عند التأشير.
     */
    private SeekBar createYoutubeTvSeekBar() {
        SeekBar sb = new SeekBar(this);
        sb.setMax(1000);
        sb.setKeyProgressIncrement(20);
        sb.setFocusable(true);
        sb.setSplitTrack(false);
        sb.setBackground(null);
        sb.setPadding(dp(12), 0, dp(12), 0);

        sb.setProgressDrawable(buildSeekTrackDrawable(false));
        sb.setThumb(buildSeekThumbDrawable(false));
        sb.setThumbOffset(dp(8));

        sb.setOnFocusChangeListener((v, hasFocus) -> {
            sb.setProgressDrawable(buildSeekTrackDrawable(hasFocus));
            sb.setThumb(buildSeekThumbDrawable(hasFocus));
            sb.setThumbOffset(dp(hasFocus ? 12 : 8));
            if (hasFocus) scheduleHideControls();
        });

        sb.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar bar, int progress, boolean fromUser) {
                if (fromUser && player != null && player.getDuration() > 0 && player.getDuration() != C.TIME_UNSET) {
                    long target = (player.getDuration() * progress) / 1000L;
                    if (currentTimeTv != null) currentTimeTv.setText(formatMs(target));
                    if (!isScrubbing) player.seekTo(target);
                }
            }

            @Override
            public void onStartTrackingTouch(SeekBar bar) {
                isScrubbing = true;
                uiHandler.removeCallbacks(hideControlsTask);
            }

            @Override
            public void onStopTrackingTouch(SeekBar bar) {
                isScrubbing = false;
                if (player != null && player.getDuration() > 0 && player.getDuration() != C.TIME_UNSET) {
                    long target = (player.getDuration() * bar.getProgress()) / 1000L;
                    player.seekTo(target);
                    if (currentTimeTv != null) currentTimeTv.setText(formatMs(target));
                }
                scheduleHideControls();
            }
        });
        return sb;
    }

    private Drawable buildSeekTrackDrawable(boolean focused) {
        int h = dp(focused ? 8 : 5);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(focused ? 105 : 70, 255, 255, 255));
        bg.setCornerRadius(h / 2f);

        GradientDrawable fg = new GradientDrawable();
        fg.setColor(COLOR_ACCENT);
        fg.setCornerRadius(h / 2f);
        ClipDrawable progress = new ClipDrawable(fg, Gravity.START, ClipDrawable.HORIZONTAL);

        LayerDrawable ld = new LayerDrawable(new Drawable[]{bg, progress});
        ld.setId(0, android.R.id.background);
        ld.setId(1, android.R.id.progress);
        ld.setLayerHeight(0, h);
        ld.setLayerHeight(1, h);
        ld.setLayerGravity(0, Gravity.CENTER_VERTICAL);
        ld.setLayerGravity(1, Gravity.CENTER_VERTICAL);
        return ld;
    }

    private Drawable buildSeekThumbDrawable(boolean focused) {
        if (!focused) {
            GradientDrawable thumb = new GradientDrawable();
            thumb.setShape(GradientDrawable.OVAL);
            thumb.setColor(COLOR_ACCENT);
            thumb.setStroke(dp(2), Color.WHITE);
            thumb.setSize(dp(16), dp(16));
            return thumb;
        }
        GradientDrawable halo = new GradientDrawable();
        halo.setShape(GradientDrawable.OVAL);
        halo.setColor(Color.argb(95, 255, 122, 26));
        halo.setSize(dp(26), dp(26));

        GradientDrawable core = new GradientDrawable();
        core.setShape(GradientDrawable.OVAL);
        core.setColor(COLOR_ACCENT);
        core.setStroke(dp(2), Color.WHITE);
        core.setSize(dp(18), dp(18));

        LayerDrawable ld = new LayerDrawable(new Drawable[]{halo, core});
        ld.setLayerSize(0, dp(26), dp(26));
        ld.setLayerSize(1, dp(18), dp(18));
        ld.setLayerGravity(0, Gravity.CENTER);
        ld.setLayerGravity(1, Gravity.CENTER);
        return ld;
    }

    private View buildServersDrawer() {
        FrameLayout backdrop = new FrameLayout(this);
        backdrop.setBackgroundColor(Color.argb(150, 0, 0, 0));
        backdrop.setOnClickListener(v -> closeDrawers());

        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        panel.setBackgroundColor(COLOR_PANEL);
        panel.setPadding(dp(22), dp(22), dp(22), dp(22));
        panel.setClickable(true);

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(0, 0, 0, dp(14));

        TextView head = new TextView(this);
        head.setText("تبديل السيرفر");
        head.setTextColor(Color.WHITE);
        head.setTextSize(TypedValue.COMPLEX_UNIT_SP, 21);
        head.setTypeface(Typeface.DEFAULT_BOLD);
        header.addView(head, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        FrameLayout closeBtn = makeCircleIconBtn(38, COLOR_SURFACE, COLOR_ACCENT, new IconView(this, IconView.CLOSE, Color.WHITE));
        closeBtn.setOnClickListener(v -> closeDrawers());
        header.addView(closeBtn, new LinearLayout.LayoutParams(dp(38), dp(38)));
        panel.addView(header);

        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false);
        serversListContainer = new LinearLayout(this);
        serversListContainer.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(serversListContainer);
        panel.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        FrameLayout.LayoutParams plp = new FrameLayout.LayoutParams(dp(380), ViewGroup.LayoutParams.MATCH_PARENT);
        plp.gravity = Gravity.LEFT;
        backdrop.addView(panel, plp);
        return backdrop;
    }

    private void openServersDrawer() {
        uiHandler.removeCallbacks(hideControlsTask);
        mixerDrawer.setVisibility(View.GONE);
        serversListContainer.removeAllViews();

        View focusTarget = null;
        for (int i = 0; i < servers.size(); i++) {
            final int idx = i;
            ServerEntry srv = servers.get(i);
            boolean active = idx == serverIndex;

            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(dp(16), dp(14), dp(16), dp(14));
            row.setBackground(makeShapeBg(
                    active ? Color.argb(46, 255, 122, 26) : COLOR_CARD,
                    active ? COLOR_ACCENT : Color.argb(30, 255, 255, 255),
                    COLOR_ACCENT,
                    14,
                    3
            ));

            TextView nameTv = new TextView(this);
            nameTv.setText(srv.label);
            nameTv.setTextColor(active ? Color.WHITE : COLOR_TEXT_2);
            nameTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
            nameTv.setTypeface(Typeface.DEFAULT_BOLD);
            row.addView(nameTv, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

            TextView tagTv = new TextView(this);
            tagTv.setText(active ? "يعمل الآن" : "بث مباشر");
            tagTv.setTextColor(active ? COLOR_ACCENT_2 : COLOR_TEXT_3);
            tagTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            row.addView(tagTv);

            attachTvFocusScale(row, 1.03f);
            row.setOnClickListener(v -> {
                serverIndex = idx;
                refreshRetries = 0;
                if (serversBtnLabelTv != null) {
                    serversBtnLabelTv.setText("سيرفر " + (serverIndex + 1) + "/" + servers.size());
                }
                closeDrawers();
                startCurrentStream(true);
                Toast.makeText(this, "تم التبديل إلى " + srv.label, Toast.LENGTH_SHORT).show();
            });

            LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rlp.bottomMargin = dp(8);
            serversListContainer.addView(row, rlp);
            if (active || focusTarget == null) focusTarget = row;
        }

        serversDrawer.setVisibility(View.VISIBLE);
        if (focusTarget != null) {
            final View ft = focusTarget;
            ft.post(ft::requestFocus);
        }
    }

    /**
     * مازج الصوت الإضافي الأصلي (Dual ExoPlayer) المطابق تماماً لميزة «صوت إضافي» في مشغل الويب.
     */
    private View buildMixerDrawer() {
        FrameLayout backdrop = new FrameLayout(this);
        backdrop.setBackgroundColor(Color.argb(150, 0, 0, 0));
        backdrop.setOnClickListener(v -> closeDrawers());

        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        panel.setBackgroundColor(COLOR_PANEL);
        panel.setPadding(dp(20), dp(20), dp(20), dp(20));
        panel.setClickable(true);

        // Header
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(0, 0, 0, dp(12));

        LinearLayout titleWrap = new LinearLayout(this);
        titleWrap.setOrientation(LinearLayout.VERTICAL);
        TextView head = new TextView(this);
        head.setText("مازج الصوت الإضافي");
        head.setTextColor(Color.WHITE);
        head.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        head.setTypeface(Typeface.DEFAULT_BOLD);
        titleWrap.addView(head);
        TextView sub = new TextView(this);
        sub.setText("شغّل تعليقاً أو إذاعة بالتوازي مع البث");
        sub.setTextColor(COLOR_TEXT_3);
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        titleWrap.addView(sub);
        header.addView(titleWrap, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        FrameLayout closeBtn = makeCircleIconBtn(38, COLOR_SURFACE, COLOR_ACCENT, new IconView(this, IconView.CLOSE, Color.WHITE));
        closeBtn.setOnClickListener(v -> closeDrawers());
        header.addView(closeBtn, new LinearLayout.LayoutParams(dp(38), dp(38)));
        panel.addView(header);

        // Dual Volume Card
        LinearLayout volCard = new LinearLayout(this);
        volCard.setOrientation(LinearLayout.VERTICAL);
        volCard.setPadding(dp(14), dp(12), dp(14), dp(12));
        GradientDrawable vcBg = new GradientDrawable();
        vcBg.setColor(COLOR_CARD);
        vcBg.setCornerRadius(dp(16));
        vcBg.setStroke(dp(1), Color.argb(30, 255, 255, 255));
        volCard.setBackground(vcBg);

        // Original audio row
        LinearLayout origRow = new LinearLayout(this);
        origRow.setOrientation(LinearLayout.HORIZONTAL);
        origRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView origLabel = new TextView(this);
        origLabel.setText("الصوت الأصلي");
        origLabel.setTextColor(Color.WHITE);
        origLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        origLabel.setTypeface(Typeface.DEFAULT_BOLD);
        origRow.addView(origLabel, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        FrameLayout origDown = makeSmallSquareBtn("−", () -> {
            origVolume = Math.max(0f, Math.round((origVolume - 0.1f) * 10f) / 10f);
            applyAudioVolumes();
        });
        origRow.addView(origDown, new LinearLayout.LayoutParams(dp(34), dp(34)));

        origVolTv = new TextView(this);
        origVolTv.setTextColor(COLOR_ACCENT_2);
        origVolTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        origVolTv.setTypeface(Typeface.DEFAULT_BOLD);
        origVolTv.setMinWidth(dp(48));
        origVolTv.setGravity(Gravity.CENTER);
        origRow.addView(origVolTv);

        FrameLayout origUp = makeSmallSquareBtn("+", () -> {
            origMuted = false;
            origVolume = Math.min(1f, Math.round((origVolume + 0.1f) * 10f) / 10f);
            applyAudioVolumes();
        });
        origRow.addView(origUp, new LinearLayout.LayoutParams(dp(34), dp(34)));

        origMuteIcon = new IconView(this, IconView.VOLUME, Color.WHITE);
        FrameLayout origMuteBtn = makeCircleIconBtn(34, COLOR_SURFACE, COLOR_ACCENT, origMuteIcon);
        origMuteBtn.setOnClickListener(v -> toggleOrigMute());
        LinearLayout.LayoutParams oml = new LinearLayout.LayoutParams(dp(34), dp(34));
        oml.setMarginStart(dp(6));
        origRow.addView(origMuteBtn, oml);

        volCard.addView(origRow);

        // Extra audio controls (shown when active)
        mixerExtraControls = new LinearLayout(this);
        mixerExtraControls.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams mel = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        mel.topMargin = dp(10);
        mixerExtraControls.setPadding(0, dp(10), 0, 0);

        View divider = new View(this);
        divider.setBackgroundColor(Color.argb(28, 255, 255, 255));
        mixerExtraControls.addView(divider, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(1)));

        LinearLayout extRow = new LinearLayout(this);
        extRow.setOrientation(LinearLayout.HORIZONTAL);
        extRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams erl = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        erl.topMargin = dp(10);

        extraNameTv = new TextView(this);
        extraNameTv.setTextColor(COLOR_ACCENT_2);
        extraNameTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        extraNameTv.setTypeface(Typeface.DEFAULT_BOLD);
        extraNameTv.setSingleLine(true);
        extraNameTv.setEllipsize(TextUtils.TruncateAt.END);
        extRow.addView(extraNameTv, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        FrameLayout extDown = makeSmallSquareBtn("−", () -> {
            extraVolume = Math.max(0f, Math.round((extraVolume - 0.1f) * 10f) / 10f);
            applyAudioVolumes();
        });
        extRow.addView(extDown, new LinearLayout.LayoutParams(dp(34), dp(34)));

        extraVolTv = new TextView(this);
        extraVolTv.setTextColor(COLOR_ACCENT_2);
        extraVolTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        extraVolTv.setTypeface(Typeface.DEFAULT_BOLD);
        extraVolTv.setMinWidth(dp(48));
        extraVolTv.setGravity(Gravity.CENTER);
        extRow.addView(extraVolTv);

        FrameLayout extUp = makeSmallSquareBtn("+", () -> {
            extraMuted = false;
            extraVolume = Math.min(1f, Math.round((extraVolume + 0.1f) * 10f) / 10f);
            applyAudioVolumes();
        });
        extRow.addView(extUp, new LinearLayout.LayoutParams(dp(34), dp(34)));

        extraMuteIcon = new IconView(this, IconView.VOLUME, Color.WHITE);
        FrameLayout extMuteBtn = makeCircleIconBtn(34, COLOR_SURFACE, COLOR_ACCENT, extraMuteIcon);
        extMuteBtn.setOnClickListener(v -> {
            extraMuted = !extraMuted;
            applyAudioVolumes();
        });
        LinearLayout.LayoutParams eml = new LinearLayout.LayoutParams(dp(34), dp(34));
        eml.setMarginStart(dp(6));
        extRow.addView(extMuteBtn, eml);
        mixerExtraControls.addView(extRow, erl);

        LinearLayout saveClearRow = new LinearLayout(this);
        saveClearRow.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams scl = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        scl.topMargin = dp(10);

        LinearLayout saveBtn = makePillActionBtn("حفظ لهذا المحتوى", -1, Color.WHITE, true);
        saveBtn.setOnClickListener(v -> {
            saveMixerProfile();
            Toast.makeText(this, "تم حفظ إعداد الصوت الإضافي", Toast.LENGTH_SHORT).show();
        });
        saveClearRow.addView(saveBtn, new LinearLayout.LayoutParams(0, dp(38), 1f));

        LinearLayout clearBtn = makePillActionBtn("إزالة", -1, COLOR_BAD, false);
        ((TextView) clearBtn.getChildAt(0)).setTextColor(COLOR_BAD);
        clearBtn.setOnClickListener(v -> {
            stopExtraAudio();
            clearMixerProfile();
            updateMixerUi();
            Toast.makeText(this, "تمت إزالة الصوت الإضافي", Toast.LENGTH_SHORT).show();
        });
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(38));
        clp.setMarginStart(dp(8));
        saveClearRow.addView(clearBtn, clp);

        mixerExtraControls.addView(saveClearRow, scl);
        volCard.addView(mixerExtraControls, mel);

        LinearLayout.LayoutParams vcl = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        vcl.bottomMargin = dp(12);
        panel.addView(volCard, vcl);

        // Category Tabs
        mixerTabsRow = new LinearLayout(this);
        mixerTabsRow.setOrientation(LinearLayout.HORIZONTAL);
        String[][] tabs = {
                {"radio", "راديو"},
                {"quran", "قرآن"},
                {"poems", "قصائد"},
                {"live", "قنوات"}
        };
        for (int i = 0; i < tabs.length; i++) {
            final String key = tabs[i][0];
            TextView tab = new TextView(this);
            tab.setText(tabs[i][1]);
            tab.setGravity(Gravity.CENTER);
            tab.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
            tab.setTypeface(Typeface.DEFAULT_BOLD);
            tab.setPadding(dp(8), dp(8), dp(8), dp(8));
            attachTvFocusScale(tab, 1.05f);
            tab.setOnClickListener(v -> {
                activeMixerTab = key;
                renderMixerTabList();
            });
            LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            if (i > 0) tlp.setMarginStart(dp(6));
            mixerTabsRow.addView(tab, tlp);
            mixerTabViews.put(key, tab);
        }
        LinearLayout.LayoutParams mtl = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        mtl.bottomMargin = dp(10);
        panel.addView(mixerTabsRow, mtl);

        // Audio Sources List
        ScrollView scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false);
        mixerListContainer = new LinearLayout(this);
        mixerListContainer.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(mixerListContainer);
        panel.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        FrameLayout.LayoutParams plp = new FrameLayout.LayoutParams(dp(420), ViewGroup.LayoutParams.MATCH_PARENT);
        plp.gravity = Gravity.LEFT;
        backdrop.addView(panel, plp);
        return backdrop;
    }

    private FrameLayout makeSmallSquareBtn(String label, Runnable onClick) {
        FrameLayout b = new FrameLayout(this);
        b.setBackground(makeShapeBg(COLOR_SURFACE, Color.argb(35, 255, 255, 255), COLOR_ACCENT, 8, 2));
        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextColor(Color.WHITE);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setGravity(Gravity.CENTER);
        b.addView(tv, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        attachTvFocusScale(b, 1.08f);
        b.setOnClickListener(v -> onClick.run());
        return b;
    }

    private void openMixerDrawer() {
        uiHandler.removeCallbacks(hideControlsTask);
        serversDrawer.setVisibility(View.GONE);
        updateMixerUi();
        renderMixerTabList();
        mixerDrawer.setVisibility(View.VISIBLE);
        TextView activeTab = mixerTabViews.get(activeMixerTab);
        if (activeTab != null) activeTab.post(activeTab::requestFocus);
    }

    private void renderMixerTabList() {
        for (Map.Entry<String, TextView> e : mixerTabViews.entrySet()) {
            boolean act = e.getKey().equals(activeMixerTab);
            TextView tv = e.getValue();
            tv.setTextColor(act ? COLOR_ACCENT_INK : COLOR_TEXT_2);
            tv.setBackground(makeShapeBg(
                    act ? COLOR_ACCENT : COLOR_CARD,
                    act ? COLOR_ACCENT : Color.argb(28, 255, 255, 255),
                    Color.WHITE,
                    10,
                    2
            ));
        }

        mixerListContainer.removeAllViews();
        List<AudioSourceItem> list = audioCatalog.get(activeMixerTab);
        if (list == null || list.isEmpty()) {
            TextView empty = new TextView(this);
            empty.setText("لا توجد مصادر صوتية متاحة في هذا القسم");
            empty.setTextColor(COLOR_TEXT_3);
            empty.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
            empty.setGravity(Gravity.CENTER);
            empty.setPadding(dp(12), dp(28), dp(12), dp(28));
            mixerListContainer.addView(empty);
            return;
        }

        for (AudioSourceItem item : list) {
            boolean selected = item.url.equals(extraSourceUrl);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(dp(14), dp(11), dp(14), dp(11));
            row.setBackground(makeShapeBg(
                    selected ? Color.argb(46, 255, 122, 26) : COLOR_CARD,
                    selected ? COLOR_ACCENT : Color.argb(24, 255, 255, 255),
                    COLOR_ACCENT,
                    12,
                    2
            ));

            TextView nameTv = new TextView(this);
            nameTv.setText(item.name);
            nameTv.setTextColor(selected ? Color.WHITE : COLOR_TEXT_2);
            nameTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
            nameTv.setTypeface(Typeface.DEFAULT_BOLD);
            nameTv.setSingleLine(true);
            nameTv.setEllipsize(TextUtils.TruncateAt.END);
            row.addView(nameTv, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

            if (selected) {
                TextView onTv = new TextView(this);
                onTv.setText("نشط");
                onTv.setTextColor(COLOR_ACCENT_2);
                onTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
                onTv.setTypeface(Typeface.DEFAULT_BOLD);
                row.addView(onTv);
            }

            attachTvFocusScale(row, 1.03f);
            row.setOnClickListener(v -> {
                startExtraAudio(item.name, item.url, true);
                renderMixerTabList();
            });

            LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            rlp.bottomMargin = dp(6);
            mixerListContainer.addView(row, rlp);
        }
    }

    private void closeDrawers() {
        boolean hadMixer = mixerDrawer.getVisibility() == View.VISIBLE;
        serversDrawer.setVisibility(View.GONE);
        mixerDrawer.setVisibility(View.GONE);
        if (hadMixer && mixerBtn != null) {
            mixerBtn.post(mixerBtn::requestFocus);
        } else if (playPauseBtn != null) {
            playPauseBtn.post(playPauseBtn::requestFocus);
        }
        scheduleHideControls();
    }

    private boolean isAnyDrawerOpen() {
        return serversDrawer.getVisibility() == View.VISIBLE || mixerDrawer.getVisibility() == View.VISIBLE;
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
        errorTextView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15.5f);
        errorTextView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tlp.topMargin = dp(10);
        tlp.bottomMargin = dp(24);
        box.addView(errorTextView, tlp);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        row.setGravity(Gravity.CENTER);

        LinearLayout rBtn = makePillActionBtn("إعادة المحاولة", IconView.FORWARD, COLOR_ACCENT_INK, true);
        rBtn.setOnClickListener(v -> {
            refreshRetries = 0;
            startCurrentStream(true);
        });
        retryBtn = rBtn;
        row.addView(rBtn);

        if (servers.size() > 1) {
            LinearLayout sw = makePillActionBtn("تبديل السيرفر", IconView.SERVER, Color.WHITE, false);
            sw.setOnClickListener(v -> openServersDrawer());
            row.addView(sw, withMarginStart(14));
        }

        LinearLayout close = makePillActionBtn("عودة", IconView.ARROW_RIGHT, Color.WHITE, false);
        close.setOnClickListener(v -> finish());
        row.addView(close, withMarginStart(14));

        box.addView(row);
        return box;
    }

    private LinearLayout.LayoutParams withMarginStart(int marginDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMarginStart(dp(marginDp));
        return lp;
    }

    private void initExoPlayer() {
        OkHttpDataSource.Factory dsFactory = new OkHttpDataSource.Factory(okHttpClient)
                .setUserAgent("YallaGoalTV/" + BuildConfig.VERSION_NAME + " ExoPlayer");

        DefaultLoadControl loadControl = new DefaultLoadControl.Builder()
                .setBufferDurationsMs(10_000, 22_000, 1_500, 3_000)
                .setTargetBufferBytes(16 * 1024 * 1024)
                .setPrioritizeTimeOverSizeThresholds(false)
                .build();

        player = new ExoPlayer.Builder(this)
                .setLoadControl(loadControl)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(dsFactory))
                .build();

        playerView.setPlayer(player);
        applyAudioVolumes();
        player.addListener(new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int state) {
                if (state == Player.STATE_BUFFERING) {
                    bufferingSpinner.setVisibility(View.VISIBLE);
                } else if (state == Player.STATE_READY) {
                    bufferingSpinner.setVisibility(View.GONE);
                    errorOverlay.setVisibility(View.GONE);
                    updatePlayPauseIcon();
                    scheduleHideControls();
                } else if (state == Player.STATE_ENDED) {
                    bufferingSpinner.setVisibility(View.GONE);
                    setControlsVisible(true);
                    updatePlayPauseIcon();
                    updateEqualizerState(false);
                }
            }

            @Override
            public void onIsPlayingChanged(boolean isPlaying) {
                updatePlayPauseIcon();
                updateEqualizerState(isPlaying);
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

    private void startExtraAudio(String name, String url, boolean notifyUser) {
        extraSourceName = name;
        extraSourceUrl = url;

        if (extraPlayer == null) {
            OkHttpDataSource.Factory dsFactory = new OkHttpDataSource.Factory(okHttpClient)
                    .setUserAgent("YallaGoalTV/" + BuildConfig.VERSION_NAME + " ExoPlayerExtra");
            DefaultLoadControl extraLoadControl = new DefaultLoadControl.Builder()
                    .setBufferDurationsMs(6_000, 15_000, 1_000, 2_500)
                    .setTargetBufferBytes(4 * 1024 * 1024)
                    .setPrioritizeTimeOverSizeThresholds(false)
                    .build();
            extraPlayer = new ExoPlayer.Builder(this)
                    .setLoadControl(extraLoadControl)
                    .setMediaSourceFactory(new DefaultMediaSourceFactory(dsFactory))
                    .build();
        }
        extraPlayer.setMediaItem(MediaItem.fromUri(url));
        extraPlayer.prepare();
        extraPlayer.setPlayWhenReady(true);
        applyAudioVolumes();
        updateMixerUi();
        if (notifyUser) {
            Toast.makeText(this, "تم تفعيل الصوت الإضافي: " + name, Toast.LENGTH_SHORT).show();
        }
    }

    private void stopExtraAudio() {
        extraSourceName = "";
        extraSourceUrl = "";
        if (extraPlayer != null) {
            extraPlayer.stop();
            extraPlayer.release();
            extraPlayer = null;
        }
        applyAudioVolumes();
    }

    private void applyAudioVolumes() {
        if (player != null) {
            player.setVolume(origMuted ? 0f : origVolume);
        }
        if (extraPlayer != null) {
            extraPlayer.setVolume(extraMuted ? 0f : extraVolume);
        }
        if (muteIcon != null) {
            muteIcon.setIcon(origMuted || origVolume <= 0.01f ? IconView.VOLUME_OFF : IconView.VOLUME);
        }
        updateMixerUi();
    }

    private void toggleOrigMute() {
        origMuted = !origMuted;
        applyAudioVolumes();
    }

    private void updateMixerUi() {
        boolean hasExtra = !extraSourceUrl.isEmpty();
        if (origVolTv != null) origVolTv.setText(origMuted ? "كتم" : Math.round(origVolume * 100) + "%");
        if (origMuteIcon != null) origMuteIcon.setIcon(origMuted ? IconView.VOLUME_OFF : IconView.VOLUME);
        if (extraVolTv != null) extraVolTv.setText(extraMuted ? "كتم" : Math.round(extraVolume * 100) + "%");
        if (extraMuteIcon != null) extraMuteIcon.setIcon(extraMuted ? IconView.VOLUME_OFF : IconView.VOLUME);
        if (extraNameTv != null) extraNameTv.setText(extraSourceName);
        if (mixerExtraControls != null) mixerExtraControls.setVisibility(hasExtra ? View.VISIBLE : View.GONE);
        if (extraBadgeTv != null) {
            extraBadgeTv.setVisibility(hasExtra ? View.VISIBLE : View.GONE);
            extraBadgeTv.setText("صوت إضافي: " + extraSourceName);
        }
        if (mixerBtn != null) {
            mixerBtn.setBackground(makeShapeBg(
                    hasExtra ? Color.argb(65, 255, 122, 26) : Color.argb(180, 28, 28, 36),
                    hasExtra ? COLOR_ACCENT : Color.argb(46, 255, 255, 255),
                    COLOR_ACCENT,
                    22,
                    3
            ));
            if (mixerBtnLabelTv != null) {
                mixerBtnLabelTv.setTextColor(hasExtra ? COLOR_ACCENT_2 : Color.WHITE);
            }
        }
    }

    private String mixerProfileKey() {
        return !resumeKey.isEmpty() ? resumeKey : title;
    }

    private void saveMixerProfile() {
        if (extraSourceUrl.isEmpty()) return;
        try {
            JSONObject obj = new JSONObject();
            obj.put("name", extraSourceName);
            obj.put("url", extraSourceUrl);
            obj.put("origVol", origVolume);
            obj.put("extraVol", extraVolume);
            obj.put("origMuted", origMuted);
            obj.put("extraMuted", extraMuted);
            getSharedPreferences(PREFS_MIXER, MODE_PRIVATE)
                    .edit()
                    .putString(mixerProfileKey(), obj.toString())
                    .apply();
        } catch (Exception ignored) {
        }
    }

    private void loadMixerProfileIfSaved() {
        try {
            String raw = getSharedPreferences(PREFS_MIXER, MODE_PRIVATE).getString(mixerProfileKey(), null);
            if (raw == null || raw.isEmpty()) return;
            JSONObject obj = new JSONObject(raw);
            extraSourceName = obj.optString("name", "");
            extraSourceUrl = obj.optString("url", "");
            origVolume = (float) obj.optDouble("origVol", 1.0);
            extraVolume = (float) obj.optDouble("extraVol", 0.85);
            origMuted = obj.optBoolean("origMuted", false);
            extraMuted = obj.optBoolean("extraMuted", false);
        } catch (Exception ignored) {
        }
    }

    private void clearMixerProfile() {
        getSharedPreferences(PREFS_MIXER, MODE_PRIVATE).edit().remove(mixerProfileKey()).apply();
    }

    private void toggleFavorite() {
        if (channelName.isEmpty()) return;
        isFav = !isFav;
        if (favIcon != null) {
            favIcon.setIcon(isFav ? IconView.STAR_FILLED : IconView.STAR_OUTLINE);
            favIcon.setTint(isFav ? COLOR_GOLD : Color.WHITE);
        }
        if (favBtn != null) {
            favBtn.setBackground(makeShapeBg(
                    isFav ? Color.argb(60, 255, 201, 77) : Color.argb(150, 0, 0, 0),
                    isFav ? COLOR_GOLD : Color.argb(46, 255, 255, 255),
                    COLOR_ACCENT,
                    23,
                    3
            ));
        }
        MainActivity.syncToggleFavorite(channelName);
        Toast.makeText(this, isFav ? "تمت إضافة «" + channelName + "» للمفضلة" : "تمت الإزالة من المفضلة", Toast.LENGTH_SHORT).show();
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
        player.setMediaItem(MediaItem.fromUri(url));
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

    private void togglePlayPause() {
        if (player == null) return;
        boolean wasPlaying = player.isPlaying();
        if (wasPlaying) player.pause();
        else player.play();
        updatePlayPauseIcon();
        updateEqualizerState(!wasPlaying);
        setControlsVisible(true);
        if (playPauseBtn != null) {
            playPauseBtn.post(() -> playPauseBtn.requestFocus());
        }
        if (wasPlaying) uiHandler.removeCallbacks(hideControlsTask);
        else scheduleHideControls();
    }

    private void updatePlayPauseIcon() {
        if (playPauseIcon == null || player == null) return;
        playPauseIcon.setIcon(player.isPlaying() ? IconView.PAUSE : IconView.PLAY);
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
        if (currentTimeTv != null) currentTimeTv.setText(formatMs(target));
        setControlsVisible(true);
    }

    private void cycleAspect() {
        aspectIdx = (aspectIdx + 1) % RESIZE_MODES.length;
        playerView.setResizeMode(RESIZE_MODES[aspectIdx]);
        if (aspectLabelTv != null) aspectLabelTv.setText(RESIZE_LABELS[aspectIdx]);
        Toast.makeText(this, "نسبة العرض: " + RESIZE_LABELS[aspectIdx], Toast.LENGTH_SHORT).show();
        scheduleHideControls();
    }

    private void cycleSpeed() {
        if (player == null) return;
        speedIdx = (speedIdx + 1) % SPEEDS.length;
        float sp = SPEEDS[speedIdx];
        player.setPlaybackParameters(new PlaybackParameters(sp));
        if (speedLabelTv != null) speedLabelTv.setText(sp + "x");
        scheduleHideControls();
    }

    private void setControlsVisible(boolean visible) {
        boolean wasVisible = controlsVisible;
        controlsVisible = visible;
        controlsOverlay.setVisibility(visible ? View.VISIBLE : View.GONE);
        if (visible) {
            if (playPauseBtn != null && !wasVisible) {
                playPauseBtn.requestFocus();
                playPauseBtn.post(() -> {
                    if (controlsVisible && !isAnyDrawerOpen() && playPauseBtn != null) {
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
        if (!isAudio && !isScrubbing && !isAnyDrawerOpen() && errorOverlay.getVisibility() != View.VISIBLE) {
            uiHandler.postDelayed(hideControlsTask, 5500);
        }
    }

    private void updateProgressUi() {
        if (player == null || isLive || isScrubbing || seekBar == null) return;
        long dur = player.getDuration();
        long pos = player.getCurrentPosition();
        if (dur > 0 && dur != C.TIME_UNSET) {
            seekBar.setProgress((int) ((pos * 1000L) / dur));
            if (currentTimeTv != null) currentTimeTv.setText(formatMs(pos));
            if (durationTv != null) durationTv.setText(formatMs(dur));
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
        return getSharedPreferences(PREFS_POS, MODE_PRIVATE).getLong(key, 0L);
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
                if (isAnyDrawerOpen()) {
                    closeDrawers();
                    return true;
                }
                finish();
                return true;
            }
            if (isAnyDrawerOpen()) {
                return super.dispatchKeyEvent(event);
            }
            if (code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE) {
                togglePlayPause();
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_PLAY && player != null) {
                player.play();
                updatePlayPauseIcon();
                updateEqualizerState(true);
                setControlsVisible(true);
                if (playPauseBtn != null) playPauseBtn.post(() -> playPauseBtn.requestFocus());
                return true;
            }
            if (code == KeyEvent.KEYCODE_MEDIA_PAUSE && player != null) {
                player.pause();
                updatePlayPauseIcon();
                updateEqualizerState(false);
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
        if (extraPlayer != null) extraPlayer.pause();
        updateEqualizerState(false);
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        hideSystemBars();
        if (extraPlayer != null && !extraSourceUrl.isEmpty() && player != null && player.isPlaying()) {
            extraPlayer.play();
        }
    }

    @Override
    protected void onDestroy() {
        saveResumePosition();
        uiHandler.removeCallbacksAndMessages(null);
        for (ObjectAnimator a : eqAnimators) {
            a.cancel();
        }
        eqAnimators.clear();
        if (extraPlayer != null) {
            extraPlayer.release();
            extraPlayer = null;
        }
        if (player != null) {
            player.release();
            player = null;
        }
        executor.shutdownNow();
        super.onDestroy();
    }

    /**
     * أيقونات Vector مرسومة بـ Canvas — حادة جداً على شاشات 4K OLED وبدون اعتماد على خطوط الرموز.
     */
    private static final class IconView extends View {
        static final int ARROW_RIGHT = 0;
        static final int PLAY = 1;
        static final int PAUSE = 2;
        static final int REWIND = 3;
        static final int FORWARD = 4;
        static final int VOLUME = 5;
        static final int VOLUME_OFF = 6;
        static final int STAR_OUTLINE = 7;
        static final int STAR_FILLED = 8;
        static final int SERVER = 9;
        static final int HEADPHONES = 10;
        static final int ASPECT = 11;
        static final int SPEED = 12;
        static final int CLOSE = 13;
        static final int RADIO = 14;
        static final int BOOK = 15;

        private int icon;
        private int tint;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path path = new Path();
        private final RectF rf = new RectF();

        IconView(Context ctx, int icon, int tint) {
            super(ctx);
            this.icon = icon;
            this.tint = tint;
        }

        void setIcon(int icon) {
            if (this.icon != icon) {
                this.icon = icon;
                invalidate();
            }
        }

        void setTint(int tint) {
            if (this.tint != tint) {
                this.tint = tint;
                invalidate();
            }
        }

        @Override
        protected void onDraw(@NonNull Canvas c) {
            float w = getWidth();
            float h = getHeight();
            float s = Math.min(w, h);
            float cx = w / 2f;
            float cy = h / 2f;
            float stroke = Math.max(2.2f, s * 0.085f);

            p.setColor(tint);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);

            switch (icon) {
                case ARROW_RIGHT: {
                    p.setStyle(Paint.Style.STROKE);
                    p.setStrokeWidth(stroke);
                    c.drawLine(w * 0.22f, cy, w * 0.78f, cy, p);
                    path.reset();
                    path.moveTo(w * 0.52f, h * 0.24f);
                    path.lineTo(w * 0.78f, cy);
                    path.lineTo(w * 0.52f, h * 0.76f);
                    c.drawPath(path, p);
                    break;
                }
                case PLAY: {
                    p.setStyle(Paint.Style.FILL);
                    path.reset();
                    path.moveTo(w * 0.30f, h * 0.18f);
                    path.lineTo(w * 0.80f, cy);
                    path.lineTo(w * 0.30f, h * 0.82f);
                    path.close();
                    c.drawPath(path, p);
                    break;
                }
                case PAUSE: {
                    p.setStyle(Paint.Style.FILL);
                    float bw = w * 0.20f;
                    rf.set(w * 0.24f, h * 0.18f, w * 0.24f + bw, h * 0.82f);
                    c.drawRoundRect(rf, bw * 0.25f, bw * 0.25f, p);
                    rf.set(w * 0.76f - bw, h * 0.18f, w * 0.76f, h * 0.82f);
                    c.drawRoundRect(rf, bw * 0.25f, bw * 0.25f, p);
                    break;
                }
                case REWIND: {
                    p.setStyle(Paint.Style.FILL);
                    path.reset();
                    path.moveTo(w * 0.48f, h * 0.22f);
                    path.lineTo(w * 0.14f, cy);
                    path.lineTo(w * 0.48f, h * 0.78f);
                    path.close();
                    path.moveTo(w * 0.86f, h * 0.22f);
                    path.lineTo(w * 0.52f, cy);
                    path.lineTo(w * 0.86f, h * 0.78f);
                    path.close();
                    c.drawPath(path, p);
                    break;
                }
                case FORWARD: {
                    p.setStyle(Paint.Style.FILL);
                    path.reset();
                    path.moveTo(w * 0.14f, h * 0.22f);
                    path.lineTo(w * 0.48f, cy);
                    path.lineTo(w * 0.14f, h * 0.78f);
                    path.close();
                    path.moveTo(w * 0.52f, h * 0.22f);
                    path.lineTo(w * 0.86f, cy);
                    path.lineTo(w * 0.52f, h * 0.78f);
                    path.close();
                    c.drawPath(path, p);
                    break;
                }
                case VOLUME:
                case VOLUME_OFF: {
                    p.setStyle(Paint.Style.FILL);
                    path.reset();
                    path.moveTo(w * 0.18f, h * 0.36f);
                    path.lineTo(w * 0.36f, h * 0.36f);
                    path.lineTo(w * 0.56f, h * 0.18f);
                    path.lineTo(w * 0.56f, h * 0.82f);
                    path.lineTo(w * 0.36f, h * 0.64f);
                    path.lineTo(w * 0.18f, h * 0.64f);
                    path.close();
                    c.drawPath(path, p);

                    p.setStyle(Paint.Style.STROKE);
                    p.setStrokeWidth(stroke);
                    if (icon == VOLUME) {
                        rf.set(w * 0.50f, h * 0.30f, w * 0.72f, h * 0.70f);
                        c.drawArc(rf, -50, 100, false, p);
                        rf.set(w * 0.48f, h * 0.16f, w * 0.86f, h * 0.84f);
                        c.drawArc(rf, -50, 100, false, p);
                    } else {
                        c.drawLine(w * 0.66f, h * 0.36f, w * 0.88f, h * 0.64f, p);
                        c.drawLine(w * 0.88f, h * 0.36f, w * 0.66f, h * 0.64f, p);
                    }
                    break;
                }
                case STAR_OUTLINE:
                case STAR_FILLED: {
                    path.reset();
                    float outerR = s * 0.42f;
                    float innerR = s * 0.19f;
                    for (int i = 0; i < 10; i++) {
                        double ang = Math.toRadians(-90 + i * 36);
                        float r = (i % 2 == 0) ? outerR : innerR;
                        float x = cx + (float) (Math.cos(ang) * r);
                        float y = cy + (float) (Math.sin(ang) * r);
                        if (i == 0) path.moveTo(x, y);
                        else path.lineTo(x, y);
                    }
                    path.close();
                    p.setStyle(icon == STAR_FILLED ? Paint.Style.FILL : Paint.Style.STROKE);
                    p.setStrokeWidth(stroke);
                    c.drawPath(path, p);
                    break;
                }
                case HEADPHONES: {
                    p.setStyle(Paint.Style.STROKE);
                    p.setStrokeWidth(stroke);
                    rf.set(w * 0.18f, h * 0.18f, w * 0.82f, h * 0.82f);
                    c.drawArc(rf, 180, 180, false, p);
                    p.setStyle(Paint.Style.FILL);
                    rf.set(w * 0.14f, h * 0.50f, w * 0.31f, h * 0.82f);
                    c.drawRoundRect(rf, dp2(3), dp2(3), p);
                    rf.set(w * 0.69f, h * 0.50f, w * 0.86f, h * 0.82f);
                    c.drawRoundRect(rf, dp2(3), dp2(3), p);
                    break;
                }
                case SERVER: {
                    p.setStyle(Paint.Style.STROKE);
                    p.setStrokeWidth(stroke);
                    rf.set(w * 0.16f, h * 0.18f, w * 0.84f, h * 0.44f);
                    c.drawRoundRect(rf, s * 0.08f, s * 0.08f, p);
                    rf.set(w * 0.16f, h * 0.56f, w * 0.84f, h * 0.82f);
                    c.drawRoundRect(rf, s * 0.08f, s * 0.08f, p);
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(w * 0.72f, h * 0.31f, s * 0.045f, p);
                    c.drawCircle(w * 0.72f, h * 0.69f, s * 0.045f, p);
                    break;
                }
                case ASPECT: {
                    p.setStyle(Paint.Style.STROKE);
                    p.setStrokeWidth(stroke);
                    rf.set(w * 0.14f, h * 0.22f, w * 0.86f, h * 0.78f);
                    c.drawRoundRect(rf, s * 0.08f, s * 0.08f, p);
                    break;
                }
                case SPEED: {
                    p.setStyle(Paint.Style.STROKE);
                    p.setStrokeWidth(stroke);
                    rf.set(w * 0.16f, h * 0.22f, w * 0.84f, h * 0.90f);
                    c.drawArc(rf, 190, 160, false, p);
                    c.drawLine(cx, h * 0.66f, w * 0.68f, h * 0.38f, p);
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx, h * 0.66f, s * 0.07f, p);
                    break;
                }
                case CLOSE: {
                    p.setStyle(Paint.Style.STROKE);
                    p.setStrokeWidth(stroke);
                    c.drawLine(w * 0.26f, h * 0.26f, w * 0.74f, h * 0.74f, p);
                    c.drawLine(w * 0.74f, h * 0.26f, w * 0.26f, h * 0.74f, p);
                    break;
                }
                case RADIO: {
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx, cy, s * 0.12f, p);
                    p.setStyle(Paint.Style.STROKE);
                    p.setStrokeWidth(stroke);
                    rf.set(cx - s * 0.24f, cy - s * 0.24f, cx + s * 0.24f, cy + s * 0.24f);
                    c.drawArc(rf, -45, 90, false, p);
                    c.drawArc(rf, 135, 90, false, p);
                    rf.set(cx - s * 0.39f, cy - s * 0.39f, cx + s * 0.39f, cy + s * 0.39f);
                    c.drawArc(rf, -45, 90, false, p);
                    c.drawArc(rf, 135, 90, false, p);
                    break;
                }
                case BOOK: {
                    p.setStyle(Paint.Style.STROKE);
                    p.setStrokeWidth(stroke);
                    path.reset();
                    path.moveTo(cx, h * 0.24f);
                    path.quadTo(w * 0.32f, h * 0.16f, w * 0.14f, h * 0.24f);
                    path.lineTo(w * 0.14f, h * 0.76f);
                    path.quadTo(w * 0.32f, h * 0.68f, cx, h * 0.78f);
                    path.quadTo(w * 0.68f, h * 0.68f, w * 0.86f, h * 0.76f);
                    path.lineTo(w * 0.86f, h * 0.24f);
                    path.quadTo(w * 0.68f, h * 0.16f, cx, h * 0.24f);
                    c.drawPath(path, p);
                    c.drawLine(cx, h * 0.24f, cx, h * 0.78f, p);
                    break;
                }
            }
        }

        private float dp2(float v) {
            return v * getResources().getDisplayMetrics().density;
        }
    }
}
