import json, sys
t = json.load(open(sys.argv[1], encoding="utf-8"))
for w in t["words"]:
    print(f"{w['index']:3d} {w['start']:6.2f} {w['end']:6.2f} {w['word']}")
