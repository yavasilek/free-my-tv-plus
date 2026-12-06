"""Build tiny fake cinema apps for native intent/back-stack tests; never release these APKs."""
from pathlib import Path
import os
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[3]
sdk = Path(os.environ['ANDROID_HOME'])
java = Path(os.environ['JAVA_HOME']) / 'bin'
ext = '.exe' if os.name == 'nt' else ''
bt = max((sdk / 'build-tools').iterdir(), key=lambda p: tuple(int(x) for x in p.name.split('.')))
jar = max((sdk / 'platforms').glob('android-*'), key=lambda p: tuple(int(x) for x in p.name.split('-')[1].split('.'))) / 'android.jar'
out = ROOT / 'out/android-plus/fixtures'
out.mkdir(parents=True, exist_ok=True)
def run(args): subprocess.run([str(x) for x in args], check=True)
source = out / 'FixtureActivity.java'
source.write_text('''package io.fmtv.fixture;
public final class FixtureActivity extends android.app.Activity {
 public void onCreate(android.os.Bundle b){super.onCreate(b);show();}
 public void onNewIntent(android.content.Intent i){super.onNewIntent(i);setIntent(i);show();}
 private void show(){android.widget.TextView v=new android.widget.TextView(this);v.setTextSize(32);v.setText("FIXTURE " + getPackageName() + "\\n" + String.valueOf(getIntent().getData()));setContentView(v);}
}''', encoding='utf-8')
classes = out / 'classes'; classes.mkdir(exist_ok=True)
run([java / ('javac' + ext), '-source', '8', '-target', '8', '-classpath', jar, '-d', classes, source])
run([java / ('java' + ext), '-cp', bt / 'lib/d8.jar', 'com.android.tools.r8.D8', '--min-api', '26', '--lib', jar, '--output', out] + list(classes.rglob('*.class')))
for package, label, data in [
    ('ru.kinopoisk.tv', 'Кинопоиск', '<data android:scheme="kpatv" android:host="film"/>'),
    ('ru.ivi.client', 'Иви', '<data android:scheme="https" android:host="www.ivi.ru"/>'),
    ('com.teamsmart.videomanager.tv', 'SmartTube', '')]:
    deep = '<intent-filter><action android:name="android.intent.action.VIEW"/><category android:name="android.intent.category.DEFAULT"/><category android:name="android.intent.category.BROWSABLE"/>' + data + '</intent-filter>' if data else ''
    manifest = out / (package + '.xml')
    manifest.write_text('''<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="''' + package + '''" android:versionCode="1" android:versionName="test"><application android:label="''' + label + '''" android:theme="@android:style/Theme.Material.NoActionBar"><activity android:name="io.fmtv.fixture.FixtureActivity" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LEANBACK_LAUNCHER"/></intent-filter>''' + deep + '</activity></application></manifest>', encoding='utf-8')
    base = out / (package + '-unsigned.apk')
    run([bt / ('aapt2' + ext), 'link', '-o', base, '-I', jar, '--manifest', manifest, '--min-sdk-version', '26', '--target-sdk-version', '33'])
    with zipfile.ZipFile(base, 'a') as archive: archive.write(out / 'classes.dex', 'classes.dex')
    aligned = out / (package + '-aligned.apk')
    run([bt / ('zipalign' + ext), '-f', '4', base, aligned])
    run([java / ('java' + ext), '-jar', bt / 'lib/apksigner.jar', 'sign', '--ks', ROOT / 'out/android-plus/debug/debug.keystore', '--ks-pass', 'pass:android', '--key-pass', 'pass:android', '--out', out / (package + '.apk'), aligned])
print('Built three fake cinema packages for emulator tests only.')
