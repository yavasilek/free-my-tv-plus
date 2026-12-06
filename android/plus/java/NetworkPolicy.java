package io.freemytv.plus;

import java.net.URI;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Allowlisted catalogue transport. Credentials cannot follow redirects or arbitrary URLs. */
final class NetworkPolicy {
    private static final Set<String> PUBLIC = new HashSet<>(Arrays.asList(
        "api.vokino.pro", "api.vokino.org", "api.vokino.co", "api.vokino.tv",
        "kinopoiskapiunofficial.tech", "api.myshows.ru", "api.myshows.me", "www.ivi.ru",
        "api.open-meteo.com", "geocoding-api.open-meteo.com", "api.frankfurter.app", "api.frankfurter.dev",
        "api.coingecko.com", "api.coinbase.com", "api.themoviedb.org", "api.tmdb.org", "api.watchmode.com",
        "api.binance.com", "api.binance.us", "data-api.binance.vision",
        "api.trakt.tv", "api.tvmaze.com", "api.ratingposterdb.com"));

    static boolean localHost(String host) {
        if (host == null) return false;
        if (host.matches("(?i)[a-z0-9-]+\\.local")) return true;
        String[] parts = host.split("\\.");
        if (parts.length != 4) return false;
        int[] octets = new int[4];
        try { for (int i = 0; i < 4; i++) { if (!parts[i].matches("0|[1-9][0-9]{0,2}")) return false; octets[i] = Integer.parseInt(parts[i]); if (octets[i] > 255) return false; } }
        catch (RuntimeException e) { return false; }
        return octets[0] == 10 || octets[0] == 192 && octets[1] == 168 || octets[0] == 172 && octets[1] >= 16 && octets[1] <= 31;
    }

    static boolean allows(String url) {
        try {
            if (url == null || url.length() > 16384) return false;
            URI uri = new URI(url);
            if (uri.getRawUserInfo() != null || uri.getRawFragment() != null || uri.getHost() == null) return false;
            String scheme = uri.getScheme(), host = uri.getHost().toLowerCase(java.util.Locale.ROOT);
            String path = uri.getPath();
            if ("https".equals(scheme) && PUBLIC.contains(host) && (uri.getPort() == -1 || uri.getPort() == 443)) return true;
            return ("https".equals(scheme) || "http".equals(scheme)) && localHost(host) &&
                (path.matches("/api/webhook/[a-zA-Z0-9_-]{24,128}") || path.matches("/myshows/(?:[a-z-]+|image/[0-9]+)"));
        } catch (Exception e) { return false; }
    }

    static boolean session(String base, String token) {
        return base != null && base.matches("https://api\\.vokino\\.(pro|co|org|tv)/v2") &&
            token != null && token.matches("[\\x21-\\x7e]{8,8192}");
    }
}
