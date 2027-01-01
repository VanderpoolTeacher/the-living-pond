"""Make the private Claude (DEV) copy of the game from this folder.

    python3 scripts/dev_build.py BUILD_NUMBER OUT_FOLDER

The copy has the debug box for test farms, and play.js: play sessions, and a log of how somebody plays.
Publish it with the capabilities {"db": {"rules": [{"path": "", "read": "interact", "write": "interact"}]}, "downloads": true}.
Leaving play.js out would hide everybody's sessions, so always publish what this makes. The public page never loads play.js.
"""
import pathlib, re, shutil, sys

TEST_KEY = 'living-pond-dev-121'   # where the DEV copy kept its farm before there were sessions

def main(build, out):
    root, out = pathlib.Path(__file__).resolve().parent.parent, pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    for f in root.iterdir():
        if f.suffix in ('.js', '.css', '.png', '.jpg', '.ico') or f.name in ('chars', 'fonts', 'music'):
            (shutil.copytree if f.is_dir() else shutil.copy)(f, out / f.name, **({'dirs_exist_ok': True} if f.is_dir() else {}))
    game = (out / 'game.js').read_text(encoding='utf8')
    game, n = re.subn(r"var PREVIEW = [^;]*;", "var PREVIEW = true;", game, count=1)
    assert n == 1 and 'window.LivingPondPlay' in game
    (out / 'game.js').write_text(game, encoding='utf8')
    page = (root / 'index.html').read_text(encoding='utf8')
    version = re.search(r'id="ver">([^<]+)<', page).group(1)
    page = re.sub(r'<title>[^<]*</title>', '<title>Living Pond DEV: Imagination Realm</title>', page)
    page = re.sub(r'\?v=[\d.]+', f'?v={version}.{build}', page)
    page = page.replace('</span></footer>', f'</span> · DEV TEST build {build} · not live</footer>')
    page, n = re.subn(r'<script src="(game\.js[^"]*)"></script>', lambda m: f'<script src="play.js?v={version}.{build}" data-game="{m[1]}" data-test-key="{TEST_KEY}"></script>', page)
    assert n == 1
    (out / 'index.html').write_text(page, encoding='utf8')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
