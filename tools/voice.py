# 把合成好的喊声切成一句一句，修干净、压响，拼成 src/data/voice-{m,f,x}.mp3 和 voice.json。声音从哪来见 src/data/VOICE.md
# 用法：uv run --with numpy --with scipy --with soundfile --with lameenc tools/voice.py <放录音的目录>
# 目录里要有 cuts.json：{"m": {"PERFECT": [["文件", 开头秒, 结尾秒, 变调, 第二段开头, 第二段结尾], …], …}, "f": {…}, "x": {"嘿": [[…], …]}}。变调 0.94 就是低一点、慢一点；后两项可以不写，写了就把第二段紧接着拼上
import json, pathlib, sys
import numpy as np, soundfile as sf, lameenc
from scipy import signal

src, out = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent.parent / "src/data"
SR, GAP = 32000, 0.14
cuts, wav = json.loads((src / "cuts.json").read_text("utf8")), {}
db = lambda v: 10 ** (v / 20)

def load(name):
    if name not in wav:
        x, sr = sf.read(src / name, dtype="float64"); x = x.mean(1) if x.ndim > 1 else x
        wav[name] = signal.resample_poly(x, SR, sr)
    return wav[name]

def shelf(x, f, gain, low=False):
    """高于（或低于）f 的部分抬高或压低 gain 分贝"""
    b, a = signal.butter(1, f / (SR / 2), "low" if low else "high"); return x + (db(gain) - 1) * signal.lfilter(b, a, x)

def bell(x, f, q, gain):
    b, a = signal.iirpeak(f / (SR / 2), q); return x + (db(gain) - 1) * signal.lfilter(b, a, x)

def press(x, over, ratio, attack=0.002, release=0.07):
    """压缩：大声的压下去，尾音就显得更响、更贴脸"""
    e = np.abs(x); u, v = np.exp(-1 / (attack * SR)), np.exp(-1 / (release * SR)); s = 0.0; g = np.empty(len(x))
    for i, p in enumerate(e): s = p + (s - p) * (u if p > s else v); g[i] = s
    l = 20 * np.log10(np.maximum(g, 1e-6)); return x * db(np.minimum(0, (over - l) * (1 - 1 / ratio)))

def clip(name, a, b, rate=1.0, a2=None, b2=None, loud=-11.5):
    x = load(name); part = lambda a, b, head=0.03, tail=0.07: x[max(0, int((a - head) * SR)):int((b + tail) * SR)].copy()
    x = part(a, b) if a2 is None else np.concatenate([part(a, b, tail=0.02), part(a2, b2)])
    if rate != 1: x = signal.resample(x, int(len(x) / rate))
    x = signal.sosfilt(signal.butter(3, 130 / (SR / 2), "high", output="sos"), x); x /= np.abs(x).max()
    # 一句话中间和尾巴上的底噪：比最响处低 38 分贝以下的往下收
    h = int(0.012 * SR); env = np.sqrt(signal.lfilter(np.ones(h) / h, 1, x * x)); gate = np.clip((20 * np.log10(env / env.max() + 1e-6) + 46) / 10, 0.05, 1); x *= signal.filtfilt([0.02], [1, -0.98], gate)
    # 「z」「r」「k」开头那一点气声很轻，裁多了「贼」就成了「谁」
    on = np.flatnonzero(env > env.max() * 0.02); s, e = max(0, on[0] - int(0.012 * SR) - h // 2), min(len(x), on[-1] + int(0.03 * SR)); x = x[s:e]
    x = bell(x, 420, 1.2, -2); x = bell(x, 2700, 0.9, 3); x = shelf(x, 5200, 3)
    x = press(press(x / np.abs(x).max(), -20, 2.5), -12, 5, 0.001, 0.04); w = np.abs(x) > np.abs(x).max() * 0.05; x *= db(loud) / np.sqrt((x[w] ** 2).mean())
    x = np.tanh(x * 1.1) / np.tanh(1.1) * 0.97
    n, m = int(0.003 * SR), int(0.025 * SR); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m) ** 1.5
    return x

def crowd(takes, seed):
    """一屋子人一起喊：十来个人，高矮远近都不一样，前后错开一点点"""
    r = np.random.default_rng(seed); y = np.zeros(int(0.62 * SR))
    for i in range(12):
        x = clip(*takes[(i + seed) % len(takes)][:3], rate=0.86 + 0.3 * r.random(), loud=-14); far = r.random()
        if far > 0.3: x = signal.lfilter(*signal.butter(1, (2200 + 3500 * (1 - far)) / (SR / 2)), x)
        k = int(r.random() * 0.03 * SR); n = min(len(x), len(y) - k); y[k:k + n] += x[:n] * (1 - 0.6 * far)
    m = int(0.08 * SR); y[-m:] *= np.linspace(1, 0, m); y /= np.sqrt((y[np.abs(y) > np.abs(y).max() * 0.05] ** 2).mean()); return np.tanh(y * db(-12) * 1.3) * 0.9

index = {}
for who, words in cuts.items():
    # 开头放一声「嘀」，专给播放时对齐用，不会被放出来
    t = np.arange(int(0.03 * SR)) / SR; row = [np.zeros(int(0.06 * SR)), 0.6 * np.sin(2 * np.pi * 1000 * t), np.zeros(int(0.15 * SR))]; at = sum(map(len, row)); clips = {}
    for word, takes in words.items():
        for x in ([crowd(takes, i) for i in range(3)] if who == "x" else [clip(*q) for q in takes]):
            clips.setdefault(word, []).append([round(at / SR, 4), round(len(x) / SR, 4)]); row += [x, np.zeros(int(GAP * SR))]; at += len(x) + int(GAP * SR)
    y = np.concatenate(row); e = lameenc.Encoder(); e.set_bit_rate(56); e.set_in_sample_rate(SR); e.set_channels(1); e.set_quality(2); e.silence()
    p = out / f"voice-{who}.mp3"; p.write_bytes(bytes(e.encode((np.clip(y, -1, 1) * 32767).astype("<i2").tobytes()) + e.flush()))
    z, sr = sf.read(p, dtype="float64"); lag = signal.correlate(z[:SR], y[:SR // 2], "valid").argmax() / SR  # 编码后整体往后挪了多少
    first = np.flatnonzero(np.abs(z) >= 0.05)[0] / sr; clips = {k: [[round(a + lag, 4), n] for a, n in v] for k, v in clips.items()}
    index[who] = {"first": round(first, 4), "clips": clips}; print(who, f"{len(y) / SR:.1f} 秒", f"{p.stat().st_size / 1024:.0f} KB", "往后", round(lag * 1000, 1), "毫秒", {k: len(v) for k, v in clips.items()})
(out / "voice.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n", "utf8")
