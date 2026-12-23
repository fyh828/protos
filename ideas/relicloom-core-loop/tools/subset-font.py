"""Cut the UI font down to the characters the game can show.

    pip install fonttools brotli
    python tools/subset-font.py path/to/LXGWWenKai-Medium.ttf    write assets/lxgw-wenkai-subset.woff2
    python tools/subset-font.py --check                          list characters the current file lacks

Run it after changing any text in index.html, js/ or data/. A character that is missing from the
subset falls back to a system font and stands out. The full font comes from
https://github.com/lxgw/LxgwWenKai/releases (SIL Open Font License, see assets/lxgw-wenkai-ofl.txt).
"""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'lxgw-wenkai-subset.woff2'
SOURCES = ('index.html', 'js/*.js', 'data/*.json', 'data/levels/*.json')
ALWAYS = '，。、；：！？（）《》「」『』“”‘’—…·×°→←↑↓≈≤≥±％～'  # numbers and results are built at run time


def needed():
    chars = {chr(c) for c in range(0x20, 0x7F)} | set(ALWAYS)
    for pattern in SOURCES:
        for path in ROOT.glob(pattern):
            chars |= set(path.read_text(encoding='utf-8'))
    return {c for c in chars if ord(c) >= 0x20}


def main(arg):
    chars = needed()
    if arg == '--check':
        have = TTFont(OUT).getBestCmap()
        lacking = sorted(c for c in chars if ord(c) not in have)
        print('missing: ' + ' '.join(lacking) if lacking else f'all {len(chars)} characters present')
        return 1 if lacking else 0
    options = subset.Options(flavor='woff2', layout_features=['kern', 'liga', 'locl', 'ccmp', 'mark'], hinting=False, desubroutinize=True)
    font = subset.load_font(arg, options)
    cutter = subset.Subsetter(options)
    cutter.populate(text=''.join(chars))
    cutter.subset(font)
    subset.save_font(font, str(OUT), options)
    print(f'{len(chars)} characters, {OUT.stat().st_size // 1024} KB -> {OUT.relative_to(ROOT)}')
    return 0


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sys.exit(main(sys.argv[1]))
