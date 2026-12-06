"""Portable build/privacy checks and native URL-policy regression tests."""
from pathlib import Path
import importlib.util
import os
import subprocess
import tempfile
import unittest
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('android_plus_builder', HERE / 'build.py')
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


class AndroidPlusTests(unittest.TestCase):
    def test_shared_features_and_isolated_transport(self):
        files = builder.assets()
        self.assertNotIn('config.xml', files)
        self.assertNotIn('autostart.js', files)
        self.assertNotIn('vokino-session-broker.js', files)
        for name in ('vokino-progress.js', 'myshows.js', 'catalog-home.js', 'combined-search.js',
                     'dock-style.js', 'favorites.js', 'home-climate.js', 'kinopoisk-search.js', 'ivi-search.js',
                     'sha256.js', 'trakt.js'):
            self.assertIn(name, files)
        self.assertNotIn(b'192.168.2.', files['config.js'])
        self.assertNotIn(b'YOUR_OWN_TOKEN', files['config.js'])
        self.assertNotIn(b'$WEBAPIS', files['vokino/index.html'])
        self.assertNotIn(b'FmtvAndroid', files['vokino/session.js'])
        self.assertIn(b'FmtvSession.publish', files['vokino/session.js'])
        self.assertIn(b'AndroidSettings.open()', files['home.js'])
        self.assertNotIn(b'vokino-session-protocol.js', files['index.html'])

    def test_manifest_has_no_launcher_disabling_or_background_takeover(self):
        ns = '{http://schemas.android.com/apk/res/android}'
        root = ET.parse(HERE / 'AndroidManifest.xml').getroot()
        self.assertEqual(root.get('package'), 'io.freemytv.plus')
        self.assertEqual(root.get(ns + 'versionCode'), '2010001')
        permissions = {node.get(ns + 'name') for node in root.findall('uses-permission')}
        self.assertEqual(permissions, {'android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', 'android.permission.REQUEST_INSTALL_PACKAGES'})
        app = root.find('application')
        self.assertEqual(app.get(ns + 'allowBackup'), 'false')
        self.assertIsNone(app.get(ns + 'debuggable'))
        self.assertEqual(len(app.findall('receiver')), 0)
        providers = app.findall('provider')
        self.assertEqual(len(providers), 1)
        self.assertEqual(providers[0].get(ns + 'name'), '.ApkProvider')
        self.assertEqual(providers[0].get(ns + 'exported'), 'false')
        self.assertEqual(providers[0].get(ns + 'grantUriPermissions'), 'true')

    def test_native_network_policy(self):
        java = Path(os.environ.get('JAVA_HOME', '')) / 'bin'
        javac = java / ('javac.exe' if os.name == 'nt' else 'javac')
        runtime = java / ('java.exe' if os.name == 'nt' else 'java')
        with tempfile.TemporaryDirectory() as directory:
            subprocess.run([str(javac) if javac.is_file() else 'javac', '-encoding', 'UTF-8', '-d', directory,
                str(HERE / 'java/NetworkPolicy.java'), str(HERE / 'tests/NetworkPolicyTest.java')], check=True)
            subprocess.run([str(runtime) if runtime.is_file() else 'java', '-cp', directory, 'io.freemytv.plus.NetworkPolicyTest'], check=True)
            subprocess.run([str(javac) if javac.is_file() else 'javac', '-encoding', 'UTF-8', '-d', directory,
                str(HERE / 'java/SmartTubePolicy.java'), str(HERE / 'tests/SmartTubePolicyTest.java')], check=True)
            subprocess.run([str(runtime) if runtime.is_file() else 'java', '-cp', directory, 'io.freemytv.plus.SmartTubePolicyTest'], check=True)


if __name__ == '__main__':
    unittest.main()
