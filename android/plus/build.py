"""Build the standalone Android TV Plus APK using the Android SDK and a JDK, without Gradle.

--debug creates a locally signed test APK. --release requires FMTV_PLUS_KEYSTORE and
FMTV_PLUS_KEYSTORE_PASS. Never bundle personal config.properties or signing material.
"""
from pathlib import Path
import argparse
import importlib.util
import os
import re
import shutil
import subprocess
import sys
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
sys.path.insert(0, str(ROOT / 'tizen'))
import webapp
from plus.overlay import apply, replace_once


def assets():
    config = dict(webapp.GENERIC)
    config.update({'language': 'ru', 'temperature': 'C', 'showCrypto': False})
    files = webapp.files(config, 'android/plus/build.py')
    files['config.xml'] = (ROOT / 'tizen/config.xml').read_bytes()
    files = apply(files)
    files['LICENSE.txt'] = (ROOT / 'LICENSE').read_bytes()
    for name in ('config.xml', 'autostart.js', 'vokino-session-broker.js', 'vokino-session-protocol.js'):
        files.pop(name, None)
    files['tv.js'] = (HERE / 'web/platform.js').read_bytes()
    files['vokino-session.js'] = (HERE / 'web/session.js').read_bytes()
    index = files['index.html'].decode('utf-8').replace('<html lang="en"', '<html lang="ru"').replace('<title>Free My TV</title>', '<title>Free My TV Plus</title>')
    index = index.replace('<script src="vokino-session-protocol.js"></script>', '')
    files['index.html'] = index.encode('utf-8')
    for name in ('settings.js', 'settings.css'):
        files['android-' + name] = (HERE / 'web' / name).read_bytes()
    index = files['index.html'].decode('utf-8').replace('<script src="home.js"></script>', '<script src="android-settings.js"></script>\n<script src="home.js"></script>')
    index = index.replace('</head>', '<link rel="stylesheet" href="android-settings.css">\n</head>')
    files['index.html'] = index.encode('utf-8')
    home = files['home.js'].decode('utf-8')
    home = replace_once(home, "      {label: tr('Language'),", "      {label: 'SmartTube · установка и обновление', value: '›', step: function (d) { if (d >= 0) FMTVPlatform.call('smarttube'); }},\n      {label: 'Настройка Plus и Home Assistant', value: '›', step: function (d) { if (d >= 0) AndroidSettings.open(); }},\n      {label: tr('Language'),", 'Android setup and installer rows')
    home = replace_once(home, "function sheetOpen() { return ", "function sheetOpen() { return st.zone === 'android-settings' || ", 'Android setup blocks idle saver')
    home = replace_once(home, '      if (!saverOn) return;\n      var p = photos.length', '      if (!saverOn) return;\n      photos = saverPhotos();\n      var p = photos.length', 'Android Dream accepts photos that arrive after startup')
    home = replace_once(home, 'showAmbient: showAmbient, hideAmbient: hideAmbient,', 'showAmbient: showAmbient, hideAmbient: hideAmbient, saverRequest: function () { return saverOn && Prefs.saverWatch() && saverPick && Data.usable(saverPick.app) ? {id: saverPick.app} : null; },', 'Dream opens a photo through the real home activity')
    files['home.js'] = home.encode('utf-8')
    for name in ('index.html', 'icon.png'):
        files['vokino/' + name] = (ROOT / 'tizen/plus/vokino-plus' / name).read_bytes()
    files['vokino/index.html'] = files['vokino/index.html'].replace(b'<script src="$WEBAPIS/webapis/webapis.js"></script>', b'').replace(b'<script src="vokino-session-protocol.js"></script>', b'')
    files['vokino/session.js'] = (HERE / 'web/vokino-session.js').read_bytes()
    files['vokino/loader.js'] = (HERE / 'web/vokino-loader.js').read_bytes()
    return files


def run(args, **kw):
    subprocess.run([str(x) for x in args], check=True, **kw)


def build(release=False, preview=False, output=None):
    out = ROOT / 'out/android-plus' / ('release' if release else 'debug')
    out.mkdir(parents=True, exist_ok=True)
    content = assets()
    asset_dir = out / 'assets'
    if asset_dir.exists():
        if not asset_dir.resolve().is_relative_to(out.resolve()) or asset_dir.resolve().name != 'assets':
            raise SystemExit('Unexpected asset output path')
        shutil.rmtree(asset_dir)
    asset_dir.mkdir(exist_ok=True)
    for name, data in content.items():
        dest = asset_dir / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    if preview:
        print('Android Plus preview: ' + str(asset_dir / 'index.html'))
        return asset_dir
    sdk = Path(os.environ.get('ANDROID_HOME', os.environ.get('ANDROID_SDK_ROOT', str(Path.home() / 'AppData/Local/Android/Sdk'))))
    java = Path(os.environ.get('JAVA_HOME', '')) / 'bin'
    def tool(name):
        value = java / (name + ('.exe' if os.name == 'nt' else ''))
        return str(value) if value.is_file() else name
    def newest(values):
        return max(values, key=lambda p: tuple(int(x) for x in re.findall(r'\d+', p.name)))
    bt = newest((sdk / 'build-tools').iterdir())
    android = newest((sdk / 'platforms').glob('android-*')) / 'android.jar'
    exe = '.exe' if os.name == 'nt' else ''
    res, gen, classes = out / 'res', out / 'gen', out / 'classes'
    for directory in (res, gen, classes):
        if directory.exists():
            if not directory.resolve().is_relative_to(out.resolve()) or directory.resolve().name != directory.name:
                raise SystemExit('Unexpected generated output path')
            shutil.rmtree(directory)
    for directory in (res / 'drawable', gen, classes):
        directory.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ROOT / 'tizen/plus/vokino-plus/icon.png', res / 'drawable/vokino.png')
    # The existing MIT project icon and banner remain recognizable on Android TV.
    for name in ('icon', 'banner'):
        candidates = list((ROOT / 'app/res').glob('drawable*/' + name + '.*'))
        source = next((p for p in candidates if p.suffix == '.png'), candidates[0])
        shutil.copyfile(source, res / 'drawable' / source.name)
    manifest = (HERE / 'AndroidManifest.xml').read_text(encoding='utf-8')
    if not release:
        manifest = manifest.replace('<application ', '<application android:debuggable="true" ')
    (out / 'AndroidManifest.xml').write_text(manifest, encoding='utf-8')
    (gen / 'BuildInfo.java').write_text('package io.freemytv.plus; final class BuildInfo { static final boolean DEBUG = ' + str(not release).lower() + '; }', encoding='utf-8')
    aapt = bt / ('aapt2' + exe)
    run([aapt, 'compile', '--dir', res, '-o', out / 'res.zip'])
    run([aapt, 'link', '-o', out / 'base.apk', '-I', android, '--manifest', out / 'AndroidManifest.xml', '--java', gen,
         out / 'res.zip', '--min-sdk-version', '26', '--target-sdk-version', '35', '-A', asset_dir, '-0', 'ttf'])
    # aapt2 on Windows writes backslashes in nested asset names.
    base = out / 'base.apk'
    with zipfile.ZipFile(base) as archive:
        entries = [(item, archive.read(item)) for item in archive.infolist()]
    with zipfile.ZipFile(base, 'w') as archive:
        for item, data in entries:
            item.filename = item.filename.replace('\\', '/')
            archive.writestr(item, data)
    sources = sorted((HERE / 'java').glob('*.java')) + list(gen.rglob('*.java'))
    sep = ';' if os.name == 'nt' else ':'
    run([tool('javac'), '-nowarn', '-source', '8', '-target', '8', '-bootclasspath', str(android) + sep + str(bt / 'core-lambda-stubs.jar'), '-classpath', android, '-encoding', 'UTF-8', '-d', classes] + sources)
    run([tool('java'), '-Xmx1024M', '-cp', bt / 'lib/d8.jar', 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', android, '--output', out] + list(classes.rglob('*.class')))
    with zipfile.ZipFile(base, 'a', zipfile.ZIP_DEFLATED) as archive:
        for dex in out.glob('classes*.dex'):
            archive.write(dex, dex.name)
    run([bt / ('zipalign' + exe), '-f', '-p', '4', base, out / 'aligned.apk'])
    env = dict(os.environ)
    if release:
        key = env.get('FMTV_PLUS_KEYSTORE')
        if not key or not env.get('FMTV_PLUS_KEYSTORE_PASS'):
            raise SystemExit('Release signing requires FMTV_PLUS_KEYSTORE and FMTV_PLUS_KEYSTORE_PASS; secrets are never generated in the repository.')
    else:
        key = str(out / 'debug.keystore')
        env['FMTV_PLUS_KEYSTORE_PASS'] = 'android'
        if not Path(key).exists():
            run([tool('keytool'), '-genkeypair', '-keystore', key, '-alias', 'plus', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-storepass:env', 'FMTV_PLUS_KEYSTORE_PASS', '-keypass:env', 'FMTV_PLUS_KEYSTORE_PASS', '-dname', 'CN=Android Plus Debug'], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    dest = Path(output) if output else (ROOT / 'FreeMyTV-Plus-AndroidTV.apk' if release else out / 'FreeMyTV-Plus-debug.apk')
    run([tool('java'), '-jar', bt / 'lib/apksigner.jar', 'sign', '--ks', key, '--ks-pass', 'env:FMTV_PLUS_KEYSTORE_PASS', '--key-pass', 'env:FMTV_PLUS_KEYSTORE_PASS', '--out', dest, out / 'aligned.apk'], env=env)
    run([tool('java'), '-jar', bt / 'lib/apksigner.jar', 'verify', '--min-sdk-version', '26', dest])
    print('Built Android TV Plus 2.1.0: ' + str(dest))
    return dest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--release', action='store_true')
    parser.add_argument('--debug', action='store_true')
    parser.add_argument('--preview', action='store_true')
    parser.add_argument('--output')
    args = parser.parse_args()
    build(args.release, args.preview, args.output)
