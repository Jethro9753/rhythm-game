# 把按中时蹦出来的大字抠成轮廓，给立体字用，写进 src/hud/glyphs.json。src/ui/words.ts 里改了喊的话就重跑一次。
# 用法：uv run --with fonttools tools/glyphs.py <放字体文件的目录>。字体见 src/ui/FONTS.md
import json, pathlib, re, sys
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

src, here = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent.parent
words = (here / "src/ui/words.ts").read_text("utf8")
block = words[words.index("// 大字开始"):words.index("// 大字结束")]
text = set("".join(re.findall(r"'([^']*)'", block))) | set("PERFECTGREATCOOLBADMISS!×+0123456789")

class Path(BasePen):
    def __init__(self, gs, k): super().__init__(gs); self.o, self.k = [], k
    def n(self, *p): return " ".join(str(round(v * self.k)) for q in p for v in q)
    def _moveTo(self, p): self.o.append("M" + self.n(p))
    def _lineTo(self, p): self.o.append("L" + self.n(p))
    def _curveToOne(self, a, b, c): self.o.append("C" + self.n(a, b, c))
    def _qCurveToOne(self, a, b): self.o.append("Q" + self.n(a, b))
    def _closePath(self): self.o.append("Z")

out = {}
fonts = [(TTFont(src / "num.ttf"), 1.0), (TTFont(src / "hei.ttf"), 0.92)]
for c in sorted(text):
    if c.isspace(): continue
    for f, scale in fonts:
        if ord(c) not in f.getBestCmap() or (scale == 1.0 and ord(c) > 0x2FFF): continue
        gs, k = f.getGlyphSet(), scale * 1000 / f["head"].unitsPerEm
        name = f.getBestCmap()[ord(c)]; pen = Path(gs, k); gs[name].draw(pen)
        out[c] = [round(gs[name].width * k), "".join(pen.o)]
        break
    else: print("没有这个字", c)
(here / "src/hud/glyphs.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), "utf8")
print(len(out), "个字", round((here / "src/hud/glyphs.json").stat().st_size / 1024, 1), "KB")
