package io.freemytv.plus;

import android.service.dreams.DreamService;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.view.KeyEvent;
import org.json.JSONObject;
import java.util.TimeZone;

/** The same weather/photo/room overlay also works as an Android system screensaver. */
public final class PlusDream extends DreamService {
    private WebView web;
    private CatalogNetwork network;
    private AppIndex apps;
    private volatile boolean closed;
    @Override public void onAttachedToWindow() {
        super.onAttachedToWindow(); setInteractive(true); setFullscreen(true); setScreenBright(false);
        apps = new AppIndex(this);
        web = new WebView(this); LocalWeb.configure(web, false);
        network = new CatalogNetwork((id, data) -> { if (!closed) web.post(() -> { if (!closed) web.evaluateJavascript("window.AndroidPlus&&AndroidPlus.complete(" + JSONObject.quote(id) + "," + data + ");", null); }); });
        web.addJavascriptInterface(new DreamBridge(), "FmtvAndroid");
        web.setWebViewClient(new LocalWeb(this, false, apps, () -> web.evaluateJavascript("window.AndroidPlus&&AndroidPlus.dream();", null)));
        setContentView(web); web.loadUrl(LocalWeb.HOME + "index.html?dream=1");
    }
    @Override public void onDetachedFromWindow() { closed = true; if (network != null) network.close(); if (web != null) { web.removeJavascriptInterface("FmtvAndroid"); web.destroy(); } super.onDetachedFromWindow(); }
    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getAction() == KeyEvent.ACTION_DOWN) {
            if (event.getKeyCode() == KeyEvent.KEYCODE_DPAD_CENTER || event.getKeyCode() == KeyEvent.KEYCODE_ENTER) {
                web.evaluateJavascript("window.FreeMyTV&&FreeMyTV.saverRequest()", value -> {
                    try {
                        if (value != null && !value.equals("null")) {
                            JSONObject request = new JSONObject(value);
                            if (request.optString("id").length() <= 160) startActivity(new android.content.Intent(PlusDream.this, HomeActivity.class).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("launch-request", request.toString()));
                        }
                    } catch (Exception ignored) {}
                    finish();
                });
            } else finish();
        }
        return true;
    }
    private final class DreamBridge {
        @JavascriptInterface public String call(String action, String json) {
            try {
                if (action.equals("apps")) return apps.apps().toString();
                if (action.equals("inputs")) return "[]";
                if (action.equals("session")) return new SessionStore(PlusDream.this).read();
                if (action.equals("about")) return new JSONObject().put("zone", TimeZone.getDefault().getID()).toString();
                if (action.equals("cancel")) network.cancel(new JSONObject(json).optString("id"));
                if (action.equals("launch")) {
                    android.content.Intent intent = new android.content.Intent(PlusDream.this, HomeActivity.class).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("launch-request", json);
                    startActivity(intent);
                    return "{\"ok\":true}";
                }
            } catch (Exception ignored) {}
            return "{}";
        }
        @JavascriptInterface public void request(String id, String url, String options) { network.request(id, url, options); }
    }
}
