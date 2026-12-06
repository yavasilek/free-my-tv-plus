package io.freemytv.plus;

import android.content.Context;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.util.HashMap;
import java.util.Map;

/** HTTPS asset origins keep WebCrypto available and isolate provider storage from the home. */
final class LocalWeb extends WebViewClient {
    static final String HOME = "https://home.fmtv.local/", VOKINO = "https://vokino.fmtv.local/";
    private final Context context;
    private final boolean provider;
    private final AppIndex apps;
    private final Runnable loaded;
    LocalWeb(Context context, boolean provider, AppIndex apps, Runnable loaded) { this.context = context; this.provider = provider; this.apps = apps; this.loaded = loaded; }

    static void configure(WebView web, boolean provider) {
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false); settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false); settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(provider ? WebSettings.MIXED_CONTENT_ALWAYS_ALLOW : WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT); settings.setSupportZoom(false);
        settings.setUseWideViewPort(true); settings.setLoadWithOverviewMode(true); settings.setTextZoom(100);
        web.setBackgroundColor(0xff0b0b0d); web.setFocusable(true); web.setFocusableInTouchMode(true);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        // Fullscreen Android TV ignores adjustResize on some IMEs. Follow the visible frame.
        web.getViewTreeObserver().addOnGlobalLayoutListener(() -> {
            android.graphics.Rect visible = new android.graphics.Rect();
            android.view.View root = web.getRootView(); root.getWindowVisibleDisplayFrame(visible);
            int total = root.getHeight();
            int height = total > 0 && total - visible.bottom > total / 4 ? visible.height() : android.view.ViewGroup.LayoutParams.MATCH_PARENT;
            android.view.ViewGroup.LayoutParams layout = web.getLayoutParams();
            if (layout != null && layout.height != height) { layout.height = height; web.setLayoutParams(layout); }
        });
        WebView.setWebContentsDebuggingEnabled(BuildInfo.DEBUG);
    }

    @Override public boolean shouldOverrideUrlLoading(WebView web, WebResourceRequest request) {
        if (!request.isForMainFrame()) return false;
        Uri url = request.getUrl();
        return !"https".equals(url.getScheme()) || !(provider ? "vokino.fmtv.local" : "home.fmtv.local").equals(url.getHost());
    }

    @Override public WebResourceResponse shouldInterceptRequest(WebView web, WebResourceRequest request) {
        Uri url = request.getUrl();
        if (!(provider ? "vokino.fmtv.local" : "home.fmtv.local").equals(url.getHost())) return null;
        String path = url.getPath();
        if (!"https".equals(url.getScheme()) || path == null || path.contains("..") || path.contains("\\")) return denied();
        try {
            if (path.equals("/")) path = "/index.html";
            java.io.InputStream input;
            String mime;
            if (!provider && path.startsWith("/icon/") && path.endsWith(".png")) {
                String id = path.substring(6, path.length() - 4);
                if (!id.matches("[a-zA-Z0-9._]+") || apps == null) return denied();
                input = new ByteArrayInputStream(apps.icon(id)); mime = "image/png";
            } else {
                input = context.getAssets().open((provider ? "vokino/" : "") + path.substring(1));
                String ext = path.substring(path.lastIndexOf('.') + 1);
                mime = ext.equals("js") ? "application/javascript" : MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                if (mime == null) mime = "application/octet-stream";
            }
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store"); headers.put("X-Content-Type-Options", "nosniff");
            if (!provider) headers.put("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' https: http: data: blob:; font-src 'self'; connect-src 'self'; frame-src 'none'; object-src 'none'");
            return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, input);
        } catch (Exception ignored) { return denied(); }
    }
    private WebResourceResponse denied() { return new WebResourceResponse("text/plain", "UTF-8", 404, "Not found", new HashMap<>(), new ByteArrayInputStream(new byte[0])); }
    @Override public void onPageFinished(WebView web, String url) { if (loaded != null) loaded.run(); }
}
