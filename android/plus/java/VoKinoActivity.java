package io.freemytv.plus;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import org.json.JSONObject;

/** Provider WebView has a different origin and a write-only bridge, never home credentials. */
public final class VoKinoActivity extends Activity {
    private WebView web;
    private SessionStore sessions;
    private View video;
    private WebChromeClient.CustomViewCallback videoCallback;
    private String providerAgent;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state); sessions = new SessionStore(this);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
        web = new WebView(this); LocalWeb.configure(web, true);
        providerAgent = web.getSettings().getUserAgentString();
        web.addJavascriptInterface(new Publisher(), "FmtvSession");
        web.setWebViewClient(new LocalWeb(this, true, null, () -> openCard()));
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage message) { return true; }
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if (video != null) { callback.onCustomViewHidden(); return; }
                video = view; videoCallback = callback;
                addContentView(view, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                web.setVisibility(View.GONE);
            }
            @Override public void onHideCustomView() { closeVideo(); }
        });
        setContentView(web); web.loadUrl(LocalWeb.VOKINO + "index.html"); web.requestFocus();
    }
    private void openCard() {
        String film = getIntent().getStringExtra("film");
        if (film == null || !film.matches("[a-f0-9]{24}")) film = "";
        web.evaluateJavascript("window.AndroidVoKino&&AndroidVoKino.open(" + JSONObject.quote(film) + ");", null);
    }
    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); setIntent(intent); openCard(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onPause() { if (web != null) { web.evaluateJavascript("window.AndroidVoKino&&AndroidVoKino.publish();", null); web.onPause(); } super.onPause(); }
    private void closeVideo() { if (video != null) { ((ViewGroup) video.getParent()).removeView(video); video = null; web.setVisibility(View.VISIBLE); if (videoCallback != null) videoCallback.onCustomViewHidden(); videoCallback = null; } }
    @Override public void onBackPressed() { if (video != null) closeVideo(); else web.evaluateJavascript("window.AndroidVoKino&&AndroidVoKino.back();", null); }
    @Override public boolean onKeyLongPress(int code, KeyEvent event) { if (code == KeyEvent.KEYCODE_BACK) { finish(); return true; } return super.onKeyLongPress(code, event); }
    @Override protected void onDestroy() { if (web != null) { web.removeJavascriptInterface("FmtvSession"); web.destroy(); } super.onDestroy(); }
    private final class Publisher {
        @JavascriptInterface public boolean publish(String packet) { return sessions.publish(packet); }
        @JavascriptInterface public String bootstrap(String domain) {
            if (domain == null || !domain.matches("vokino\\.(co|pro|org|tv)")) return "{}";
            java.net.HttpURLConnection connection = null;
            try {
                // This is the provider's documented public HTTP bootstrap, also used by its TV widget.
                connection = (java.net.HttpURLConnection) new java.net.URL("http://web." + domain + "/js/loader.js").openConnection();
                connection.setInstanceFollowRedirects(false); connection.setConnectTimeout(5000); connection.setReadTimeout(8000);
                connection.setRequestProperty("User-Agent", providerAgent);
                connection.setRequestProperty("Accept", "application/javascript,*/*");
                connection.setUseCaches(false);
                if (connection.getResponseCode() != 200) return BuildInfo.DEBUG ? new JSONObject().put("status", connection.getResponseCode()).toString() : "{}";
                java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream();
                try (java.io.InputStream input = connection.getInputStream()) {
                    byte[] buffer = new byte[4096]; int count;
                    while ((count = input.read(buffer)) != -1) { if (bytes.size() + count > 32768) return "{}"; bytes.write(buffer, 0, count); }
                }
                String source = new String(bytes.toByteArray(), java.nio.charset.StandardCharsets.UTF_8);
                if (source.trim().startsWith("<")) return "{}";
                return new JSONObject().put("source", source).toString();
            } catch (Exception error) { try { return BuildInfo.DEBUG ? new JSONObject().put("error", error.getClass().getSimpleName()).toString() : "{}"; } catch (Exception ignored) { return "{}"; } }
            finally { if (connection != null) connection.disconnect(); }
        }
    }
}
