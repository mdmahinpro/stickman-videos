import json, re, sys
tl = json.load(open("src/data/timeline.json", encoding="utf-8"))
vo = json.load(open("audio-src/vo-script.json", encoding="utf-8"))
script = " ".join(l["text"] for l in vo["lines"]).replace("\u2014", " ").replace("\u2013", " ")
cards = " ".join(c["phrase"] for c in tl["captions"]).replace("\u2014", " ").replace("\u2013", " ")
tok = lambda s: re.findall(r"[a-z0-9']+", s.lower())
a, b = tok(script), tok(cards)
print("script tokens", len(a), "card tokens", len(b), "equal", a == b)
if a != b:
    for i, (x, y) in enumerate(zip(a, b)):
        if x != y:
            print("first diff at", i, x, y)
            break
print("last card", tl["captions"][-1]["start"], tl["captions"][-1]["end"])
for c in tl["captions"]:
    print(c["id"], c["start"], c["end"], "|", c["phrase"])
