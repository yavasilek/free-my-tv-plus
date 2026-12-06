package io.freemytv.plus;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.role.RoleManager;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Button;
import org.json.JSONObject;
import java.util.TimeZone;
import java.util.concurrent.Callable;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;

public final class HomeActivity extends Activity {
    private WebView web;
    private CatalogNetwork network;
    private AppIndex apps;
    private SessionStore sessions;
    private SmartTubeInstaller smartTube;
    private volatile boolean closed;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        apps = new AppIndex(this); sessions = new SessionStore(this); smartTube = new SmartTubeInstaller(this);
        try {
            web = new WebView(this); LocalWeb.configure(web, false);
            network = new CatalogNetwork((id, result) -> script("window.AndroidPlus&&AndroidPlus.complete(" + JSONObject.quote(id) + "," + result.toString() + ");"));
            web.addJavascriptInterface(new HomeBridge(), "FmtvAndroid");
            web.setWebViewClient(new LocalWeb(this, false, apps, () -> { script("window.AndroidPlus&&AndroidPlus.resume();"); deferredLaunch(); }));
            setContentView(web); web.loadUrl(LocalWeb.HOME + "index.html"); web.requestFocus();
        } catch (RuntimeException error) {
            TextView help = new TextView(this); help.setTextSize(24); help.setPadding(48, 48, 48, 48);
            help.setText("Не удалось запустить Android System WebView. Обновите его в магазине приложений и откройте Free My TV Plus снова."); setContentView(help);
        }
    }
    private void script(String text) { if (web != null && !closed) web.post(() -> { if (!closed) web.evaluateJavascript(text.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029"), null); }); }
    @Override protected void onResume() { super.onResume(); if (smartTube != null) smartTube.resume(); if (web != null) { web.onResume(); script("window.AndroidPlus&&AndroidPlus.resume();"); } }
    @Override protected void onPause() { if (smartTube != null) smartTube.pause(); if (web != null) { script("window.AndroidPlus&&AndroidPlus.pause&&AndroidPlus.pause();"); web.onPause(); } super.onPause(); }
    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); setIntent(intent); script("window.AndroidPlus&&AndroidPlus.resume();"); deferredLaunch(); }
    private void deferredLaunch() {
        String raw = getIntent().getStringExtra("launch-request");
        getIntent().removeExtra("launch-request");
        if (raw == null || raw.length() > 4096) return;
        try {
            JSONObject request = new JSONObject(raw);
            String id = request.optString("id"), film = request.optString("film");
            if (id.equals(AppIndex.VOKINO) && film.matches("[a-f0-9]{24}")) id = "bridge-vokino:" + film;
            String chosen = JSONObject.quote(id);
            script("setTimeout(function(){if(window.VoKinoSession)VoKinoSession.refresh(function(){TV.launch(" + chosen + ",null,function(){});});},300);");
        } catch (Exception ignored) {}
    }
    @Override public void onBackPressed() { script("window.AndroidPlus&&AndroidPlus.back();"); }
    @Override protected void onDestroy() { closed = true; if (smartTube != null) smartTube.close(); if (network != null) network.close(); if (web != null) { web.removeJavascriptInterface("FmtvAndroid"); web.destroy(); } super.onDestroy(); }

    private boolean ui(Callable<Boolean> task) {
        try { FutureTask<Boolean> pending = new FutureTask<>(task); runOnUiThread(pending); return pending.get(3, TimeUnit.SECONDS); }
        catch (Exception ignored) { return false; }
    }
    private boolean settings(String action) { try { startActivity(new Intent(action)); return true; } catch (Exception ignored) { return false; } }
    private void homeChoice() {
        if (!getPackageManager().hasSystemFeature(android.content.pm.PackageManager.FEATURE_LEANBACK) &&
            ((android.app.UiModeManager) getSystemService(UI_MODE_SERVICE)).getCurrentModeType() != android.content.res.Configuration.UI_MODE_TYPE_TELEVISION) {
            new AlertDialog.Builder(this).setMessage("Выбор главного экрана предназначен для Android TV / Google TV.").setPositiveButton("OK", null).show(); return;
        }
        if (Build.VERSION.SDK_INT >= 29) try {
            RoleManager roles = (RoleManager) getSystemService(ROLE_SERVICE);
            if (roles != null && roles.isRoleAvailable(RoleManager.ROLE_HOME) && !roles.isRoleHeld(RoleManager.ROLE_HOME)) { startActivityForResult(roles.createRequestRoleIntent(RoleManager.ROLE_HOME), 1); return; }
        } catch (Exception ignored) {}
        if (!settings(Settings.ACTION_HOME_SETTINGS)) settings(Settings.ACTION_SETTINGS);
    }

    private void setup(JSONObject values) {
        LinearLayout fields = new LinearLayout(this); fields.setOrientation(LinearLayout.VERTICAL); fields.setPadding(36, 16, 36, 16);
        TextView hint = new TextView(this); hint.setText("Необязательно. Адреса и ключ помощника остаются только на этом телевизоре. Профиль MyShows и ключ Кинопоиска задаются отдельно в настройках оболочки."); fields.addView(hint);
        String[] keys = {"climate", "relay", "helper", "key"};
        String[] names = {"URL вебхука датчиков Home Assistant", "URL вебхука прогресса MyShows", "Адрес помощника MyShows, например http://homeassistant.local:8768/", "Ключ помощника MyShows"};
        EditText[] edits = new EditText[4];
        for (int i = 0; i < edits.length; i++) {
            TextView label = new TextView(this); label.setText(names[i]); fields.addView(label);
            EditText edit = edits[i] = new EditText(this); edit.setSingleLine(true); edit.setText(values.optString(keys[i]));
            edit.setInputType(InputType.TYPE_CLASS_TEXT | (i == 3 ? InputType.TYPE_TEXT_VARIATION_PASSWORD : InputType.TYPE_TEXT_VARIATION_URI)); fields.addView(edit);
        }
        Button home = new Button(this); home.setText("Выбрать главный экран Android TV"); home.setOnClickListener(v -> homeChoice()); fields.addView(home);
        Button saver = new Button(this); saver.setText("Выбрать системную заставку Android"); saver.setOnClickListener(v -> { if (!settings(Settings.ACTION_DREAM_SETTINGS)) settings(Settings.ACTION_SETTINGS); }); fields.addView(saver);
        ScrollView scroll = new ScrollView(this); scroll.addView(fields);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Настройка Free My TV Plus").setView(scroll).setPositiveButton("Сохранить", null).setNegativeButton("Закрыть", null).create();
        dialog.setOnShowListener(event -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            try {
                JSONObject next = new JSONObject(); for (int i = 0; i < keys.length; i++) next.put(keys[i], edits[i].getText().toString().trim());
                web.evaluateJavascript("AndroidSettings.apply(" + next + ")", answer -> {
                    if ("true".equals(answer)) dialog.dismiss(); else new AlertDialog.Builder(this).setMessage("Проверьте локальные адреса вебхуков и ключ помощника (32–128 букв, цифр, _ или -).").setPositiveButton("OK", null).show();
                });
            } catch (Exception ignored) {}
        }));
        dialog.show();
    }

    private final class HomeBridge {
        @JavascriptInterface public String call(String action, String text) {
            try {
                JSONObject value = new JSONObject(text);
                if (action.equals("apps")) return apps.apps().toString();
                if (action.equals("inputs")) return apps.inputs().toString();
                if (action.equals("session")) return sessions.read();
                if (action.equals("smarttubeInstalled")) return new JSONObject().put("installed", smartTube.consumeInstalled()).toString();
                if (action.equals("smarttubeStatus")) return new JSONObject().put("busy", smartTube.busy()).toString();
                if (action.equals("about")) {
                    JSONObject about = new JSONObject().put("model", Build.MANUFACTURER + " " + Build.MODEL).put("system", "Android TV " + Build.VERSION.RELEASE).put("version", "2.1.0").put("zone", TimeZone.getDefault().getID());
                    android.content.pm.PackageInfo engine = WebView.getCurrentWebViewPackage(); if (engine != null) about.put("webview", engine.versionName);
                    return about.toString();
                }
                if (action.equals("cancel")) { network.cancel(value.optString("id")); return "{}"; }
                boolean ok;
                if (action.equals("launch")) ok = ui(() -> apps.launch(value));
                else if (action.equals("smarttube")) ok = ui(() -> { smartTube.open(); return true; });
                else if (action.equals("settings")) ok = ui(() -> settings(Settings.ACTION_SETTINGS));
                else if (action.equals("back")) ok = ui(() -> { moveTaskToBack(true); return true; });
                else if (action.equals("setup")) ok = ui(() -> { setup(value); return true; });
                else if (action.equals("keyboard")) ok = ui(() -> { ((android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(web, android.view.inputmethod.InputMethodManager.SHOW_IMPLICIT); return true; });
                else ok = false;
                return new JSONObject().put("ok", ok).toString();
            } catch (Exception ignored) { return "{\"ok\":false}"; }
        }
        @JavascriptInterface public void request(String id, String url, String options) { network.request(id, url, options); }
    }
}
