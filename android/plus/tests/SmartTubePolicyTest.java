package io.freemytv.plus;

public final class SmartTubePolicyTest {
    private static int checks;
    private static void check(boolean value) { checks++; if (!value) throw new AssertionError("SmartTube policy check " + checks); }
    public static void main(String[] args) {
        check(SmartTubePolicy.asset(new String[]{"arm64-v8a", "armeabi-v7a"}).equals("smarttube_stable_arm64-v8a.apk"));
        check(SmartTubePolicy.asset(new String[]{"armeabi-v7a", "armeabi"}).equals("smarttube_stable_armeabi-v7a.apk"));
        check(SmartTubePolicy.asset(new String[]{"x86_64", "x86"}).equals("smarttube_stable_x86.apk"));
        check(SmartTubePolicy.asset(new String[]{"mips"}).isEmpty());
        check(SmartTubePolicy.location(SmartTubePolicy.API));
        check(SmartTubePolicy.location("https://github.com/yuliskov/SmartTube/releases/download/latest/smarttube_stable_x86.apk"));
        check(SmartTubePolicy.location("https://release-assets.githubusercontent.com/github-production-release-asset/1/apk?signature=example"));
        check(!SmartTubePolicy.location("https://github.com/other/SmartTube/releases/download/latest/smarttube_stable_x86.apk"));
        check(!SmartTubePolicy.location("https://github.com/yuliskov/SmartTube/releases/download/latest/smarttube_beta_x86.apk"));
        check(!SmartTubePolicy.location("https://github.com/yuliskov/SmartTube/releases/download/latest/smarttube_stable_x86.apk?redirect=1"));
        check(!SmartTubePolicy.location("http://github.com/yuliskov/SmartTube/releases/download/latest/smarttube_stable_x86.apk"));
        check(!SmartTubePolicy.location("https://github.com.evil.test/yuliskov/SmartTube/releases/download/latest/smarttube_stable_x86.apk"));
        check(!SmartTubePolicy.location("https://user@release-assets.githubusercontent.com/github-production-release-asset/1/apk"));
        check(!SmartTubePolicy.location("https://release-assets.githubusercontent.com:444/github-production-release-asset/1/apk"));
        check(!SmartTubePolicy.location("file:///sdcard/smarttube.apk"));
        check(!SmartTubePolicy.location("http://192.168.1.1/smarttube.apk"));
        check(!SmartTubePolicy.location("https://objects.githubusercontent.com/arbitrary/path"));
        check(SmartTubePolicy.hash("sha256:" + SmartTubePolicy.CERTIFICATE).equals(SmartTubePolicy.CERTIFICATE));
        check(SmartTubePolicy.hash("sha1:incorrect").isEmpty());
        check(SmartTubePolicy.size(28 * 1024 * 1024));
        check(!SmartTubePolicy.size(-1)); check(!SmartTubePolicy.size(1024)); check(!SmartTubePolicy.size(SmartTubePolicy.MAX_APK + 1));
        System.out.println("SmartTube policy: " + checks + " checks passed.");
    }
}
