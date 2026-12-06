package io.freemytv.plus;

import java.net.URI;

/** The installer accepts only the official stable release, never a caller-supplied APK URL. */
final class SmartTubePolicy {
    static final String PACKAGE = "org.smarttube.stable";
    static final String API = "https://api.github.com/repos/yuliskov/SmartTube/releases/tags/latest";
    static final String CERTIFICATE = "109735aa24fe85e2e1623ebb3b1ecc4bf4263f4c6374e4411d646bfa2eda482a";
    static final long MAX_APK = 128L * 1024 * 1024;

    static String asset(String[] abis) {
        for (String abi : abis) if (abi.equals("arm64-v8a") || abi.equals("armeabi-v7a") || abi.equals("x86"))
            return "smarttube_stable_" + abi + ".apk";
        return "";
    }
    static boolean size(long size) { return size >= 1024 * 1024 && size <= MAX_APK; }
    static String hash(String digest) {
        return digest != null && digest.matches("sha256:[a-f0-9]{64}") ? digest.substring(7) : "";
    }
    static boolean location(String value) {
        try {
            URI uri = new URI(value);
            if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getRawUserInfo() != null || uri.getRawFragment() != null ||
                uri.getPort() != -1 && uri.getPort() != 443) return false;
            String host = uri.getHost(), path = uri.getRawPath();
            if (host.equals("api.github.com")) return value.equals(API);
            if (host.equals("github.com")) return uri.getRawQuery() == null &&
                path.matches("/yuliskov/SmartTube/releases/download/latest/smarttube_stable_(arm64-v8a|armeabi-v7a|x86)\\.apk");
            return (host.equals("release-assets.githubusercontent.com") || host.equals("objects.githubusercontent.com")) &&
                path.startsWith("/github-production-release-asset/");
        } catch (Exception ignored) { return false; }
    }
}
