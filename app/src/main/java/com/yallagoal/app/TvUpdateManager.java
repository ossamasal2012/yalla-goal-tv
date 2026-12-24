package com.yallagoal.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.ProgressDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * OTA updater for Yalla Goal TV.
 * The latest public release must contain version.json and YallaGoal-TV-latest.apk.
 */
public final class TvUpdateManager {
    private static final String VERSION_URL =
            "https://github.com/ossamasal2012/yalla-goal-tv/releases/latest/download/version.json";
    private static final String APK_URL_PREFIX =
            "https://github.com/ossamasal2012/yalla-goal-tv/releases/download/latest/YallaGoal-TV-latest.apk";
    private static final String APK_FILE_NAME = "yalla-goal-tv-update.apk";
    private static final String TEMP_FILE_NAME = "yalla-goal-tv-update.apk.part";
    private static final long MAX_APK_BYTES = 300L * 1024L * 1024L;

    private final Activity activity;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private volatile boolean checking;
    private volatile boolean downloading;
    private boolean pendingPermissionRequest;
    private File readyApk;
    private ProgressDialog progressDialog;

    private int pendingVersionCode;
    private String pendingVersionName = "";
    private String pendingChangelog = "";
    private String pendingDownloadUrl = "";
    private String pendingSha256 = "";
    private boolean pendingForceUpdate;

    public TvUpdateManager(Activity activity) {
        this.activity = activity;
    }

    public void checkForUpdate(boolean showNoUpdateMessage) {
        if (!isActivityUsable() || checking || downloading) return;
        checking = true;

        executor.execute(() -> {
            try {
                JSONObject manifest = fetchManifest();
                int remoteCode = manifest.getInt("versionCode");
                String remoteName = manifest.optString("versionName", "");
                String packageName = manifest.optString("packageName", "");
                String downloadUrl = manifest.getString("download_url");
                String sha256 = manifest.optString("sha256", "").toLowerCase(Locale.US);
                String changelog = manifest.optString("changelog", "يتوفر إصدار جديد من التطبيق.");
                boolean force = manifest.optBoolean("force_update", false);

                if (!activity.getPackageName().equals(packageName)) {
                    throw new IllegalStateException("ملف معلومات التحديث لا يخص نسخة التلفاز.");
                }
                if (!downloadUrl.startsWith(APK_URL_PREFIX)) {
                    throw new IllegalStateException("رابط ملف التحديث غير معتمد.");
                }
                if (!sha256.matches("[a-f0-9]{64}")) {
                    throw new IllegalStateException("بصمة ملف التحديث غير صالحة.");
                }

                int localCode = BuildConfig.VERSION_CODE;
                mainHandler.post(() -> {
                    checking = false;
                    if (!isActivityUsable()) return;
                    if (remoteCode > localCode) {
                        pendingVersionCode = remoteCode;
                        pendingVersionName = remoteName;
                        pendingChangelog = changelog;
                        pendingDownloadUrl = downloadUrl;
                        pendingSha256 = sha256;
                        pendingForceUpdate = force;
                        showUpdateDialog();
                    } else if (showNoUpdateMessage) {
                        Toast.makeText(activity, "تطبيقك محدّث إلى آخر إصدار.", Toast.LENGTH_LONG).show();
                    }
                });
            } catch (Exception error) {
                mainHandler.post(() -> {
                    checking = false;
                    if (showNoUpdateMessage && isActivityUsable()) {
                        Toast.makeText(activity, "تعذر التحقق من التحديث حالياً. حاول لاحقاً.", Toast.LENGTH_LONG).show();
                    }
                });
            }
        });
    }

    private JSONObject fetchManifest() throws Exception {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(VERSION_URL).openConnection();
            connection.setConnectTimeout(10000);
            connection.setReadTimeout(10000);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestMethod("GET");
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", "YallaGoalTV/" + BuildConfig.VERSION_NAME);

            int code = connection.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK || !isTrustedGitHubHost(connection.getURL().getHost())) {
                throw new IllegalStateException("تعذر الوصول إلى ملف معلومات التحديث.");
            }

            try (InputStream input = connection.getInputStream();
                 ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    if (output.size() + count > 256 * 1024) {
                        throw new IllegalStateException("ملف معلومات التحديث أكبر من الحد المسموح.");
                    }
                    output.write(buffer, 0, count);
                }
                return new JSONObject(output.toString("UTF-8"));
            }
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private boolean isTrustedGitHubHost(String host) {
        return host != null && (
                host.equalsIgnoreCase("github.com")
                        || host.equalsIgnoreCase("release-assets.githubusercontent.com")
                        || host.equalsIgnoreCase("objects.githubusercontent.com")
        );
    }

    private void showUpdateDialog() {
        if (!isActivityUsable()) return;
        String title = "تحديث متوفر" + (pendingVersionName.isEmpty() ? "" : " — " + pendingVersionName);
        AlertDialog.Builder builder = new AlertDialog.Builder(activity)
                .setTitle(title)
                .setMessage(pendingChangelog)
                .setPositiveButton("تنزيل وتثبيت", (dialog, which) -> beginDownload());

        if (!pendingForceUpdate) {
            builder.setNegativeButton("لاحقاً", null);
        }

        AlertDialog dialog = builder.create();
        dialog.setCancelable(!pendingForceUpdate);
        dialog.setCanceledOnTouchOutside(!pendingForceUpdate);
        dialog.show();
    }

    private void beginDownload() {
        if (!isActivityUsable() || downloading) return;
        downloading = true;
        showProgressDialog();

        executor.execute(() -> {
            File tempFile = null;
            HttpURLConnection connection = null;
            try {
                File downloadDirectory = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (downloadDirectory == null) {
                    throw new IllegalStateException("مساحة تنزيل التحديث غير متاحة على هذا الجهاز.");
                }
                if (!downloadDirectory.exists() && !downloadDirectory.mkdirs()) {
                    throw new IllegalStateException("تعذر إنشاء مجلد التحديث.");
                }

                tempFile = new File(downloadDirectory, TEMP_FILE_NAME);
                File finalFile = new File(downloadDirectory, APK_FILE_NAME);
                if (tempFile.exists() && !tempFile.delete()) {
                    throw new IllegalStateException("تعذر تنظيف ملف تنزيل سابق.");
                }

                connection = (HttpURLConnection) new URL(pendingDownloadUrl).openConnection();
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(20000);
                connection.setInstanceFollowRedirects(true);
                connection.setRequestMethod("GET");
                connection.setRequestProperty("Accept", "application/vnd.android.package-archive");
                connection.setRequestProperty("User-Agent", "YallaGoalTV/" + BuildConfig.VERSION_NAME);

                int responseCode = connection.getResponseCode();
                if (responseCode != HttpURLConnection.HTTP_OK
                        || !isTrustedGitHubHost(connection.getURL().getHost())) {
                    throw new IllegalStateException("تعذر تنزيل ملف APK من مصدر GitHub المعتمد.");
                }

                long totalBytes = connection.getContentLength();
                if (totalBytes > MAX_APK_BYTES) {
                    throw new IllegalStateException("حجم ملف التحديث يتجاوز الحد المسموح.");
                }

                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long downloaded = 0;
                byte[] buffer = new byte[16384];

                try (InputStream input = connection.getInputStream();
                     FileOutputStream output = new FileOutputStream(tempFile)) {
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        downloaded += count;
                        if (downloaded > MAX_APK_BYTES) {
                            throw new IllegalStateException("حجم ملف التحديث يتجاوز الحد المسموح.");
                        }
                        output.write(buffer, 0, count);
                        digest.update(buffer, 0, count);

                        final long progressBytes = downloaded;
                        final long expectedBytes = totalBytes;
                        mainHandler.post(() -> updateProgress(progressBytes, expectedBytes));
                    }
                    output.flush();
                }

                if (downloaded < 1024L * 1024L) {
                    throw new IllegalStateException("ملف APK الذي تم تنزيله غير مكتمل.");
                }

                String actualHash = toHex(digest.digest());
                if (!actualHash.equalsIgnoreCase(pendingSha256)) {
                    throw new SecurityException("فشل التحقق من سلامة ملف التحديث (SHA-256). لم يتم تثبيته.");
                }

                verifyApkBeforeInstall(tempFile);

                if (finalFile.exists() && !finalFile.delete()) {
                    throw new IllegalStateException("تعذر استبدال ملف تحديث سابق.");
                }
                if (!tempFile.renameTo(finalFile)) {
                    throw new IllegalStateException("تعذر تجهيز ملف APK للتثبيت.");
                }

                readyApk = finalFile;
                mainHandler.post(() -> {
                    downloading = false;
                    dismissProgressDialog();
                    if (isActivityUsable()) {
                        Toast.makeText(activity, "اكتمل التنزيل والتحقق من ملف التحديث.", Toast.LENGTH_LONG).show();
                        installReadyApk();
                    }
                });
            } catch (Exception error) {
                if (tempFile != null && tempFile.exists()) {
                    // Never keep a partial or unverified APK as an installable file.
                    //noinspection ResultOfMethodCallIgnored
                    tempFile.delete();
                }
                String message = error.getMessage() == null ? "حدث خطأ غير متوقع أثناء التحديث." : error.getMessage();
                mainHandler.post(() -> {
                    downloading = false;
                    dismissProgressDialog();
                    if (isActivityUsable()) {
                        new AlertDialog.Builder(activity)
                                .setTitle("تعذر إكمال التحديث")
                                .setMessage(message)
                                .setPositiveButton("إغلاق", null)
                                .show();
                    }
                });
            } finally {
                if (connection != null) connection.disconnect();
            }
        });
    }

    private void verifyApkBeforeInstall(File apkFile) throws Exception {
        PackageManager packageManager = activity.getPackageManager();
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? PackageManager.GET_SIGNING_CERTIFICATES
                : PackageManager.GET_SIGNATURES;

        PackageInfo candidate = packageManager.getPackageArchiveInfo(apkFile.getAbsolutePath(), flags);
        if (candidate == null || !activity.getPackageName().equals(candidate.packageName)) {
            throw new SecurityException("ملف APK لا يخص تطبيق يلا گول TV.");
        }

        long candidateCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? candidate.getLongVersionCode()
                : candidate.versionCode;
        if (candidateCode <= BuildConfig.VERSION_CODE || candidateCode != pendingVersionCode) {
            throw new SecurityException("رقم إصدار APK لا يطابق الإصدار المعلن أو ليس أحدث من النسخة المثبتة.");
        }

        PackageInfo installed = packageManager.getPackageInfo(activity.getPackageName(), flags);
        Signature[] installedSignatures = getSignatures(installed);
        Signature[] candidateSignatures = getSignatures(candidate);
        if (installedSignatures == null || installedSignatures.length == 0
                || candidateSignatures == null || candidateSignatures.length == 0) {
            throw new SecurityException("تعذر التحقق من شهادة توقيع التطبيق.");
        }

        if (!signatureFingerprint(installedSignatures).equals(signatureFingerprint(candidateSignatures))) {
            throw new SecurityException(
                    "توقيع ملف التحديث مختلف عن توقيع النسخة المثبتة. أوقفنا التثبيت حتى لا يتعطل التطبيق. "
                            + "قد تحتاج هذه النسخة إلى تثبيت نظيف بمفتاح التوقيع الرسمي."
            );
        }
    }

    @SuppressWarnings("deprecation")
    private Signature[] getSignatures(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && info.signingInfo != null) {
            return info.signingInfo.getApkContentsSigners();
        }
        return info.signatures;
    }

    private String signatureFingerprint(Signature[] signatures) throws Exception {
        List<String> fingerprints = new ArrayList<>();
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        for (Signature signature : signatures) {
            fingerprints.add(toHex(digest.digest(signature.toByteArray())));
        }
        Collections.sort(fingerprints);
        StringBuilder joined = new StringBuilder();
        for (String fingerprint : fingerprints) {
            if (joined.length() > 0) joined.append(",");
            joined.append(fingerprint);
        }
        return joined.toString();
    }

    private String toHex(byte[] bytes) {
        StringBuilder result = new StringBuilder(bytes.length * 2);
        for (byte value : bytes) {
            result.append(String.format(Locale.US, "%02x", value & 0xff));
        }
        return result.toString();
    }

    @SuppressWarnings("deprecation")
    private void showProgressDialog() {
        if (!isActivityUsable()) return;
        progressDialog = new ProgressDialog(activity);
        progressDialog.setTitle("تحديث يلا گول TV");
        progressDialog.setMessage("جارٍ تنزيل ملف التحديث والتحقق منه...");
        progressDialog.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);
        progressDialog.setMax(100);
        progressDialog.setProgress(0);
        progressDialog.setIndeterminate(true);
        progressDialog.setCancelable(false);
        progressDialog.show();
    }

    private void updateProgress(long downloaded, long total) {
        if (progressDialog == null || !progressDialog.isShowing()) return;
        if (total > 0) {
            int percent = (int) Math.min(100L, downloaded * 100L / total);
            progressDialog.setIndeterminate(false);
            progressDialog.setProgress(percent);
            progressDialog.setMessage(String.format(Locale.US, "تم تنزيل %.1f من %.1f MB",
                    downloaded / (1024.0 * 1024.0), total / (1024.0 * 1024.0)));
        } else {
            progressDialog.setIndeterminate(true);
            progressDialog.setMessage(String.format(Locale.US, "تم تنزيل %.1f MB",
                    downloaded / (1024.0 * 1024.0)));
        }
    }

    private void dismissProgressDialog() {
        if (progressDialog != null) {
            try {
                progressDialog.dismiss();
            } catch (Exception ignored) {
            }
            progressDialog = null;
        }
    }

    public void onResume() {
        if (pendingPermissionRequest && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (activity.getPackageManager().canRequestPackageInstalls()) {
                pendingPermissionRequest = false;
                installApkNow();
            }
        }
    }

    private void installReadyApk() {
        if (readyApk == null || !readyApk.isFile() || !readyApk.canRead()) {
            Toast.makeText(activity, "ملف التحديث غير موجود. أعد فحص التحديثات.", Toast.LENGTH_LONG).show();
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !activity.getPackageManager().canRequestPackageInstalls()) {
            pendingPermissionRequest = true;
            new AlertDialog.Builder(activity)
                    .setTitle("السماح بتثبيت التحديث")
                    .setMessage("فعّل السماح بالتثبيت لهذا التطبيق من إعدادات الجهاز، ثم ارجع إلى يلا گول لإكمال التحديث.")
                    .setPositiveButton("فتح الإعدادات", (dialog, which) -> openInstallPermissionSettings())
                    .setNegativeButton("لاحقاً", (dialog, which) -> pendingPermissionRequest = false)
                    .show();
            return;
        }

        installApkNow();
    }

    private void openInstallPermissionSettings() {
        try {
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName()));
            activity.startActivity(intent);
        } catch (Exception error) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + activity.getPackageName()));
                activity.startActivity(fallback);
            } catch (Exception ignored) {
                pendingPermissionRequest = false;
                Toast.makeText(activity, "افتح إعدادات التطبيق وفعّل السماح بتثبيت التطبيقات.", Toast.LENGTH_LONG).show();
            }
        }
    }

    private void installApkNow() {
        if (!isActivityUsable() || readyApk == null) return;
        try {
            Uri apkUri = FileProvider.getUriForFile(
                    activity,
                    activity.getPackageName() + ".fileprovider",
                    readyApk
            );
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(installIntent);
        } catch (Exception error) {
            Toast.makeText(activity, "تعذر فتح مثبت التطبيقات. تحقق من صلاحيات التثبيت في إعدادات الجهاز.", Toast.LENGTH_LONG).show();
        }
    }

    private boolean isActivityUsable() {
        return activity != null && !activity.isFinishing() && !activity.isDestroyed();
    }
}
