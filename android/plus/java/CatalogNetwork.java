package io.freemytv.plus;

import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.FutureTask;

/** Four bounded catalogue workers. No logging, redirects, cookie jar or persistent HTTP cache. */
final class CatalogNetwork {
    interface Callback { void result(String id, JSONObject data); }
    private final ExecutorService pool = Executors.newFixedThreadPool(4);
    private final Map<String, Future<?>> work = new ConcurrentHashMap<>();
    private final Map<String, HttpURLConnection> connections = new ConcurrentHashMap<>();
    private final Callback callback;
    CatalogNetwork(Callback callback) { this.callback = callback; }

    void request(String id, String url, String options) {
        if (id == null || !id.matches("[0-9]{1,12}")) return;
        if (work.size() >= 64 || !NetworkPolicy.allows(url) || options.length() > 65536) { fail(id); return; }
        FutureTask<Void> task = new FutureTask<>(() -> {
            HttpURLConnection connection = null;
            try {
                JSONObject opts = new JSONObject(options);
                String method = opts.optString("method", "GET");
                if (!method.equals("GET") && !method.equals("POST")) throw new IllegalArgumentException();
                connection = (HttpURLConnection) new URL(url).openConnection();
                connections.put(id, connection);
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(12000); connection.setReadTimeout(20000);
                connection.setUseCaches(false); connection.setRequestMethod(method);
                connection.setRequestProperty("User-Agent", "FreeMyTVPlus-Android/1.6.0");
                JSONObject headers = opts.optJSONObject("headers");
                if (headers != null) for (Iterator<String> it = headers.keys(); it.hasNext();) {
                    String key = it.next(), value = headers.optString(key);
                    if (!key.matches("(?i)accept|accept-language|content-type|authorization|x-api-key|x-fmtv-key") || value.length() > 2048 || value.indexOf('\n') >= 0 || value.indexOf('\r') >= 0) throw new IllegalArgumentException();
                    if (key.equalsIgnoreCase("authorization") && !NetworkPolicy.localHost(new URL(url).getHost())) throw new IllegalArgumentException();
                    connection.setRequestProperty(key, value);
                }
                if (method.equals("POST")) {
                    byte[] body = opts.optString("body", "").getBytes(StandardCharsets.UTF_8);
                    connection.setDoOutput(true); connection.setFixedLengthStreamingMode(body.length);
                    try (java.io.OutputStream stream = connection.getOutputStream()) { stream.write(body); }
                }
                int code = connection.getResponseCode();
                if (code >= 300 && code < 400) throw new IllegalStateException("Redirect refused");
                InputStream input = code >= 400 ? connection.getErrorStream() : connection.getInputStream();
                ByteArrayOutputStream body = new ByteArrayOutputStream();
                if (input != null) try (InputStream stream = input) {
                    byte[] block = new byte[16384]; int count;
                    while ((count = stream.read(block)) != -1) {
                        if (Thread.currentThread().isInterrupted() || body.size() + count > 8 * 1024 * 1024) throw new IllegalStateException();
                        body.write(block, 0, count);
                    }
                }
                boolean binary = connection.getContentType() != null && connection.getContentType().startsWith("image/");
                JSONObject result = new JSONObject().put("status", code).put("binary", binary).put("body", binary ? android.util.Base64.encodeToString(body.toByteArray(), android.util.Base64.NO_WRAP) : new String(body.toByteArray(), StandardCharsets.UTF_8));
                result.put("headers", new JSONObject().put("Content-Type", connection.getContentType() == null ? "application/json" : connection.getContentType()));
                callback.result(id, result);
            } catch (Exception e) { fail(id); }
            finally { if (connection != null) connection.disconnect(); connections.remove(id); work.remove(id); }
            return null;
        });
        work.put(id, task); pool.execute(task);
    }
    private void fail(String id) { try { callback.result(id, new JSONObject().put("error", true)); } catch (Exception ignored) {} }
    void cancel(String id) {
        Future<?> future = work.remove(id); if (future != null) future.cancel(true);
        HttpURLConnection connection = connections.remove(id); if (connection != null) connection.disconnect();
    }
    void close() { for (String id : work.keySet()) cancel(id); pool.shutdownNow(); }
}
