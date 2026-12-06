package io.freemytv.plus;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

final class SmartTubeInstaller {
    private final Activity activity;
    private final SharedPreferences state;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancelled = new AtomicBoolean();
    private volatile HttpURLConnection connection;
    private volatile boolean closed, busy, foreground;
    private AlertDialog progress;
    private TextView status;
    private ProgressBar bar;

    SmartTubeInstaller(Activity activity) { this.activity = activity; state = activity.getSharedPreferences("smarttube-install", 0); }
    private PackageInfo installed() {
        try { return activity.getPackageManager().getPackageInfo(SmartTubePolicy.PACKAGE, 0); } catch (Exception ignored) { return null; }
    }
    private static long version(PackageInfo info) { return info == null ? -1 : Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode; }
    private void ui(Runnable task) { activity.runOnUiThread(() -> { if (!closed && !activity.isFinishing()) task.run(); }); }
    private void message(String text) { if (foreground) new AlertDialog.Builder(activity).setTitle("SmartTube").setMessage(text).setPositiveButton("OK", null).show(); }
    boolean busy() { return busy; }
    void pause() { foreground = false; if (busy) cancel(); }

    void open() {
        if (busy) { if (progress != null) progress.show(); return; }
        PackageInfo current = installed();
        AlertDialog.Builder dialog = new AlertDialog.Builder(activity).setTitle("SmartTube").setMessage(current == null ?
            "Скачать стабильную версию с официального GitHub и установить? Android попросит разрешение и подтверждение установки." :
            "Установлена версия " + current.versionName + ". Можно открыть её или проверить стабильное обновление с официального GitHub.")
            .setPositiveButton(current == null ? "Скачать и установить" : "Проверить обновление", (d, w) -> download()).setNegativeButton("Отмена", null);
        if (current != null) dialog.setNeutralButton("Открыть", (d, w) -> {
            Intent launch = activity.getPackageManager().getLeanbackLaunchIntentForPackage(SmartTubePolicy.PACKAGE);
            if (launch == null) launch = activity.getPackageManager().getLaunchIntentForPackage(SmartTubePolicy.PACKAGE);
            try { if (launch == null) throw new IllegalStateException(); activity.startActivity(launch); } catch (Exception e) { message("Не удалось открыть SmartTube."); }
        });
        dialog.show();
    }
    private void cancel() { cancelled.set(true); HttpURLConnection c = connection; if (c != null) c.disconnect(); }
    void close() { closed = true; cancel(); worker.shutdownNow(); if (progress != null) progress.dismiss(); }
    private static final class Failure extends Exception { Failure(String text) { super(text); } }
    private void download() {
        if (busy) return;
        if (SmartTubePolicy.asset(Build.SUPPORTED_ABIS).isEmpty()) { message("У официальной стабильной версии нет APK для процессора этого устройства."); return; }
        busy = true; cancelled.set(false);
        LinearLayout box = new LinearLayout(activity); box.setOrientation(LinearLayout.VERTICAL); box.setPadding(36, 24, 36, 16);
        status = new TextView(activity); status.setTextSize(22); status.setText("Проверяем официальный выпуск…"); box.addView(status);
        bar = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal); bar.setMax(100); bar.setIndeterminate(true); box.addView(bar);
        progress = new AlertDialog.Builder(activity).setTitle("Установка SmartTube").setView(box).setNegativeButton("Отмена", (d, w) -> cancel()).create();
        progress.setOnCancelListener(d -> cancel()); progress.show();
        worker.execute(() -> {
            File file = ApkProvider.apk(activity), part = new File(file.getParentFile(), "download.part");
            try {
                JSONObject release = metadata(); JSONArray assets = release.getJSONArray("assets"); JSONObject selected = null;
                String name = SmartTubePolicy.asset(Build.SUPPORTED_ABIS);
                for (int i = 0; i < assets.length(); i++) if (name.equals(assets.getJSONObject(i).optString("name"))) selected = assets.getJSONObject(i);
                if (selected == null) throw new Failure("В официальном выпуске нет подходящего APK. Попробуйте позже.");
                long size = selected.getLong("size"); String hash = SmartTubePolicy.hash(selected.optString("digest"));
                String url = selected.getString("browser_download_url");
                if (!SmartTubePolicy.size(size) || hash.isEmpty() || !SmartTubePolicy.location(url) || !url.endsWith("/" + name)) throw new Failure("Не удалось проверить сведения официального APK.");
                if (!file.getParentFile().isDirectory() && !file.getParentFile().mkdirs()) throw new Failure("Не удалось создать папку загрузки.");
                HttpURLConnection response = connect(url); long count = 0, last = 0;
                try (InputStream input = response.getInputStream(); FileOutputStream output = new FileOutputStream(part)) {
                    byte[] buffer = new byte[65536]; int length;
                    while ((length = input.read(buffer)) != -1) {
                        if (cancelled.get()) throw new Exception(); count += length;
                        if (count > size || count > SmartTubePolicy.MAX_APK) throw new Failure("Размер APK не соответствует официальному выпуску.");
                        output.write(buffer, 0, length);
                        long now = android.os.SystemClock.elapsedRealtime();
                        if (now - last > 200) { last = now; int percent = (int) (count * 100 / size); ui(() -> { bar.setIndeterminate(false); bar.setProgress(percent); status.setText("Скачиваем SmartTube: " + percent + "%"); }); }
                    }
                } finally { response.disconnect(); connection = null; }
                if (count != size || !hash.equals(digest(part))) throw new Failure("Контрольная сумма APK не совпала. Выпуск мог обновиться — повторите загрузку.");
                PackageInfo info = verify(part);
                if (cancelled.get()) throw new Exception();
                if (version(installed()) >= version(info)) { ui(() -> message("У вас уже установлена актуальная стабильная версия SmartTube.")); return; }
                if (file.exists() && !file.delete() || !part.renameTo(file)) throw new Failure("Не удалось сохранить APK.");
                state.edit().putString("digest", hash).putLong("version", version(info)).apply();
                ui(this::install);
            } catch (Exception error) {
                if (BuildInfo.DEBUG) android.util.Log.w("FMTVSmartTube", error.getClass().getSimpleName() + ": " + String.valueOf(error.getMessage()).replaceAll("https?://\\S+", "[download]"));
                if (!cancelled.get()) ui(() -> message(error instanceof Failure ? error.getMessage() : "Не удалось скачать SmartTube. Проверьте сеть и свободное место на телевизоре."));
            } finally {
                HttpURLConnection c = connection; if (c != null) c.disconnect(); connection = null;
                part.delete();
                ui(() -> { busy = false; if (progress != null) { progress.dismiss(); progress = null; } });
            }
        });
    }
    private HttpURLConnection connect(String address) throws Exception {
        for (int i = 0; i < 5; i++) {
            if (cancelled.get() || !SmartTubePolicy.location(address)) throw new Failure("Недопустимый адрес загрузки SmartTube.");
            HttpURLConnection c = (HttpURLConnection) new URL(address).openConnection(); connection = c;
            c.setInstanceFollowRedirects(false); c.setConnectTimeout(10000); c.setReadTimeout(20000);
            c.setRequestProperty("User-Agent", "FreeMyTVPlus-SmartTube-Installer"); c.setRequestProperty("Accept", "application/vnd.github+json, application/octet-stream");
            int status = c.getResponseCode();
            if (status == 200) return c;
            String next = c.getHeaderField("Location"); c.disconnect();
            if (status >= 300 && status <= 399 && next != null) address = new URL(new URL(address), next).toString();
            else throw new Failure(status == 403 || status == 429 ? "GitHub временно ограничил запросы. Повторите позже." : "GitHub не отвечает. Повторите загрузку позже.");
        }
        throw new Failure("Слишком много перенаправлений при загрузке.");
    }
    private JSONObject metadata() throws Exception {
        HttpURLConnection c = connect(SmartTubePolicy.API);
        try (InputStream input = c.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192]; int length;
            while ((length = input.read(buffer)) != -1) { if (cancelled.get() || bytes.size() + length > 1024 * 1024) throw new Failure("Не удалось прочитать официальный выпуск."); bytes.write(buffer, 0, length); }
            return new JSONObject(bytes.toString("UTF-8"));
        } finally { c.disconnect(); connection = null; }
    }
    private static String hex(byte[] data) { StringBuilder out = new StringBuilder(); for (byte b : data) out.append(String.format(java.util.Locale.ROOT, "%02x", b & 255)); return out.toString(); }
    private static String digest(File file) throws Exception {
        MessageDigest hash = MessageDigest.getInstance("SHA-256");
        try (InputStream input = new FileInputStream(file)) { byte[] buffer = new byte[65536]; int n; while ((n = input.read(buffer)) != -1) hash.update(buffer, 0, n); }
        return hex(hash.digest());
    }
    private PackageInfo verify(File file) throws Exception {
        // Some Android TV 9 frameworks leave signingInfo null for archives unless legacy signatures are also requested.
        int flags = PackageManager.GET_SIGNATURES | (Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : 0);
        PackageInfo info = activity.getPackageManager().getPackageArchiveInfo(file.getPath(), flags);
        if (info == null || !SmartTubePolicy.PACKAGE.equals(info.packageName)) throw new Failure("Загружен неподходящий пакет SmartTube.");
        Signature[] signatures = Build.VERSION.SDK_INT >= 28 && info.signingInfo != null ? info.signingInfo.getApkContentsSigners() : info.signatures;
        if (signatures == null || signatures.length != 1 || !SmartTubePolicy.CERTIFICATE.equals(hex(MessageDigest.getInstance("SHA-256").digest(signatures[0].toByteArray()))))
            throw new Failure("Подпись SmartTube изменилась. Обновите Free My TV Plus; этот APK не будет установлен.");
        return info;
    }
    private void install() {
        if (!foreground || cancelled.get()) return;
        try {
            File file = ApkProvider.apk(activity);
            if (!state.getString("digest", "").equals(digest(file))) throw new Failure("Сохранённый APK повреждён. Повторите загрузку.");
            verify(file);
            if (!activity.getPackageManager().canRequestPackageInstalls()) {
                new AlertDialog.Builder(activity).setTitle("Разрешение Android").setMessage("Разрешите Free My TV Plus установку приложений. Затем вернитесь кнопкой Back — установка продолжится.")
                    .setPositiveButton("Открыть настройки", (d, w) -> { try { state.edit().putString("pending", "permission").apply(); activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + activity.getPackageName()))); } catch (Exception e) { state.edit().remove("pending").apply(); message("Откройте системные настройки: установка неизвестных приложений → Free My TV Plus."); } })
                    .setNegativeButton("Отмена", (d, w) -> state.edit().remove("pending").apply()).setOnCancelListener(d -> state.edit().remove("pending").apply()).show();
                return;
            }
            state.edit().putString("pending", "install").apply();
            Intent intent = new Intent(Intent.ACTION_INSTALL_PACKAGE).setDataAndType(Uri.parse(ApkProvider.URI), ApkProvider.MIME).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.setClipData(android.content.ClipData.newRawUri("SmartTube", Uri.parse(ApkProvider.URI)));
            activity.startActivity(intent);
        } catch (Exception error) { state.edit().remove("pending").apply(); message(error instanceof Failure ? error.getMessage() : "Не удалось открыть системный установщик Android."); }
    }
    void resume() {
        foreground = true;
        String pending = state.getString("pending", "");
        if (pending.isEmpty()) return;
        state.edit().remove("pending").apply();
        if (pending.equals("permission")) { if (activity.getPackageManager().canRequestPackageInstalls()) install(); }
        else if (pending.equals("install") && version(installed()) >= state.getLong("version", Long.MAX_VALUE)) state.edit().putBoolean("add-to-dock", true).apply();
    }
    boolean consumeInstalled() { boolean added = state.getBoolean("add-to-dock", false); if (added) state.edit().remove("add-to-dock").apply(); return added; }
}
