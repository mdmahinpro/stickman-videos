// Top-center overlay (design units: 960x540 layer scaled 2x by the parent).
// Bold white captions with amber keywords + drop shadow, and a dark-navy pill
// HUD with live TIME | PROGRESS counters and an amber underline directly below.
import React from "react";
import { staticFile } from "remotion";
import { TIMELINE, type CaptionCard, type HudSegment } from "./timeline";
import { clamp, ease } from "./helpers";

export const FONT_FAMILY = "Poppins";

/** Layout constants in design units (960x540 plane). */
export const CAPTION = {
  baseSize: 28,
  kwSize: 31,
  maxRowWidth: 720,
  topY: 40, // center of the caption block for a single row
  lineGap: 36,
  hudTop: 82, // top of the pill, directly below the caption rows
  hudWidth: 360,
  hudHeight: 74,
};

const BASE_COLOR = "#fafafa";
const KW_COLOR = "#ffcf6a";
const INK = "#27231f";

function measureText(text: string, size: number): number {
  // Poppins Bold average glyph advance ~0.60em; good for layout safety checks.
  return text.length * size * 0.6;
}

/** Fit one semantic row: shrink only that row's glyphs slightly (never below 88%). */
function rowScale(row: { text: string; kind: "base" | "kw" }[]): number {
  const width = row.reduce((acc, r) => acc + measureText(r.text, r.kind === "kw" ? CAPTION.kwSize : CAPTION.baseSize), 0);
  if (width <= CAPTION.maxRowWidth) {
    return 1;
  }
  return Math.max(0.88, CAPTION.maxRowWidth / width);
}

interface Span {
  text: string;
  kind: "base" | "kw";
}

function rowSpans(card: CaptionCard): Span[][] {
  return card.rows.map((row) => row.map(([text, kind]) => ({ text, kind })));
}

export const CaptionsOverlay: React.FC<{ t: number }> = ({ t }) => {
  const card = TIMELINE.captions.find((c) => t >= c.start && t < c.end);
  if (!card) {
    return null;
  }
  const rows = rowSpans(card);
  const age = t - card.start;
  const remaining = card.end - t;
  // finite entrance pop (reference b10_captions: 1.055 -> ~1 -> settle), then rest
  const enterDur = Math.min(0.42, card.end - card.start);
  const a = age / enterDur;
  let scale = 1;
  if (a < 0.4) {
    scale = 1.055 - 0.155 * Math.pow(1 - a / 0.4, 2);
  } else if (a < 1) {
    // continuous from the 1.055 at a=0.4 down to 1.0 at a=1
    scale = 1 + 0.055 * Math.pow((1 - a) / 0.6, 2);
  }
  const alpha = ease(age / 0.12) * (remaining < 0.1 ? clamp(remaining / 0.1) : 1);
  const translateY = (1 - ease(age / 0.16)) * 6;
  const twoRows = rows.length === 2;
  const blockTop = twoRows ? CAPTION.topY - CAPTION.lineGap * 0.5 : CAPTION.topY;

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        width: 960,
        top: 0,
        height: 0,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: 960,
          transform: `translateY(${translateY}px) scale(${scale})`,
          transformOrigin: "50% 30%",
          opacity: alpha,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        {rows.map((row, ri) => {
          const fit = rowScale(row);
          return (
            <div
              key={ri}
              style={{
                display: "flex",
                justifyContent: "center",
                whiteSpace: "pre",
                lineHeight: 1,
                position: "absolute",
                top: blockTop + ri * CAPTION.lineGap,
                left: 0,
                width: 960,
              }}
            >
              {row.map((span, si) => {
                const isKw = span.kind === "kw";
                const size = (isKw ? CAPTION.kwSize : CAPTION.baseSize) * fit;
                return (
                  <span
                    key={si}
                    style={{
                      fontFamily: `'${FONT_FAMILY}', sans-serif`,
                      fontWeight: 700,
                      fontSize: size,
                      color: isKw ? KW_COLOR : BASE_COLOR,
                      WebkitTextStroke: `${Math.max(1.2, size * 0.05)}px ${INK}`,
                      paintOrder: "stroke fill",
                      textShadow: "0 2px 6px rgba(0,0,0,0.55), 0 1px 2px rgba(0,0,0,0.45)",
                      letterSpacing: 0.15,
                    }}
                  >
                    {span.text}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export function hudSegmentAt(t: number): HudSegment {
  const seg = TIMELINE.hud.find((h) => t >= h.start && t < h.end);
  return seg ?? TIMELINE.hud[TIMELINE.hud.length - 1];
}

export const HudOverlay: React.FC<{ t: number }> = ({ t }) => {
  const seg = hudSegmentAt(t);
  const progress = clamp(seg.progress);
  const timeText = seg.time;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        width: 960,
        top: CAPTION.hudTop,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          position: "relative",
          width: CAPTION.hudWidth,
          height: CAPTION.hudHeight,
        }}
      >
        {/* dark-navy rounded pill */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: CAPTION.hudHeight / 2,
            background: "#111d26",
            border: "1.2px solid #59636a",
            boxShadow: "0 6px 16px rgba(0,0,0,0.35)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            paddingLeft: 22,
            paddingRight: 22,
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              flex: 1,
              textAlign: "center",
              fontFamily: `'${FONT_FAMILY}', sans-serif`,
              fontWeight: 700,
              fontSize: 22,
              color: BASE_COLOR,
              letterSpacing: 0.6,
              whiteSpace: "nowrap",
            }}
          >
            {timeText}
          </div>
          <div style={{ width: 1.2, height: 28, background: "#53616a", opacity: 0.75 }} />
          <div
            style={{
              flex: 1,
              textAlign: "center",
              fontFamily: `'${FONT_FAMILY}', sans-serif`,
              fontWeight: 700,
              fontSize: 22,
              color: BASE_COLOR,
              letterSpacing: 0.6,
              whiteSpace: "nowrap",
            }}
          >
            {Math.round(progress * 100)}%
          </div>
          {/* thin amber progress underline */}
          <div
            style={{
              position: "absolute",
              left: 30,
              right: 30,
              bottom: 12,
              height: 4,
              borderRadius: 2,
              background: "#344652",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${progress * 100}%`,
                height: "100%",
                background: "#ffcb60",
                borderRadius: 2,
                boxShadow: progress > 0 ? "0 0 6px rgba(255,203,96,0.65)" : "none",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

/** Font loading helper: return an @font-face rule pointing at the bundled Poppins file. */
export function fontFaceCss(): string {
  const url = staticFile("fonts/Poppins-Bold.ttf");
  return `@font-face { font-family: '${FONT_FAMILY}'; src: url('${url}') format('truetype'); font-weight: 700; font-style: normal; }`;
}
