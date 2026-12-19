# Start at Midnight — B10 "Slice of Life" stickman video (Remotion)

A 60-second (1800 frames @ 30 fps, 1920x1080) stickman video in the B10
"Slice of Life" look, built with Remotion using 100% code-drawn SVG art.

## Composition

- **ID:** `StartAtMidnight`
- **Size:** 1920 x 1080, 30 fps, 1800 frames (60.0 s)
- Registered in `src/Root.tsx`; rendered by `src/StartAtMidnight.tsx`.

### Preview / render

```console
npm i --loglevel=error
npx remotion studio                      # scrub the timeline
npx remotion render StartAtMidnight out/start-at-midnight.mp4
npx remotion render StartAtMidnight out/preview-20s.mp4 --frames=0-599   # 20 s opening preview
```

#### Browser download fails (ECONNRESET from remotion.media)

If `remotion render` stops with `Could not download Chrome Headless Shell ... ECONNRESET`,
install the browser with the resumable installer — it retries with HTTP Range resume and
falls back to Google's chrome-for-testing CDN, then writes Remotion's cache layout so
renders never download again:

```console
node scripts/browser-ensure.mjs          # or: npm run browser-ensure
```

#### Studio-free web preview (recommended behind proxies / Daytona signed URLs)

Remotion Studio's UI calls its own `/api/*` endpoints (source history, props,
registry checks). Behind a proxy or on a remote sandbox without the headless
browser those calls can fail when you press Play. Use the self-contained
Player page instead — it has **no API calls**, serves everything from the same
origin with relative paths, and plays with sound:

```console
npm run web-preview -- --port 3001        # -> http://localhost:3001/
```

On Daytona: start it in the sandbox (e.g. `node scripts/web-preview.mjs --port 3001`)
and open a signed preview URL for port 3001. For Studio itself on a sandbox,
run `npx remotion browser ensure` once so its Render button has a browser.

A 20 s sample render on the sandbox bypasses the browser UI entirely:

```console
python daytona_video_runner.py render-sample --composition StartAtMidnight --pull
```

## Story beats (from `src/data/timeline.json`)

| Time | HUD | Beat |
| --- | --- | --- |
| 0:00–0:09 | `20:03 \| 0%` | sits at the desk, blank laptop, glances at the wall clock, leans back |
| 0:09–0:19 | `20:24 → 20:48 \| 0%` | scrolls phone, tidies mug & pen while the clock hands spin |
| 0:19–0:29 | `21:02 \| 0%` | clock crosses 9:00→9:02, slumps, shrugs, picks the phone back up |
| 0:29–0:40 | `22:14 → 23:38 \| 0%` | moon drifts across the window, room dims, laptop stays blank |
| 0:40–0:51 | `00:01 \| 0%` | midnight; hand reaches, pauses, flips the phone face-down |
| 0:51–1:00 | `00:02 \| 1%` | leans forward, types; lines appear, progress fills, lamp warms |

## Audio

Final mix: `public/audio/mix.m4a` (48 kHz stereo AAC, -14 LUFS, -1.5 dBTP):
voiceover (edge-tts `en-US-AndrewNeural`) + original procedural score, SFX
(clock ticks, chime, scroll, desk tap, keyboard, phone thud) and night ambience.
Stems: `public/audio/stem-*.m4a`; raw word-boundary timings in
`audio-src/tts/` (`timings.json`, `words.json`).

Regenerate (Windows-friendly scripts, Python 3 + numpy/scipy + edge-tts + ffmpeg):

```console
python audio-src/edge_tts_narrate.py audio-src/vo-script.json audio-src/tts
python audio-src/build_timeline.py
python audio-src/build_audio.py
```

`build_timeline.py` turns the edge-tts word boundaries into the caption cards,
HUD segments, clock keyframes and action cues that both picture and audio use.

## Files

- `src/animation.ts` — whole scene/character state as a function of time (fixed bone
  lengths, 2-bone IK arms, phone/mug/pen/clock/typing phases driven by the cue timeline).
- `src/room.tsx` — code-drawn B10 room (striped wallpaper + diamonds, wainscot, plank
  floor, pendant lamp, ticking wall clock, framed painting, plant, night window with
  drifting moon + skyline, desk/chair/laptop/mug/pen/phone).
- `src/Stickman.tsx` — solid white rounded stickman with warm halo.
- `src/Overlay.tsx` — top-center Poppins Bold captions (white base, amber keywords,
  drop shadow, short pop-in/settle) and the dark-navy pill HUD with live
  `TIME | PROGRESS` counters and amber progress underline.
- `public/fonts/Poppins-Bold.ttf` (SIL OFL, license in `OFL-Poppins.txt`).
