#!/usr/bin/env python3
"""Build src/data/timeline.json for the StartAtMidnight composition.

Sources:
  - audio-src/tts/timings.json (edge-tts word boundaries, continuous 1x speech)
  - hand-authored story beats mapped to the user's beat sheet.

All output times are seconds from video start (60 s total).
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
T = json.loads((ROOT / "audio-src/tts/timings.json").read_text(encoding="utf-8"))
WORDS = T["words"]
VO_DUR = T["duration"]
TOTAL = 60.0

# --- expand hyphenated boundary words into sub-tokens with interpolated times
tokens = []
for w in WORDS:
    parts = [p for p in str(w["word"]).replace("—", "-").replace("–", "-").split("-") if p]
    if len(parts) <= 1:
        tokens.append({"clean": w["clean"], "start": w["start"], "end": w["end"]})
    else:
        span = max(0.06, w["end"] - w["start"])
        for j, part in enumerate(parts):
            tokens.append({
                "clean": "".join(ch for ch in part.lower() if ch.isalnum() or ch == "'"),
                "start": round(w["start"] + span * j / len(parts), 3),
                "end": round(w["start"] + span * (j + 1) / len(parts), 3),
            })


def norm(s):
    return ["".join(ch for ch in p.lower() if ch.isalnum() or ch == "'")
            for p in s.replace("-", " ").replace("—", " ").replace("–", " ").split() if p]


def find(phrase, after=0):
    q = norm(phrase)
    for i in range(after, len(tokens) - len(q) + 1):
        if [t["clean"] for t in tokens[i:i + len(q)]] == q:
            return i, tokens[i]["start"], tokens[i + len(q) - 1]["end"]
    raise SystemExit("phrase not found: " + phrase)


def span(phrase, after=0):
    _, a, b = find(phrase, after)
    return a, b


# ---------------------------------------------------------------- story beats
# boundaries taken from the user's beat sheet, nudged to speech pauses where
# a kindred gap exists; see "beat_note".
beats = []
def add_beat(bid, start, end, **kw):
    beats.append({"id": bid, "start": start, "end": end, **kw})

# 0:00-0:09  sits at desk, blank laptop, glances at clock, leans back
# 0:09-0:19  scrolls phone, tidies mug/pen, clock hands spin
# 0:19-0:29  clock crosses 9:00 -> 9:02, slumps, shrugs, picks phone up
# 0:29-0:40  moon drifts, room dims, screen stays blank
# 0:40-0:51  midnight; hand reaches then stops; phone face-down
# 0:51-1:00  leans forward, types, lines appear, progress lights, lamp warms
add_beat("b1_desk_clock_lean", 0.0, 9.0,
         hud={"time": "20:03", "progress": 0}, title="Eight-oh-three")
add_beat("b2_scroll_tidy", 9.0, 19.0,
         hud={"time": "20:24 → 20:48", "progress": 0}, title="Quick break & tidy")
add_beat("b3_misssed_nine", 19.0, 29.0,
         hud={"time": "21:02", "progress": 0}, title="Nine-oh-two")
add_beat("b4_dim_blank", 29.0, 40.0,
         hud={"time": "22:14 → 23:38", "progress": 0}, title="Night gets quieter")
add_beat("b5_midnight", 40.0, 51.0,
         hud={"time": "00:01", "progress": 0}, title="Midnight")
add_beat("b6_start_1202", 51.0, 60.0,
         hud={"time": "00:02", "progress": 1}, title="Start at 12:02")

# ------------------------------------------------------- caption cards (<=2 lines)
# Each card: rows -> list of rows, each row is a list of [text, kind] spans
# kind: "base" (white) | "kw" (amber) OR "em" (big amber emphasis)
W = "base"
K = "kw"

cards = []


def card(phrase, rows, after=0, hold_after=None, pre=0.0):
    """Rows use {"base": "...", "kw": "..."} in spoken order; phrase is the spoken text."""
    i, s, e = find(phrase, after)
    start = round(max(0.0, s - pre), 3)
    end = round(e + (hold_after if hold_after is not None else 0.35), 3)
    cards.append({"id": f"c{len(cards) + 1}", "start": start, "end": end,
                  "rows": rows, "phrase": phrase, "voiceStart": s, "voiceEnd": e})
    return i + len(norm(phrase))


cur = 0
# --- beat 1
cur = card("Eight-oh-three.", [[["Eight-oh-three.", K]]], cur, hold_after=0.32, pre=0.12)
cur = card("That's a weird time to start.", [[["That's a ", W], ["weird time", K], [" to start.", W]]], cur, hold_after=0.3)
cur = card("Nobody starts a big project at eight-oh-three.",
           [[["Nobody starts a big project", W]], [["at ", W], ["eight-oh-three.", K]]], cur, hold_after=0.4)
cur = card("I'll wait until nine.", [[["I'll wait until ", W], ["nine.", K]]], cur, hold_after=0.22)
cur = card("Clean start.", [[["Clean start.", K]]], cur, hold_after=0.35)
# --- beat 2
cur = card("Just a quick break while I wait.", [[["Just a ", W], ["quick break", K], [" while I wait.", W]]], cur, hold_after=0.25)
cur = card("One short video.", [[["One ", W], ["short video.", K]]], cur, hold_after=0.25)
cur = card("Maybe check two messages.", [[["Maybe check ", W], ["two messages.", K]]], cur, hold_after=0.3)
cur = card("Actually, let me organize my desk first—",
           [[["Actually, let me ", W], ["organize my desk", K]], [["first—", W]]], cur, hold_after=0.08)
cur = card("can't focus in a mess.", [[["can't focus in a ", W], ["mess.", K]]], cur, hold_after=0.35)
# --- beat 3
cur = card("Wait—nine-oh-two?", [[["Wait—", W], ["nine-oh-two?", K]]], cur, hold_after=0.12)
cur = card("I missed nine.", [[["I ", W], ["missed nine.", K]]], cur, hold_after=0.25)
cur = card("Well, nine-oh-two feels messy too.",
           [[["Well, ", W], ["nine-oh-two", K], [" feels ", W], ["messy too.", K]]], cur, hold_after=0.3)
cur = card("Okay, nine-thirty.", [[["Okay, ", W], ["nine-thirty.", K]]], cur, hold_after=0.2)
cur = card("Definitely nine-thirty.", [[["Definitely ", W], ["nine-thirty.", K]]], cur, hold_after=0.25)
cur = card("No excuses this time.", [[["No excuses", K], [" this time.", W]]], cur, hold_after=0.45)
# --- beat 4
cur = card("Ten-fourteen.", [[["Ten-fourteen.", K]]], cur, hold_after=0.25)
cur = card("Eleven-thirty-eight.", [[["Eleven-thirty-eight.", K]]], cur, hold_after=0.28)
cur = card("Funny how every minute feels either too early to begin,",
           [[["Funny how every minute feels", W]], [["either ", W], ["too early to begin,", K]]], cur, hold_after=0.3)
cur = card("or already too late to bother.", [[["or already ", W], ["too late to bother.", K]]], cur, hold_after=0.28)
cur = card("The night gets quieter.", [[["The night gets ", W], ["quieter.", K]]], cur, hold_after=0.3)
cur = card("The screen stays blank.", [[["The screen stays ", W], ["blank.", K]]], cur, hold_after=0.35)
# --- beat 5
cur = card("Midnight.", [[["Midnight.", K]]], cur, hold_after=0.3)
cur = card("Zero-zero-zero-one.", [[["Zero-zero-zero-one.", K]]], cur, hold_after=0.28)
cur = card("Missed again.", [[["Missed again.", K]]], cur, hold_after=0.3)
cur = card("For a second, my hand reaches for the phone...",
           [[["For a second, my ", W], ["hand reaches", K]], [["for the phone...", W]]], cur, hold_after=0.35)
cur = card("then stops.", [[["then ", W], ["stops.", K]]], cur, hold_after=0.3)
cur = card("Nobody remembers what time you started.",
           [[["Nobody remembers", W]], [["what time you started.", K]]], cur, hold_after=0.4)
# --- beat 6
cur = card("Just the messy first line.", [[["Just the ", W], ["messy first line.", K]]], cur, hold_after=0.2)
cur = card("Start ugly.", [[["Start ", W], ["ugly.", K]]], cur, hold_after=0.1)
cur = card("Start late.", [[["Start ", W], ["late.", K]]], cur, hold_after=0.1)
cur = card("Start at twelve-oh-two.", [[["Start at ", W], ["twelve-oh-two.", K]]], cur, hold_after=0.55)
# merge tiny gaps between cards so a card can stay up until the next lands
for i, c in enumerate(cards):
    nxt = cards[i + 1] if i + 1 < len(cards) else None
    if nxt is not None and nxt["start"] - c["end"] <= 0.42:
        c["end"] = round(nxt["start"] - 0.02, 3)
    if i == len(cards) - 1:
        c["end"] = TOTAL - 0.25

# ------------------------------------------------------------ audio / action cues
r = {}
def at(phrase, k=0):
    return find(phrase)[1] if k == 0 else find(phrase)[2]

cue_requests = [
    ("clock_tick_1", span("That's a weird")[0] - 0.3, 0.05),
    ("glance_clock", span("That's a weird")[0] - 0.25, 0.25),      # eyes lift to clock
    ("lean_back", span("I'll wait until")[0] - 0.2, 0.45),
    ("phone_notify", span("Maybe check two")[0] - 0.5, 0.10),
    ("scroll_1", span("One short video")[0] - 0.05, 0.35),
    ("scroll_2", span("Maybe check two")[0] - 0.1, 0.4),
    ("desk_tap", span("organize my desk")[0] - 0.05, 0.05),
    ("shrug", span("Well, nine-oh-two")[0] - 0.25, 0.4),
    ("phone_pickup", span("Okay, nine-thirty")[0] - 0.45, 0.3),
    ("dim_1", span("Ten-fourteen")[0] - 0.2, 2.0),
    ("dim_2", span("Eleven-thirty-eight")[0] - 0.2, 2.0),
    ("midnight_tick", span("Midnight")[0] - 0.15, 0.08),
    ("hand_reach", span("my hand reaches")[0] - 0.3, 0.45),
    ("hand_stop", span("then stops")[0] - 0.15, 0.35),
    ("phone_set", span("then stops")[1] + 0.25, 0.08),
    ("lean_forward", span("Just the messy")[0] - 0.45, 0.4),
    ("type_1", span("messy first line")[1] + 0.05, 0.1),
    ("type_2", span("Start ugly")[0] - 0.05, 0.1),
    ("type_3", span("Start late")[0] - 0.05, 0.1),
    ("type_4", span("Start at twelve")[0] - 0.05, 0.1),
    ("chord", span("Start at twelve")[1] - 0.1, 3.0),
]
cues = [{"id": i, "at": round(a, 3), "dur": d} for i, a, d in cue_requests]

# ---------------------------------------------------------------- HUD segments
hud = [
    {"start": 0.0, "end": 9.0, "time": "20:03", "progress": 0.0},
    {"start": 9.0, "end": 9.15, "time": "20:24", "progress": 0.0},
    {"start": 9.15, "end": 13.4, "time": "20:24", "progress": 0.0, "spin": True},
    {"start": 13.4, "end": 19.0, "time": "20:48", "progress": 0.0},
    {"start": 19.0, "end": 29.0, "time": "21:02", "progress": 0.0},
    {"start": 29.0, "end": 29.1, "time": "22:14", "progress": 0.0},
    {"start": 29.1, "end": 31.2, "time": "22:14", "progress": 0.0},
    {"start": 31.2, "end": 40.0, "time": "23:38", "progress": 0.0},
    {"start": 40.0, "end": 51.0, "time": "00:01", "progress": 0.0},
    {"start": 51.0, "end": 60.0, "time": "00:02", "progress": 1.0},
]

# --------------------------------------------------------------- clock hands
# minutes after 00:00 for the wall clock (day clock, wraps at 24h)
def minutes(h, m):
    return h * 60 + m

clock_keys = [
    {"t": 0.0, "m": minutes(20, 3)},
    {"t": 9.0, "m": minutes(20, 3)},
    {"t": 9.3, "m": minutes(20, 24)},
    {"t": 13.4, "m": minutes(20, 24), "spin": True},
    {"t": 19.0, "m": minutes(20, 48)},
    {"t": 19.4, "m": minutes(21, 2)},
    {"t": 29.0, "m": minutes(21, 2)},
    {"t": 29.3, "m": minutes(22, 14)},
    {"t": 31.2, "m": minutes(22, 14)},
    {"t": 40.0, "m": minutes(23, 38)},
    {"t": 51.0, "m": minutes(24, 2)},
    {"t": 60.0, "m": minutes(24, 2)},
]

out = {
    "version": 1,
    "fps": 30,
    "width": 1920,
    "height": 1080,
    "durationInFrames": 1800,
    "durationSeconds": TOTAL,
    "voDuration": VO_DUR,
    "voice": T["voice"],
    "beats": beats,
    "captions": cards,
    "cues": cues,
    "hud": hud,
    "clockKeys": clock_keys,
}
p = ROOT / "src/data/timeline.json"
p.parent.mkdir(parents=True, exist_ok=True)
p.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("cards:", len(cards), "cues:", len(cues))
for c in cards:
    print(f"{c['id']:>3} {c['start']:6.2f}-{c['end']:6.2f} ({c['end']-c['start']:.2f}s)  {c['phrase']}")
