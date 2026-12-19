#!/usr/bin/env python3
"""Windows/portable equivalent of the skill's edge-tts-narrate.mjs.

Synthesizes ONE continuous neural TTS track via edge-tts with WordBoundary
timestamps (true 1x speech, no chopped pauses), pads lead/tail silence and
writes narration.wav + words.json + captions.json + shot bounds.

Usage: python edge_tts_narrate.py <script.json> <output_dir>
"""
import asyncio
import json
import subprocess
import sys
from pathlib import Path

import edge_tts

SR = 48000


def ffprobe_duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        capture_output=True, text=True, check=True).stdout.strip()
    return float(out)


async def synth(text: str, voice: str, rate: str, out_mp3: Path, out_bounds: Path):
    comm = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    words = []
    with open(out_mp3, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append({
                    "word": chunk.get("text", ""),
                    "offsetSec": round(chunk.get("offset", 0) / 1e7, 4),
                    "durSec": round(chunk.get("duration", 0) / 1e7, 4),
                })
    out_bounds.write_text(json.dumps(words, ensure_ascii=False, indent=2), encoding="utf-8")
    return words


def main():
    spec = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    out_dir = Path(sys.argv[2]).resolve()
    voice = spec.get("voice", "en-US-AndrewNeural")
    rate = spec.get("rate", "+0%")
    lead_sec = float(spec.get("leadSec", 0.2))
    tail_sec = float(spec.get("tailSec", 0.5))
    lines = spec.get("lines", [])
    if not lines:
        raise SystemExit("script.json must contain lines")

    audio_dir = out_dir / "tts_lines"
    audio_dir.mkdir(parents=True, exist_ok=True)
    full_text = " ".join(str(l.get("text", "")).strip() for l in lines if l.get("text", "").strip())
    raw_mp3 = audio_dir / "continuous_raw.mp3"
    raw_bounds_json = audio_dir / "continuous_bounds.json"

    raw_bounds = None
    for attempt in range(1, 6):
        try:
            raw_bounds = asyncio.run(synth(full_text, voice, rate, raw_mp3, raw_bounds_json))
            if raw_mp3.exists() and raw_mp3.stat().st_size > 2048 and raw_bounds:
                break
            raise RuntimeError("empty synthesis result")
        except Exception as exc:  # retry transient network failures
            print(f"attempt {attempt} failed: {exc}", file=sys.stderr)
            if attempt == 5:
                raise
            import time
            time.sleep(attempt * 1.5)
    if not raw_bounds:
        raise SystemExit("edge-tts returned 0 words")

    raw_wav = audio_dir / "continuous_raw.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw_mp3),
                    "-ar", str(SR), "-ac", "1", "-c:a", "pcm_s16le", str(raw_wav)], check=True)

    first_offset = raw_bounds[0]["offsetSec"] if raw_bounds else 0.0
    trim_start = max(0.0, min(first_offset - 0.03, 0.25))

    trim_wav = audio_dir / "continuous_trimmed.wav"
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-ss", f"{trim_start:.4f}", "-i", str(raw_wav),
        "-ar", str(SR), "-ac", "1",
        "-af", "areverse,silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,areverse",
        "-c:a", "pcm_s16le", str(trim_wav)], check=True)
    lead_wav = audio_dir / "lead.wav"
    tail_wav = audio_dir / "tail.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i",
                    f"anullsrc=r={SR}:cl=mono", "-t", f"{lead_sec}", str(lead_wav)], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i",
                    f"anullsrc=r={SR}:cl=mono", "-t", f"{tail_sec}", str(tail_wav)], check=True)
    list_path = audio_dir / "concat.txt"
    list_path.write_text("\n".join([f"file '{lead_wav.as_posix()}'",
                                    f"file '{trim_wav.as_posix()}'",
                                    f"file '{tail_wav.as_posix()}'"]), encoding="utf-8")
    narration_wav = out_dir / "narration.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0",
                    "-i", str(list_path), "-ar", str(SR), "-ac", "1",
                    "-c:a", "pcm_s16le", str(narration_wav)], check=True)

    total_dur = round(ffprobe_duration(narration_wav), 3)
    shift = lead_sec - trim_start
    words = []
    for i, w in enumerate(raw_bounds):
        start = round(max(0.0, w["offsetSec"] + shift), 3)
        end = round(min(total_dur, start + max(0.06, w["durSec"])), 3)
        words.append({
            "index": i,
            "word": str(w["word"] or ""),
            "clean": "".join(ch for ch in str(w["word"] or "").lower() if ch.isalnum() or ch == "'"),
            "start": start,
            "end": end,
        })

    # Map declared lines sequentially onto word tokens for caption/shot bounds.
    def norm_tokens(txt: str):
        out = []
        for tok in str(txt or "").replace("-", " ").replace("—", " ").replace("–", " ").split():
            clean = "".join(ch for ch in tok.lower() if ch.isalnum() or ch == "'")
            if clean:
                out.append(clean)
        return out

    # Expand hyphenated boundary words into sub-tokens, interpolating their
    # timestamps across the parent duration so each spoken word aligns.
    tokens = []
    for w in words:
        parts = [p for p in str(w["word"] or "").replace("—", "-").replace("–", "-").split("-") if p]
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

    captions = []
    shot_bounds = {}
    wi = 0
    for li, line in enumerate(lines):
        expected = norm_tokens(line.get("text", ""))
        start_idx = wi
        matched = 0
        while wi < len(tokens) and matched < len(expected):
            if not tokens[wi]["clean"]:
                wi += 1
                continue
            matched += 1
            wi += 1
        first_tok = tokens[min(start_idx, len(tokens) - 1)]
        last_tok = tokens[max(start_idx, min(wi - 1, len(tokens) - 1))]
        start = round(first_tok["start"], 3)
        next_tok = tokens[wi] if wi < len(tokens) else None
        if li == len(lines) - 1:
            raw_end = round(min(total_dur - 0.12, last_tok["end"] + 0.18), 3)
        elif next_tok:
            raw_end = round(max(last_tok["end"], (last_tok["end"] + next_tok["start"]) / 2), 3)
        else:
            raw_end = round(last_tok["end"], 3)
        shot_id = int(line.get("shot", li + 1))
        captions.append({"start": start, "end": raw_end, "text": line.get("caption", line.get("text", "")).strip(), "shot": shot_id})
        sb = shot_bounds.setdefault(shot_id, {"shot": shot_id, "start": start, "end": raw_end})
        sb["end"] = raw_end

    ordered = sorted(shot_bounds.values(), key=lambda s: s["shot"])
    shots = []
    for idx, s in enumerate(ordered):
        start = 0 if idx == 0 else round((ordered[idx - 1]["end"] + s["start"]) / 2, 3)
        end = total_dur if idx == len(ordered) - 1 else round((s["end"] + ordered[idx + 1]["start"]) / 2, 3)
        shots.append({"shot": s["shot"], "start": start, "end": end})

    result = {"voice": voice, "rate": rate, "leadSec": lead_sec, "tailSec": tail_sec,
              "duration": total_dur, "words": words, "captions": captions, "shots": shots}
    (out_dir / "timings.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (out_dir / "words.json").write_text(json.dumps(words, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"narration_wav": str(narration_wav), "duration": total_dur,
                      "wordCount": len(words), "captionCount": len(captions), "shotCount": len(shots)}))


if __name__ == "__main__":
    main()
