"""Build the unsigned VoKino+ companion. No provider code or account data is bundled."""
from pathlib import Path
import argparse
import zipfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent


def build(target):
    files = {name: (ROOT / 'vokino-plus' / name).read_bytes() for name in
             ('index.html', 'loader.js', 'session.js', 'episode-duration.js', 'config.xml', 'icon.png')}
    files['vokino-session-protocol.js'] = (ROOT / 'vokino-session-protocol.js').read_bytes()
    manifest = ET.fromstring(files['config.xml'])
    with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as archive:
        for name, value in sorted(files.items()):
            archive.writestr(name, value)
    print('Built VoKino+ %s (unsigned, no account configuration).' % manifest.get('version'))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', nargs='?', default=str(ROOT.parents[1] / 'VoKino-Plus-tizen.wgt'))
    build(parser.parse_args().output)
