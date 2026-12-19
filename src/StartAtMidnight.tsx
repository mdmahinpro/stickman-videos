import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Audio,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { getWorldState, STAGE_H, STAGE_W } from "./animation";
import { CaptionsOverlay, fontFaceCss, FONT_FAMILY, HudOverlay } from "./Overlay";
import { DeskLayer, DustMotes, PhoneComponent, RoomBackdrop } from "./room";
import { Stickman } from "./Stickman";
import { TIMELINE } from "./timeline";

const FONT_LOAD_TIMEOUT_MS = 2500;

const useFontsReady = (): boolean => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const handle = delayRender("Loading Poppins font");
    let done = false;
    const finish = (ok: boolean) => {
      if (done) {
        return;
      }
      done = true;
      clearTimeout(timer);
      if (ok) {
        setReady(true);
      }
      continueRender(handle);
    };
    // Never let a slow or unreachable font file stall playback / rendering:
    // after the timeout we continue with the CSS fallback font stack.
    const timer = setTimeout(() => finish(false), FONT_LOAD_TIMEOUT_MS);
    try {
      const font = new FontFace(FONT_FAMILY, `url(${staticFile("fonts/Poppins-Bold.ttf")}) format("truetype")`, {
        weight: "700",
        style: "normal",
      });
      font
        .load()
        .then((loaded) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (document.fonts as any).add(loaded);
          return (document.fonts as unknown as { ready: Promise<unknown> }).ready;
        })
        .then(() => finish(true))
        .catch(() => finish(false));
    } catch {
      finish(false);
    }
    return () => {
      // unmount safety: release the render handle
      if (!done) {
        done = true;
        clearTimeout(timer);
        continueRender(handle);
      }
    };
  }, []);
  return ready;
};

export const StartAtMidnight: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  useFontsReady();

  const world = getWorldState(t);

  // Camera: a gentle, finite push toward the desk during the ending typing
  // (starts at type_1 - 1.2, settles by chord+1.5) and a small push during the
  // midnight hand moment; identity elsewhere.
  const cueById = (id: string) => TIMELINE.cues.find((c) => c.id === id)?.at ?? 0;
  const typeT = cueById("type_1");
  const chordT = cueById("chord");
  const reachT = cueById("hand_reach");
  const setT = cueById("phone_set");
  const easeInOut = (x: number) => {
    const v = Math.max(0, Math.min(1, x));
    return v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2;
  };
  const push = 0.045 * easeInOut((t - (typeT - 1.2)) / (chordT + 1.5 - (typeT - 1.2)));
  const pushMid = 0.05 * easeInOut((t - (reachT - 0.8)) / 1.2) * (1 - easeInOut((t - (setT + 0.8)) / 1.5));
  const zoom = 1 + push + pushMid;
  const focusX = 500;
  const focusY = 330;
  // gentle handheld-style drift so the frame is never locked still (sub-1% move)
  const bobX = 1.1 * Math.sin(t * 0.71) + 0.55 * Math.sin(t * 1.27 + 0.8);
  const bobY = 0.8 * Math.sin(t * 0.53 + 0.5) + 0.35 * Math.sin(t * 1.10 + 2.1);
  const tx = -(focusX - 480) * (zoom - 1) + bobX;
  const ty = -(focusY - 270) * (zoom - 1) + bobY;

  // Night dim overlay: slightly darken the room (not the UI) as the moon drifts.
  const dimOpacity = world.dim * 0.34;

  return (
    <AbsoluteFill style={{ backgroundColor: "#e7cf9e" }}>
      <style>{fontFaceCss()}</style>
      {/* audio: final mastered mix (voice + music + sfx + ambience) */}
      <Audio src={staticFile("audio/mix.m4a")} />
      {/* SVG stage 1920x1080 from a 960x540 design plane */}
      <AbsoluteFill>
        <svg
          width={STAGE_W}
          height={STAGE_H}
          viewBox="0 0 960 540"
          style={{ position: "absolute", inset: 0 }}
        >
          <defs>
            <filter id="actorHalo" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation={3.2} />
            </filter>
            <filter id="lampWarm" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation={22} />
            </filter>
            {/* vignette + wall light falloff drawn as a soft radial gradient */}
            <radialGradient id="vignette" cx="50%" cy="46%" r="78%">
              <stop offset="0%" stopColor="#1f1a12" stopOpacity="0" />
              <stop offset="68%" stopColor="#1f1a12" stopOpacity="0" />
              <stop offset="100%" stopColor="#1f1a12" stopOpacity="0.34" />
            </radialGradient>
            <linearGradient id="topShade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2d271d" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#2d271d" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="lampPool" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fff0bd" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#fff0bd" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g transform={`translate(${tx} ${ty}) scale(${zoom})`}>
            {/* room backdrop (wallpaper, window, clock, lamp, plant) */}
            <RoomBackdrop
              clockMinutes={world.clockMinutes}
              moonX={world.moonX}
              moonY={world.moonY}
              dim={world.dim}
              lampGlow={world.lamp.glow}
              warmth={world.lamp.warmth}
              t={t}
              ambient={world.ambient}
            />
            {/* floating dust motes in the lamp light */}
            <DustMotes t={t} />
            {/* pendant lamp light pool over the desk, warmer during the ending */}
            <ellipse
              cx={430}
              cy={360}
              rx={300}
              ry={190}
              fill="url(#lampPool)"
              opacity={(0.55 + 0.45 * world.lamp.warmth) * (1 + 0.04 * Math.sin(t * 2.15) + 0.02 * Math.sin(t * 5.3 + 0.9))}
            />
            {/* actor layer */}
            <Stickman actor={world.actor} />
            {/* desk + chair + props in front of the actor where needed:
                chair seat sits under the thighs; desk occludes the lap */}
            <DeskLayer
              mug={world.deskProps.mug}
              pen={world.deskProps.pen}
              typing={world.typing}
              typingPartial={world.typingPartial}
              t={t}
            />
            {/* phone is drawn on the desk, above the desk surface */}
            <PhoneComponent phone={world.phone} />
            {/* the near hand should sit above the phone when holding it */}
            {/* (the stickman's near arm was drawn before the desk; redraw just the near forearm+hand here
                when holding the phone so it appears over the phone) */}
            {world.phone.heldByNear && (
              <g>
                <circle cx={world.actor.nearHand[0]} cy={world.actor.nearHand[1]} r={6.6} fill="#f7f7f4" />
              </g>
            )}
          </g>
          {/* night dim wash drawn over the room but under the UI (keeps captions readable) */}
          <rect x={0} y={0} width={960} height={540} fill="#0b1522" opacity={dimOpacity * 0.9} />
          <rect x={0} y={0} width={960} height={540} fill="url(#vignette)" />
          <rect x={0} y={0} width={960} height={130} fill="url(#topShade)" />
        </svg>
      </AbsoluteFill>
      {/* scaled overlay layer: design-plane positions x2 */}
      <AbsoluteFill style={{ transform: "scale(2)", transformOrigin: "0 0", width: 960, height: 540 }}>
        <CaptionsOverlay t={t} />
        <HudOverlay t={t} />
      </AbsoluteFill>
      {/* subtle film grain overlay */}
      <AbsoluteFill style={{ mixBlendMode: "overlay", opacity: 0.06, pointerEvents: "none" }}>
        <svg width="100%" height="100%">
          <filter id="grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="7" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#grain)" />
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
