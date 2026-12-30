# 把用到的字从字体里抠出来，压成 src/ui/fonts.css。界面或布景里新写了字，就重跑一次。
# 用法：uv run --with fonttools --with brotli tools/fonts.py <放字体文件的目录>
# 字体都是开源的（SIL OFL 1.1），来源见 src/ui/FONTS.md
import base64, io, json, pathlib, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

src, here = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent.parent
FILES = dict(song=("GSong", "song.ttf"), brush=("GBrush", "brush.ttf"), wild=("GWild", "wild.ttf"), grass=("GGrass", "grass.ttf"), cute=("GCute", "cute.ttf"), fat=("GFat", "fat.ttf"), wei=("GWei", "wei.ttf"), lub=("GLub", "lub.ttf"), hei=("GHei", "hei.ttf"), num=("GNum", "num.ttf"), num2=("GNum2", "num2.ttf"))
ASCII = "".join(map(chr, range(32, 127)))
want = {k: set() for k in FILES}
want["num"] |= set("0123456789+×x%.,:-/ ABCDEFGHIJKLMNOPQRSTUVWXYZ"); want["num2"] |= set(ASCII); want["hei"] |= set(ASCII + "，。、：；！？「」《》（）·…—～←↑→↓×")
# 去掉注释。前面紧挨着字母的 /* 是 audio/* 这种，不是注释
bare = lambda t: re.sub(r"(?<![\w\"'])/\*.*?\*/|(?<![:\"'])//[^\n]*", "", t, flags=re.S)
for f in here.glob("src/**/*.ts"):
    t = bare(f.read_text("utf8"))
    for k, s in re.findall(r"ink\('(\w+)',\s*'([^']+)'", t): want[k] |= set(s)
    if "ui" in f.parts or "hud" in f.parts or f.name == "main.ts": want["hei"] |= {c for c in t if ord(c) > 0x2E7F}
for f in here.glob("src/core/*.ts"): want["hei"] |= {c for s in re.findall(r"'([^'\n]*)'|`([^`]*)`", bare(f.read_text("utf8"))) for c in "".join(s) if ord(c) > 0x2E7F}
titles = json.loads((here / "src/ui/titles.json").read_text("utf8")) if (here / "src/ui/titles.json").exists() else {}
for s in json.loads((here / "src/data/songs.json").read_text("utf8")):
    want["hei"] |= set(s["title"]); want[titles.get(str(s["n"]), {}).get("font", "hei")] |= set(s["title"])
css, total = [], 0
for k, (family, name) in FILES.items():
    if not want[k]: continue
    f = TTFont(src / name)
    if "fvar" in f: f = instancer.instantiateVariableFont(f, {"wght": 900})
    miss = [c for c in want[k] if ord(c) not in f.getBestCmap() and c.strip()]
    if miss: print(k, "这个字体没有这些字：", "".join(sorted(miss)))
    o = subset.Options(); o.flavor = "woff2"; o.layout_features = ["kern", "palt"]; o.hinting = False; o.desubroutinize = True; o.name_IDs = [0, 1, 13]
    s = subset.Subsetter(o); s.populate(text="".join(want[k])); s.subset(f)
    b = io.BytesIO(); f.flavor = "woff2"; f.save(b); total += len(b.getvalue())
    print(f"{k:6s} {len(want[k]):4d} 字 {len(b.getvalue()) / 1024:6.1f} KB")
    css.append(f"@font-face{{font-family:{family};src:url(data:font/woff2;base64,{base64.b64encode(b.getvalue()).decode()}) format('woff2');font-display:block}}")
(here / "src/ui/fonts.css").write_text("\n".join(css) + "\n", "utf8")
print(f"一共 {total / 1024:.0f} KB")
