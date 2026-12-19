#!/usr/bin/env python3
"""Build the StartAtMidnight audio: VO + original procedural score, SFX, ambience.

All timing comes from src/data/timeline.json (same cues the picture uses).
Stems: voice / music / sfx / ambience (48 kHz stereo, 60.000 s) -> public/audio/.
The final master is the linear sum, loudness-normalised for the finished mix.
"""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parents[1]
TL = json.loads((ROOT / "src/data/timeline.json").read_text(encoding="utf-8"))
SR = 48000
DUR = TL["durationSeconds"]
N = round(DUR * SR)
RNG = np.random.default_rng(20261219)
OUT = ROOT / "public/audio"
OUT.mkdir(parents=True, exist_ok=True)

CUE = {c["id"]: c for c in TL["cues"]}
CAPS = {c["id"]: c for c in TL["captions"]}
VOICE_START, VOICE_END = TL["captions"][0]["start"], TL["captions"][-1]["end"]


def fade(x, a=0.005, r=0.05):
    x = np.asarray(x, dtype=np.float64).copy()
    na, nr = min(len(x), round(a * SR)), min(len(x), round(r * SR))
    if na:
        x[:na] *= np.sin(np.linspace(0, np.pi / 2, na)) ** 2
    if nr:
        x[-nr:] *= np.cos(np.linspace(0, np.pi / 2, nr)) ** 2
    return x


def bp_noise(d, lo, hi):
    return signal.sosfilt(signal.butter(2, [lo, hi], btype="bandpass", fs=SR, output="sos"),
                          RNG.normal(0, 1, round(d * SR)))


def instrument(midi, d=1.0, kind="key"):
    t = np.arange(round(d * SR)) / SR
    f = 440 * 2 ** ((midi - 69) / 12)
    if kind == "key":
        y = np.sin(2 * np.pi * f * t + 0.42 * np.exp(-12 * t) * np.sin(2 * np.pi * 2 * f * t)) * np.exp(-3.2 * t)
        y += 0.23 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-7 * t)
        y += 0.10 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-10 * t)
        y += 0.05 * bp_noise(d, 900, 4200) * np.exp(-65 * t)
        return fade(y, 0.003, 0.10)
    if kind == "wood":
        y = np.sin(2 * np.pi * f * t) * np.exp(-5.3 * t)
        y += 0.25 * np.sin(2 * np.pi * 2.758 * f * t) * np.exp(-17 * t)
        y += 0.07 * np.sin(2 * np.pi * 5.404 * f * t) * np.exp(-30 * t)
        return fade(y, 0.002, 0.08)
    if kind == "bass":
        y = np.sin(2 * np.pi * f * t) * np.exp(-3.7 * t)
        y += 0.30 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-5 * t)
        y += 0.12 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-8 * t)
        return fade(y, 0.012, 0.09)
    if kind == "pad":
        y = np.sin(2 * np.pi * f * t) + 0.2 * np.sin(2 * np.pi * 2 * f * t)
        y += 0.12 * np.sin(2 * np.pi * 3 * f * t)
        return fade(y * (1 + 0.03 * np.sin(2 * np.pi * 0.21 * t)), 0.10, 0.55)
    raise ValueError(kind)


def add(bus, x, at, gain=1.0, pan=0.0):
    start = round(at * SR)
    if start < 0:
        x = x[-start:]
        start = 0
    x = x[:max(0, min(len(x), N - start))] * gain
    a = (np.clip(pan, -0.65, 0.65) + 1) * np.pi / 4
    bus[start:start + len(x), 0] += x * np.cos(a)
    bus[start:start + len(x), 1] += x * np.sin(a)


def room(bus, wet=0.07):
    r = bus.copy()
    for delay, level in [(0.039, 0.75), (0.061, 0.56), (0.094, 0.32), (0.143, 0.18)]:
        n = round(delay * SR)
        r[n:, 0] += wet * level * bus[:-n, 1]
        r[n:, 1] += wet * level * bus[:-n, 0]
    return r


# ------------------------------------------------------------------ ambience
times = np.arange(N) / SR
amb = np.zeros((N, 2), dtype=np.float64)
for ch in range(2):
    amb[:, ch] = bp_noise(DUR, 90, 650) * 0.0026
# soft night air through the window: band-limited breeze, slow LFO, stronger late
breeze = bp_noise(DUR, 180, 900) * 0.0016
breeze *= 0.6 + 0.4 * np.sin(2 * np.pi * 0.07 * times + 0.4)
late = np.interp(times, [0, 27, 40, 60], [0.4, 0.5, 1.0, 0.9])
for ch in range(2):
    amb[:, ch] += breeze * late * (0.9 if ch == 0 else 1.0)
# mains / room tone hum very low
amb[:, 0] += 0.0009 * np.sin(2 * np.pi * 50 * times)
amb[:, 1] += 0.0009 * np.sin(2 * np.pi * 50 * times + 0.7)

# --------------------------------------------------------------------- music
music = np.zeros((N, 2), dtype=np.float64)
# quiet chord-bloom intro (no melody) for the sitting/thinking moment
for at, chord, vel in [(0.10, [55, 59, 62, 66], 0.050), (4.6, [55, 62, 66, 69], 0.040),
                       (8.6, [57, 60, 64, 67], 0.042)]:
    for j, m in enumerate(chord):
        add(music, instrument(m, 2.6, "pad"), at + j * 0.05, vel * (1 - 0.08 * j), (j - (len(chord) - 1) / 2) * 0.16)
    add(music, instrument(chord[0] - 12, 1.8, "bass"), at, 0.055)

# gentle main phrase through the "waiting" hours (9s .. 29s): slow clockwork waltz
beat = 60 / 84 / 4
bar_len = 4 * beat
bars = [
    ([55, 59, 62, 66], 0.00),
    ([57, 60, 64, 67], 1.00),
    ([55, 59, 62, 66], 2.00),
    ([53, 57, 60, 64], 3.00),
    ([52, 55, 59, 62], 4.00),
    ([55, 59, 62, 66], 5.00),
    ([57, 60, 64, 69], 6.00),
    ([55, 59, 62, 66], 7.00),
    ([50, 53, 57, 62], 8.00),
    ([55, 59, 62, 66], 9.00),
]
music_start = 9.0
for chord, off in bars:
    start = music_start + off * bar_len
    if start > 28.5:
        break
    for k, (o, vel) in enumerate([(0, 0.060), (1.5, 0.036), (3, 0.046)]):
        for j, note in enumerate(chord[1:]):
            add(music, instrument(note + 12, 0.92), start + o * beat + j * 0.008,
                vel * (1 - 0.12 * j), (j - 1) * 0.2)
    for o, note, vel in [(0, chord[0], 0.10), (2, chord[0] + 7, 0.06)]:
        add(music, instrument(note, 0.65, "bass"), start + o * beat, vel)
    for eighth in range(8):
        t = np.arange(round(0.06 * SR)) / SR
        shaker = fade(bp_noise(0.06, 4000, 8500) * np.exp(-52 * t), 0.003, 0.022)
        add(music, shaker, start + eighth * beat / 2, 0.009 if eighth % 2 else 0.015, 0.25)

# night section (29s .. 47s): sparse, low, slowly decaying minor pad + distant single notes
night_chords = [
    (29.2, [45, 52, 57, 60, 64], 0.032, 3.8),
    (33.2, [41, 48, 53, 57, 60], 0.030, 3.8),
    (37.6, [43, 50, 55, 59, 62], 0.028, 3.6),
    (41.5, [45, 52, 57, 60, 64], 0.026, 3.4),
    (44.8, [41, 48, 53, 57, 60], 0.024, 2.6),
]
for at, chord, vel, d in night_chords:
    for j, m in enumerate(chord):
        add(music, instrument(m, d, "pad"), at + j * 0.03, vel * (1 - 0.07 * j), (j - (len(chord) - 1) / 2) * 0.14)
    add(music, instrument(chord[0] - 12, min(2.4, d * 0.7), "bass"), at, 0.050)
for at, m, g in [(30.4, 72, 0.030), (32.4, 69, 0.026), (34.9, 67, 0.026),
                 (36.6, 64, 0.024), (39.2, 71, 0.026), (42.9, 69, 0.024), (45.0, 64, 0.022)]:
    add(music, instrument(m, 1.4, "key"), at, g, 0.1)

# resolution (47.4s .. 60s): the home chord returns with warmth, keys ascending
for at, chord, vel in [(47.55, [55, 59, 62, 67], 0.044), (50.3, [57, 60, 64, 69], 0.048),
                       (52.6, [55, 62, 67, 71, 74], 0.052)]:
    for j, m in enumerate(chord):
        add(music, instrument(m, 3.2 if at == 52.6 else 2.0, "key"), at + j * 0.010,
            vel * (1 - 0.075 * j), (j - (len(chord) - 1) / 2) * 0.15)
    add(music, instrument(chord[0] - 12, 1.9, "bass"), at, 0.060)
for at, m, g in [(47.6, 74, 0.040), (49.0, 78, 0.034), (50.4, 76, 0.036),
                 (51.5, 79, 0.038), (52.7, 83, 0.032), (54.2, 78, 0.026)]:
    add(music, instrument(m, 1.3, "wood"), at, g, 0.08)
for j, m in enumerate([55, 62, 67, 71]):
    add(music, instrument(m, 5.4, "pad"), 52.7 + j * 0.03, 0.024, (j - 1.5) * 0.16)

# music envelope: fade in, duck under VO, lift during the blank night,
# swell for the ending, fade out at the tail.
vo_env = np.zeros(N)
for c in TL["captions"]:
    if c.get("voiceEnd") is None:
        continue
    a = max(0.0, c["voiceStart"] - 0.15)
    b = min(DUR, c["voiceEnd"] + 0.2)
    i0, i1 = round(a * SR), round(b * SR)
    vo_env[i0:i1] = 1.0
k = signal.windows.hann(round(0.35 * SR))
k /= k.sum()
vo_env = np.clip(signal.fftconvolve(vo_env, k, mode="same"), 0, 1)
music_env = np.interp(times, [0, 1.2, 8.8, 9.2, 28.5, 29.4, 40, 47.2, 47.7, 52.5, 55.5, 58.2, 60],
                      [0.0, 1.0, 1.0, 0.86, 0.86, 0.62, 0.58, 0.60, 0.9, 1.0, 0.85, 0.0, 0.0])
music_env *= 1 - 0.38 * vo_env
# smooth the ducking
k2 = signal.windows.hann(round(0.12 * SR))
k2 /= k2.sum()
music_env = signal.fftconvolve(music_env, k2, mode="same")
music *= music_env[:, None]
music = room(music, 0.10)

# ------------------------------------------------------------------------ sfx
sfx = np.zeros((N, 2), dtype=np.float64)


def tick(at, gain=0.05, f0=1750.0, pan=0.0):
    t = np.arange(round(0.03 * SR)) / SR
    y = (bp_noise(0.03, 1200, 4200) * 0.5 + np.sin(2 * np.pi * f0 * t) * 0.3) * np.exp(-120 * t)
    add(sfx, fade(y, 0.001, 0.012), at, gain, pan)


def thud(at, gain, f=150.0, d=0.14, pan=0.0, tone=0.65, noise_amt=0.45):
    t = np.arange(round(d * SR)) / SR
    y = (noise_amt * bp_noise(d, 180, 2500) + tone * np.sin(2 * np.pi * f * t)) * np.exp(-48 * t)
    add(sfx, fade(y, 0.001, 0.05), at, gain, pan)


# soft clock tick through beat 1 (measured, quiet)
for at in np.arange(0.55, 8.6, 1.0):
    tick(at, 0.030, 1700.0, -0.15)

# glance clock: light tick accent at the glance moment
g = CUE["glance_clock"]["at"]
tick(g, 0.045, 1980.0, -0.1)

# lean back: soft cloth movement + subtle wood creak of chair
lb = CUE["lean_back"]["at"]
d = 0.5
t = np.arange(round(d * SR)) / SR
cloth = fade(bp_noise(d, 250, 2600) * np.sin(np.pi * t / d) ** 1.6, 0.035, 0.09)
add(sfx, cloth, lb, 0.028, -0.06)
t = np.arange(round(0.16 * SR)) / SR
creak = np.sin(2 * np.pi * (240 * t + 60 * t * t)) * np.exp(-16 * t) * 0.5
add(sfx, fade(creak, 0.004, 0.07), lb + 0.12, 0.020, -0.12)

# gentle phone notification chime (two-note glassy bell)
pn = CUE["phone_notify"]["at"]
for j, (f, dt) in enumerate([(1046.5, 0.0), (1318.5, 0.16)]):
    t = np.arange(round(0.7 * SR)) / SR
    bell = (np.sin(2 * np.pi * f * t) * np.exp(-6.5 * t)
            + 0.35 * np.sin(2 * np.pi * 2.0 * f * t) * np.exp(-11 * t)
            + 0.12 * np.sin(2 * np.pi * 3.0 * f * t) * np.exp(-16 * t))
    add(sfx, fade(bell, 0.003, 0.25), pn + dt, 0.052, 0.18)


def swipe(at, d, gain, pitch=1550.0, pan=0.0):
    t = np.arange(round(d * SR)) / SR
    env = np.sin(np.pi * t / d) ** 2
    y = bp_noise(d, 1000, 5100) * env + 0.09 * np.sin(2 * np.pi * (pitch * t - 500 * t * t)) * env
    add(sfx, fade(y, 0.012, 0.04), at, gain, pan)


swipe(CUE["scroll_1"]["at"], CUE["scroll_1"]["dur"], 0.075, 1550, -0.05)
swipe(CUE["scroll_2"]["at"], CUE["scroll_2"]["dur"], 0.085, 1630, -0.05)
# tiny tap when the scroll lands (message check)
thud(CUE["scroll_2"]["at"] + CUE["scroll_2"]["dur"] - 0.06, 0.06, 240, 0.07, -0.05, 0.4, 0.6)

# soft desk tap as the mug/pen is tidied
dt_ = CUE["desk_tap"]["at"]
thud(dt_, 0.050, 220, 0.10, 0.05, 0.5, 0.5)
t = np.arange(round(0.20 * SR)) / SR
ceramic = np.sin(2 * np.pi * 1180 * t) * np.exp(-30 * t) + 0.23 * np.sin(2 * np.pi * 1180 * 2.67 * t) * np.exp(-60 * t)
add(sfx, fade(ceramic, 0.001, 0.09), dt_ + 0.10, 0.030, 0.08)
thud(dt_ + 0.22, 0.035, 300, 0.07, -0.02, 0.4, 0.6)

# shrug: soft whoosh + tiny sigh-like air
sh = CUE["shrug"]["at"]
d = 0.42
t = np.arange(round(d * SR)) / SR
whoosh = bp_noise(d, 300, 1900) * np.sin(np.pi * t / d) ** 1.8
add(sfx, fade(whoosh, 0.03, 0.12), sh, 0.035, 0.02)

# phone picked back up: small cloth slide + light tap
pp = CUE["phone_pickup"]["at"]
t = np.arange(round(0.3 * SR)) / SR
add(sfx, fade(bp_noise(0.3, 300, 2500) * np.sin(np.pi * t / 0.3) ** 1.6, 0.05, 0.08), pp, 0.018, -0.05)
tick(pp + 0.16, 0.022, 1500, -0.05)

# clock hands spinning (9.3s .. 16.4s): accelerating series of ticks
ticks = np.arange(9.45, 16.35, 0.345)
for i, at in enumerate(ticks):
    frac = (at - 9.45) / (16.35 - 9.45)
    tick(at, 0.028 + 0.012 * frac, 1680 + i * 14, 0.0)

# night: slow soft ticks (10:14.. 23:38 section) at a calmer rate
for at in np.arange(29.5, 40.0, 1.0):
    tick(at, 0.016, 1650, -0.15)

# midnight tick (a touch more present, two quick strokes like a clock turn)
mt = CUE["midnight_tick"]["at"]
tick(mt, 0.062, 1900, -0.1)
tick(mt + 0.16, 0.048, 1700, -0.1)

# hand reaches: cloth + air rise
hr = CUE["hand_reach"]["at"]
d = 0.46
t = np.arange(round(d * SR)) / SR
add(sfx, fade(bp_noise(d, 300, 2300) * np.sin(np.pi * t / d) ** 1.7, 0.04, 0.1), hr, 0.026, 0.0)

# hand stops: tiny air stop + one thin tick
hs = CUE["hand_stop"]["at"]
d = 0.3
t = np.arange(round(d * SR)) / SR
add(sfx, fade(bp_noise(d, 500, 3000) * np.sin(np.pi * t / d) ** 2.4, 0.03, 0.1), hs, 0.020, 0.0)
tick(hs + 0.05, 0.020, 2000, 0.0)

# phone set down face-down: dry plastic/glass contact on wood
ps = CUE["phone_set"]["at"]
thud(ps, 0.150, 150, 0.14, 0.0, 0.65, 0.45)
t = np.arange(round(0.09 * SR)) / SR
click = (0.5 * bp_noise(0.09, 1500, 6000) + np.sin(2 * np.pi * 2300 * t) * 0.5) * np.exp(-70 * t)
add(sfx, fade(click, 0.001, 0.03), ps + 0.012, 0.050, 0.0)

# lean forward: chair creak + cloth
lf = CUE["lean_forward"]["at"]
d = 0.42
t = np.arange(round(d * SR)) / SR
add(sfx, fade(bp_noise(d, 250, 2600) * np.sin(np.pi * t / d) ** 1.6, 0.03, 0.09), lf, 0.026, -0.05)
t = np.arange(round(0.14 * SR)) / SR
creak2 = np.sin(2 * np.pi * (200 * t + 80 * t * t)) * np.exp(-18 * t) * 0.5
add(sfx, fade(creak2, 0.004, 0.06), lf + 0.05, 0.018, -0.10)

# crisp keyboard clicks for the typed lines
key_at = [CUE["type_1"]["at"], CUE["type_2"]["at"], CUE["type_3"]["at"], CUE["type_4"]["at"]]
typed = []
for i, base in enumerate(key_at):
    n = [4, 3, 3, 5][i]
    for j in range(n):
        typed.append(base + j * (0.085 + 0.012 * (j % 2)) + 0.01 * i)
typed = sorted(typed)
for i, at in enumerate(typed):
    t = np.arange(round(0.03 * SR)) / SR
    f = 1500 + 90 * (i % 5)
    y = bp_noise(0.03, 900, 5200) * np.exp(-95 * t) + 0.35 * np.sin(2 * np.pi * f * t) * np.exp(-110 * t)
    add(sfx, fade(y, 0.0008, 0.01), at, 0.042 + 0.008 * (i % 3), 0.02 * ((i % 3) - 1))

# warm soft chord at the ending (felt + sine pad, very soft swell)
ch = CUE["chord"]["at"]
for j, m in enumerate([55, 62, 67, 71]):
    add(sfx, instrument(m, CUE["chord"]["dur"], "pad"), ch + j * 0.05, 0.012, (j - 1.5) * 0.2)

sfx = room(sfx, 0.05)

# ---------------------------------------------------------------------- voice
voice_raw = ROOT / "audio-src/tts/narration.wav"
voice_48k = ROOT / "audio-src/tts/narration_48k_stereo.wav"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(voice_raw),
                "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s16le", str(voice_48k)], check=True)
# convert to float by decoding with scipy
from scipy.io import wavfile
_, vdata = wavfile.read(str(voice_48k))
vdata = vdata.astype(np.float64) / 32768.0
if vdata.ndim == 1:
    vdata = np.stack([vdata, vdata], axis=1)
voice = np.zeros((N, 2), dtype=np.float64)
m = min(len(vdata), N)
voice[:m] = vdata[:m]
# slight voice EQ: gentle high-pass + presence lift, tiny room
sos = signal.butter(2, 90, btype="highpass", fs=SR, output="sos")
voice = signal.sosfilt(sos, voice, axis=0)
soe = signal.butter(1, [2200, 5200], btype="bandpass", fs=SR, output="sos")
voice = voice + 0.14 * signal.sosfilt(soe, voice, axis=0)
voice = room(voice, 0.035)
# voice level: normalise to a consistent peak before mixing
vpk = np.max(np.abs(voice))
if vpk > 0:
    voice *= 0.62 / vpk

# ------------------------------------------------------------------ mastering
# Target loudness for finished mix: online video -14 LUFS, TP <= -1.5 dBTP.
mix = voice * 1.0 + music * 1.0 + sfx * 1.0 + amb * 1.0


def pcm24(path, data):
    """Write float [-1..1] stereo samples as 24-bit PCM (no clipping smear)."""
    x = np.clip(data, -1.0, 1.0)
    ints = np.round(x * 8388607.0).astype("<i4").reshape(-1)
    b = ints.view(np.uint8).reshape(-1, 4)[:, :3].tobytes()  # little-endian 3-byte sample
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                    "-f", "s24le", "-ar", str(SR), "-ac", "2", "-i", "pipe:0",
                    "-c:a", "pcm_s24le", str(path)], input=b, check=True)


# One common gain for all buses so the intended voice/music/sfx balance is
# preserved, each stem has headroom, and the stems sum to the unmixed mix.
sum_peak = max(np.max(np.abs(mix)), 1e-9)
g_common = min(0.88, 0.88 / sum_peak)
voice_s = voice * g_common
music_s = music * g_common
sfx_s = sfx * g_common
amb_s = amb * g_common
mix_s = voice_s + music_s + sfx_s + amb_s

pcm24(OUT / "stem-voice.wav", voice_s)
pcm24(OUT / "stem-music.wav", music_s)
pcm24(OUT / "stem-sfx.wav", sfx_s)
pcm24(OUT / "stem-ambience.wav", amb_s)
pcm24(OUT / "mix-unmastered.wav", mix_s)

target = "loudnorm=I=-14:TP=-1.5:LRA=9"
r1 = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(OUT / "mix-unmastered.wav"),
                     "-af", target + ":print_format=json", "-f", "null", "-"],
                    capture_output=True, text=True, check=True)
vals = json.JSONDecoder().raw_decode(r1.stderr[r1.stderr.rfind("{"):])[0]
filt = target + ":linear=true:print_format=json:" + ":".join(
    f"{k}={vals[src]}" for k, src in [
        ("measured_I", "input_i"), ("measured_TP", "input_tp"), ("measured_LRA", "input_lra"),
        ("measured_thresh", "input_thresh"), ("offset", "target_offset")])
r2 = subprocess.run(["ffmpeg", "-hide_banner", "-y", "-i", str(OUT / "mix-unmastered.wav"),
                     "-af", filt, "-ar", str(SR), "-c:a", "pcm_s24le", str(OUT / "mix-master.wav")],
                    capture_output=True, text=True, check=True)
norm = json.JSONDecoder().raw_decode(r2.stderr[r2.stderr.rfind("{"):])[0]
# final AAC (m4a) for Remotion playback, and an mp3 for convenience
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(OUT / "mix-master.wav"),
                "-c:a", "aac", "-b:a", "256k", "-ar", str(SR), "-ac", "2",
                str(OUT / "mix.m4a")], check=True)
for stem in ["stem-voice", "stem-music", "stem-sfx", "stem-ambience"]:
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(OUT / f"{stem}.wav"),
                    "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2",
                    str(OUT / f"{stem}.m4a")], check=True)

report = {
    "voice_over": True,
    "voice": TL["voice"],
    "sample_rate": SR,
    "channels": 2,
    "duration_seconds": DUR,
    "samples": N,
    "normalization": norm,
    "cues": TL["cues"],
    "sources": "Voice: Microsoft Edge neural TTS (edge-tts, en-US-AndrewNeural). Music/SFX/ambience: original procedural synthesis (numpy/scipy), no external samples.",
    "monitoring": "Numerical QA only; acoustic playback checks not available in this environment.",
}
(OUT / "audio-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"duration": DUR, "norm_I": norm.get("normalization_type"), "out": norm.get("output_i"), "tp": norm.get("output_tp")}, ensure_ascii=False))
