"""Prepares the site for a release: python3 tools/build.py

Gives each file a short code made from its contents (game.js?v=1a2b3c4d), in index.html and in sw.js.
So a phone downloads only the files that changed, and the game also starts without internet.
"""
import hashlib, json, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
code = lambda f: hashlib.sha256((root / f).read_bytes()).hexdigest()[:8]
# guide.js loads the pictures of the fish cards later, so their code goes into guide.js first
guide = root / 'guide.js'
guide.write_text(re.sub(r"'cards\.js(?:\?v=\w+)?'", f"'cards.js?v={code('cards.js')}'", guide.read_text()))
page = root / 'index.html'
html = re.sub(r'<script src="([\w.]+)(?:\?v=\w+)?">', lambda m: f'<script src="{m[1]}?v={code(m[1])}">', page.read_text())
page.write_text(html)
files = re.findall(r'<script src="([^"]+)">', html) + [f'{f}?v={code(f)}' for f in ['cards.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png']]
files.insert(0, f'index.html?v={code("index.html")}')
sw = root / 'sw.js'
sw.write_text(re.sub(r'^const FILES = .*$', 'const FILES = ' + json.dumps(files) + ';', sw.read_text(), count=1, flags=re.M))
print('\n'.join(files))
