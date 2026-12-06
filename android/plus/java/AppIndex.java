package io.freemytv.plus;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.media.tv.TvContract;
import android.media.tv.TvInputInfo;
import android.media.tv.TvInputManager;
import android.net.Uri;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

final class AppIndex {
    static final String VOKINO = "io.freemytv.plus.vokino";
    private final android.content.Context activity;
    AppIndex(android.content.Context activity) { this.activity = activity; }

    static String service(String id, String title) {
        String text = (id + " " + title).toLowerCase(Locale.ROOT);
        if (text.contains("kinopoisk") || text.contains("кинопоиск")) return "kinopoisk";
        if (id.startsWith("ru.ivi.") || title.equalsIgnoreCase("Иви") || title.equalsIgnoreCase("ivi")) return "ivi";
        if (text.contains("smarttube") || id.startsWith("com.teamsmart.") || text.contains("youtube")) return "youtube";
        if (text.contains("emby")) return "emby";
        if (text.contains("vokino") || text.contains("вокино")) return "vokino";
        return "";
    }

    JSONArray apps() {
        JSONArray result = new JSONArray();
        try {
            result.put(new JSONObject().put("id", VOKINO).put("title", "VoKino+").put("service", "vokino").put("icon", "vokino/icon.png").put("color", "#7154b5"));
            PackageManager pm = activity.getPackageManager();
            Map<String, ResolveInfo> list = new LinkedHashMap<>();
            for (String category : new String[]{Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER}) {
                for (ResolveInfo info : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(category), 0)) {
                    if (info.activityInfo != null && info.activityInfo.enabled && !info.activityInfo.packageName.equals(activity.getPackageName())) list.put(info.activityInfo.packageName, info);
                }
            }
            for (Map.Entry<String, ResolveInfo> row : list.entrySet()) {
                String id = row.getKey(), title = row.getValue().loadLabel(pm).toString();
                result.put(new JSONObject().put("id", id).put("title", title).put("service", service(id, title))
                    .put("preferred", id.startsWith("com.teamsmart.") || title.toLowerCase(Locale.ROOT).contains("smarttube"))
                    .put("icon", "https://home.fmtv.local/icon/" + Uri.encode(id) + ".png").put("color", "#303444"));
            }
        } catch (Exception ignored) {}
        return result;
    }

    byte[] icon(String id) {
        try {
            Drawable source = activity.getPackageManager().getApplicationIcon(id);
            Bitmap image = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888);
            source.setBounds(0, 0, 256, 256); source.draw(new Canvas(image));
            ByteArrayOutputStream data = new ByteArrayOutputStream(); image.compress(Bitmap.CompressFormat.PNG, 100, data); image.recycle();
            return data.toByteArray();
        } catch (Exception ignored) { return new byte[0]; }
    }

    JSONArray inputs() {
        JSONArray result = new JSONArray();
        try {
            if (activity.getPackageManager().resolveActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("content://android.media.tv/channel")), PackageManager.MATCH_DEFAULT_ONLY) != null)
                result.put(new JSONObject().put("id", "input:live").put("key", "live").put("label", "Телеканалы").put("symbol", "live_tv").put("connected", true));
            TvInputManager manager = (TvInputManager) activity.getSystemService(Activity.TV_INPUT_SERVICE);
            if (manager != null) for (TvInputInfo input : manager.getTvInputList()) {
                if (!input.isPassthroughInput()) continue;
                result.put(new JSONObject().put("id", "input:" + input.getId()).put("key", input.getId())
                    .put("label", input.loadLabel(activity)).put("symbol", "hdmi").put("connected", manager.getInputState(input.getId()) != TvInputManager.INPUT_STATE_DISCONNECTED));
            }
        } catch (Exception ignored) {}
        return result;
    }

    boolean launch(JSONObject request) {
        try {
            String id = request.optString("id"), film = request.optString("film");
            if (id.equals(VOKINO)) {
                Intent intent = new Intent(activity, VoKinoActivity.class);
                if (film.matches("[a-f0-9]{24}")) intent.putExtra("film", film);
                activity.startActivity(intent); return true;
            }
            if (id.startsWith("input:")) return input(id.substring(6));
            JSONObject app = null; JSONArray installed = apps();
            for (int i = 0; i < installed.length(); i++) if (id.equals(installed.getJSONObject(i).optString("id"))) app = installed.getJSONObject(i);
            if (app == null) return false;
            String service = request.optString("service");
            if (!service.isEmpty()) {
                if (!service.equals(app.optString("service")) || !film.matches("[1-9][0-9]{0,9}")) return false;
                String link;
                if (service.equals("kinopoisk")) {
                    String hd = request.optString("hdId");
                    link = hd.matches("[a-f0-9]{32}") ? "kpatv://film/" + hd : "https://www.kinopoisk.ru/film/" + film + "/";
                } else if (service.equals("ivi")) link = "https://www.ivi.ru/watch/" + film;
                else return false;
                Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(link)).setPackage(id).addCategory(Intent.CATEGORY_BROWSABLE);
                activity.startActivity(view); return true;
            }
            Intent intent = activity.getPackageManager().getLeanbackLaunchIntentForPackage(id);
            if (intent == null) intent = activity.getPackageManager().getLaunchIntentForPackage(id);
            if (intent == null) return false;
            intent.setFlags(0); activity.startActivity(intent); return true;
        } catch (Exception ignored) { return false; }
    }

    private boolean input(String id) {
        try {
            if (id.equals("live")) {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("content://android.media.tv/channel"));
                activity.startActivity(intent); return true;
            }
            TvInputManager manager = (TvInputManager) activity.getSystemService(Activity.TV_INPUT_SERVICE);
            if (manager == null || manager.getTvInputInfo(id) == null || !manager.getTvInputInfo(id).isPassthroughInput()) return false;
            try { activity.startActivity(new Intent(Intent.ACTION_VIEW, TvContract.buildChannelUriForPassthroughInput(id))); return true; }
            catch (Exception genericUnavailable) {
                // MIUI TV's public passthrough intent can be absent; match the known HDMI port label.
                String label = String.valueOf(manager.getTvInputInfo(id).loadLabel(activity));
                java.util.regex.Matcher port = java.util.regex.Pattern.compile("(?i)HDMI\\s*([1-3])").matcher(label);
                if (!android.os.Build.MANUFACTURER.toLowerCase(Locale.ROOT).contains("xiaomi") || !port.find()) return false;
                Intent miui = new Intent("com.xiaomi.mitv.tvplayer.EXTSRC_PLAY").setComponent(new android.content.ComponentName("com.xiaomi.mitv.tvplayer", "com.xiaomi.mitv.tvplayer.ExternalSourceActivity"));
                miui.putExtra("input", 22 + Integer.parseInt(port.group(1))); activity.startActivity(miui); return true;
            }
        } catch (Exception ignored) { return false; }
    }
}
