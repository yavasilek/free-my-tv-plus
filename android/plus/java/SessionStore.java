package io.freemytv.plus;

import android.content.Context;
import org.json.JSONObject;

final class SessionStore {
    private final android.content.SharedPreferences prefs;
    SessionStore(Context context) { prefs = context.getSharedPreferences("vokino-session", Context.MODE_PRIVATE); }
    String read() { return prefs.getString("session", "{}"); }
    synchronized boolean publish(String packet) {
        try {
            if (packet == null || packet.length() > 16384) return false;
            JSONObject source = new JSONObject(packet), clean = new JSONObject();
            String state = source.optString("state");
            if (state.equals("signed-out")) clean.put("state", "signed-out");
            else {
                String base = source.optString("base"), token = source.optString("token");
                if (!state.equals("connected") || !NetworkPolicy.session(base, token)) return false;
                clean.put("state", state).put("base", base).put("token", token);
            }
            return prefs.edit().putString("session", clean.toString()).commit();
        } catch (Exception ignored) { return false; }
    }
}
