package io.freemytv.plus;

public final class NetworkPolicyTest {
    private static int checks;
    private static void check(boolean value) { checks++; if (!value) throw new AssertionError("Policy check " + checks); }
    public static void main(String[] args) {
        check(NetworkPolicy.allows("https://api.vokino.pro/v2/timeline/?token=FAKE"));
        check(NetworkPolicy.allows("https://kinopoiskapiunofficial.tech/api/v2.2/films/1"));
        check(NetworkPolicy.allows("http://192.168.2.59:8123/api/webhook/abcdefghijklmnopqrstuvwxyz123456"));
        check(NetworkPolicy.allows("http://homeassistant.local:8765/myshows/movies?login=fixture"));
        check(!NetworkPolicy.allows("https://api.vokino.pro.evil.test/v2/"));
        check(!NetworkPolicy.allows("http://api.vokino.pro/v2/"));
        check(!NetworkPolicy.allows("https://user:password@api.vokino.pro/v2/"));
        check(!NetworkPolicy.allows("https://api.vokino.pro/v2/#fragment"));
        check(!NetworkPolicy.allows("http://169.254.169.254/latest/meta-data/"));
        check(!NetworkPolicy.allows("http://192.168.2.59:8123/api/services/lock/unlock"));
        check(!NetworkPolicy.allows("file:///data/data/io.freemytv.plus/shared_prefs/"));
        check(NetworkPolicy.allows("https://api.trakt.tv/oauth/device/code"));
        check(NetworkPolicy.allows("https://api.tvmaze.com/schedule"));
        check(NetworkPolicy.allows("https://api.ratingposterdb.com/test-key/imdb/tt0133093.jpg"));
        check(!NetworkPolicy.allows("https://api.trakt.tv.evil.test/oauth/device/code"));
        check(!NetworkPolicy.localHost("192.168.999.1"));
        check(!NetworkPolicy.localHost("127.0.0.1"));
        check(!NetworkPolicy.localHost("192.168.001.1"));
        check(NetworkPolicy.session("https://api.vokino.pro/v2", "FAKE_SESSION_TOKEN"));
        check(!NetworkPolicy.session("https://other.test/v2", "FAKE_SESSION_TOKEN"));
        check(!NetworkPolicy.session("https://api.vokino.pro/v2", "bad\nsecret"));
        System.out.println("Android Plus native policy: " + checks + " checks passed.");
    }
}
