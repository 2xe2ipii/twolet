"""Builds the sound effects in client/public/sfx.

  uv run --with numpy docs/design/sound/build.py <folder with Kenney's packs as WAV>

Chimes use only D E F# A B, so any that overlap still sound in tune. Paper and
tap sounds come from Kenney's Interface Sounds and RPG Sounds (CC0).
"""
import sys, wave
from pathlib import Path
import numpy as np

RATE = 44100
SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[3] / "client/public/sfx"
NOTE = {"D4": 293.66, "E4": 329.63, "F#4": 369.99, "A4": 440.0, "B4": 493.88, "D5": 587.33, "E5": 659.26, "F#5": 739.99, "A5": 880.0, "B3": 246.94}


def kalimba(freq, length=1.4, decay=0.42):
    t = np.arange(int(RATE * length)) / RATE
    tone = np.sin(2 * np.pi * freq * t) * np.exp(-t / decay)
    tone += 0.22 * np.sin(2 * np.pi * freq * 2 * t) * np.exp(-t / (decay * 0.5))
    tone += 0.08 * np.sin(2 * np.pi * freq * 5.4 * t) * np.exp(-t / 0.035)
    return tone * np.minimum(1, t / 0.004)


def melody(notes, gap, **kw):
    """notes: (name, loudness) pairs, `gap` seconds apart and ringing into each other."""
    parts = [(int(i * gap * RATE), kalimba(NOTE[n], **kw) * v) for i, (n, v) in enumerate(notes)]
    out = np.zeros(max(s + len(p) for s, p in parts))
    for s, p in parts:
        out[s : s + len(p)] += p
    return out


def wood(freq, decay=0.028):
    t = np.arange(int(RATE * 0.16)) / RATE
    return (np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2.7 * t)) * np.exp(-t / decay) * np.minimum(1, t / 0.0015)


def sample(name):
    with wave.open(str(SRC / f"{name}.wav")) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, w.getnchannels()).mean(1) / 32768
    loud = np.flatnonzero(np.abs(a) > 0.01 * np.abs(a).max())
    return a[loud[0] : loud[-1] + 1]


def soften(a, cutoff):
    """Gently roll off everything above `cutoff` Hz."""
    spec = np.fft.rfft(a, len(a) + 2048)
    f = np.fft.rfftfreq(len(a) + 2048, 1 / RATE)
    return np.fft.irfft(spec / np.sqrt(1 + (f / cutoff) ** 4))[: len(a) + 512]


def save(name, a, peak):
    fade = min(len(a) // 4, int(RATE * 0.03))
    a = a / np.abs(a).max() * peak
    a[-fade:] *= np.linspace(1, 0, fade)
    with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(RATE)
        w.writeframes((a * 32767).astype("<i2").tobytes())
    print(f"{name:6} {len(a) / RATE:.2f}s peak {peak}")


OUT.mkdir(parents=True, exist_ok=True)
save("click", soften(sample("bookPlace1"), 3000), 0.32)
save("type", soften(sample("tick_002"), 2600), 0.14)
save("wrong", soften(sample("bookFlip2"), 3500), 0.38)
save("round", soften(sample("bookClose"), 2800), 0.4)
save("tick", wood(620), 0.2)
save("rival", kalimba(NOTE["B3"], 0.9, 0.22), 0.26)
save("point", melody([("A4", 0.7), ("D5", 1)], 0.09), 0.42)
save("match", melody([("D5", 0.8), ("A4", 0.7), ("D5", 1)], 0.16), 0.42)
save("win", melody([("D4", 0.7), ("A4", 0.7), ("D5", 0.8), ("F#5", 0.9), ("A5", 0.8)], 0.15, length=2.0, decay=0.6), 0.5)
save("lose", melody([("A4", 0.8), ("F#4", 0.75), ("E4", 0.7), ("D4", 0.8)], 0.24, length=1.8, decay=0.5), 0.4)
