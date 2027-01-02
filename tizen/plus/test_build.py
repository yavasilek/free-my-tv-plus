"""Build the actual source tree and verify the Plus integration stays isolated."""
from pathlib import Path
import sys
import runpy
import tempfile
import unittest
import zipfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
import webapp
from overlay import apply, replace_once


class BuildTests(unittest.TestCase):
    def test_companion_package_and_control(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / 'VoKino-Plus.wgt'
            runpy.run_path(str(ROOT / 'tizen/plus/vokino-plus.py'))['build'](target)
            with zipfile.ZipFile(target) as archive:
                self.assertEqual(set(archive.namelist()), {'index.html', 'loader.js', 'session.js',
                    'episode-duration.js', 'config.xml', 'icon.png', 'vokino-session-protocol.js'})
                scripts = archive.read('index.html')
                self.assertLess(scripts.index(b'src="episode-duration.js"'), scripts.index(b'src="loader.js"'))
                self.assertEqual(archive.read('vokino-session-protocol.js'),
                    (ROOT / 'tizen/plus/vokino-session-protocol.js').read_bytes())
                manifest = ET.fromstring(archive.read('config.xml'))
                ns = {'t': 'http://tizen.org/ns/widgets'}
                self.assertEqual(manifest.find('t:application', ns).get('id'), 'FMTVVoKi01.VoKino')
                self.assertEqual(manifest.find('t:application', ns).get('required_version'), '4.0')
                self.assertEqual(manifest.get('version'), '1.0.1')
                for control in manifest.findall('t:app-control', ns):
                    self.assertEqual(len(control.findall('t:operation', ns)), 1,
                        'Samsung accepts one operation per app-control declaration')

    def test_missing_or_duplicate_anchor_fails_closed(self):
        for text in ('changed', 'anchor anchor'):
            with self.assertRaises(ValueError):
                replace_once(text, 'anchor', 'new', 'test')

    def test_source_overlay_and_manifest(self):
        original = webapp.files(dict(webapp.GENERIC), 'test')
        original['config.xml'] = (ROOT / 'tizen/config.xml').read_bytes()
        before = dict(original)
        app = apply(original)
        self.assertEqual(original, before, 'Default builds must remain untouched')
        ns = {'t': 'http://tizen.org/ns/widgets', 'w': 'http://www.w3.org/ns/widgets'}
        manifest = ET.fromstring(app['config.xml'])
        self.assertEqual(manifest.get('version'), '2.0.3')
        self.assertEqual(manifest.find('w:name', ns).text, 'Free My TV Plus')
        self.assertEqual(manifest.find('t:application', ns).get('required_version'), '4.0')
        self.assertLess(app['index.html'].index(b'legacy-fetch-abort.js'), app['index.html'].index(b'vokino-progress.js'))
        self.assertEqual(manifest.find('t:setting', ns).get('background-support'), 'disable')
        service = manifest.find('t:service', ns)
        self.assertEqual(service.get('id'), 'FreeMyTVio.Autostart')
        self.assertEqual(service.get('on-boot'), 'true')
        self.assertIn('VoKinoSearch.restore(saved.search)', app['home.js'].decode())
        self.assertIn('VoKinoSections.tabs()', app['home.js'].decode())
        self.assertLess(app['index.html'].index(b'vokino-adapter.js'), app['index.html'].index(b'home.js'))
        self.assertIn(b'VoKinoBridge.turnPage', app['home.js'])
        self.assertIn(b'class="lite"', app['index.html'])
        self.assertEqual(ET.fromstring(before['config.xml']).get('version'), '2.1.0')
        privileges = {p.get('name') for p in manifest.findall('t:privilege', ns)}
        self.assertIn('http://tizen.org/privilege/filesystem.read', privileges)
        self.assertIn('http://tizen.org/privilege/filesystem.write', privileges)
        for name in ('vokino-progress.js', 'home-climate.js', 'home-climate.css',
                     'vokino-session.js', 'vokino-session-protocol.js', 'vokino-session-broker.js'):
            self.assertIn(name, app)
        self.assertLess(app['index.html'].index(b'vokino-session-protocol.js'), app['index.html'].index(b'vokino-session.js'))
        self.assertLess(app['index.html'].index(b'vokino-session.js'), app['index.html'].index(b'vokino-adapter.js'))
        self.assertIn(b'HomeClimate.saver(clock.parentNode, Data.weather)', app['home.js'])
        self.assertIn(b'openInputsEdit()', app['home.js'])
        self.assertIn(b'TopControls.step(st.top, dx, TAB_KIND.length, tabsOn())', app['home.js'])
        home = app['home.js'].decode()
        self.assertLess(home.index('var searchRows'), home.index("rows.push({label: tr('TMDB key')"))
        self.assertGreater(home.index('var searchRows'), home.index('function settingRows()'))
        self.assertIn('fonts/Inter-Regular.woff2', app)
        self.assertIn(b'favorites.js', app['index.html'])
        self.assertIn(b'dock-style.js', app['index.html'])
        self.assertIn(b'top-controls.js', app['index.html'])
        self.assertIn(b'kinopoisk-search.js', app['index.html'])
        self.assertIn(b'ivi-search.js', app['index.html'])
        self.assertLess(app['index.html'].index(b'ivi-search.js'), app['index.html'].index(b'combined-search.js'))
        self.assertIn(b'CombinedSearch.restore(saved.combinedSearch)', app['home.js'])
        self.assertIn(b'catalog-config.js', app['index.html'])
        self.assertLess(app['index.html'].index(b'myshows.js'), app['index.html'].index(b'catalog-feeds.js'))
        self.assertIn(b'MyShowsCatalog.open()', app['home.js'])
        self.assertIn(b'catalog-home.css', app['index.html'])
        self.assertLess(app['index.html'].index(b'home.js'), app['index.html'].index(b'catalog-home.js'))
        self.assertIn(b'CatalogHome.restore(saved.catalog)', app['home.js'])
        self.assertLess(app['index.html'].index(b'kinopoisk-availability.js'), app['index.html'].index(b'kinopoisk-search.js'))
        self.assertIn(b'KinopoiskSearch.restore(saved.kinopoiskSearch)', app['home.js'])
        self.assertIn(b'dock-style.css', app['index.html'])
        self.assertLess(app['index.html'].index(b'vokino-sections.js'), app['index.html'].index(b'vokino-adapter.js'))
        self.assertIn(b'vokino-sections.css', app['index.html'])
        self.assertIn(b'VoKinoBridge.setFavorites', app['home.js'])
        self.assertIn(b'function openShelfEdit(selectedId)', app['home.js'])
        with self.assertRaises(ValueError):
            apply(app)


if __name__ == '__main__':
    unittest.main()
