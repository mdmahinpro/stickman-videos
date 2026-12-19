// Solid white stickman rendered as SVG paths (design plane 960x540).
// Ports the reference limb()/head() drawing method: tapered filled limbs,
// round ends, then a soft warm halo behind the whole silhouette.
import React from "react";
import { BONES, type ActorState } from "./animation";
import type { Pt } from "./helpers";

const CORE = "#f7f7f4";

interface Sample {
  xy: Pt;
  r: number;
}

/** Reference `limb`: straight bone segments, small rounded joints, round ends. */
function limbPath(points: Pt[], radii: number[], rounding = 0.12): string {
  const samples: Sample[] = [{ xy: points[0], r: radii[0] }];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1];
    const b = points[i];
    const d = points[i + 1];
    const start: Pt = [b[0] + (a[0] - b[0]) * rounding, b[1] + (a[1] - b[1]) * rounding];
    const end: Pt = [b[0] + (d[0] - b[0]) * rounding, b[1] + (d[1] - b[1]) * rounding];
    const r0 = radii[i] + (radii[i - 1] - radii[i]) * rounding;
    const r1 = radii[i] + (radii[i + 1] - radii[i]) * rounding;
    samples.push({ xy: start, r: r0 });
    for (let j = 1; j < 10; j++) {
      const q = j / 9;
      const u = 1 - q;
      samples.push({
        xy: [
          u * u * start[0] + 2 * u * q * b[0] + q * q * end[0],
          u * u * start[1] + 2 * u * q * b[1] + q * q * end[1],
        ],
        r: r0 + (r1 - r0) * q,
      });
    }
  }
  samples.push({ xy: points[points.length - 1], r: radii[radii.length - 1] });

  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < samples.length; i++) {
    const a = samples[Math.max(0, i - 1)].xy;
    const b = samples[Math.min(i + 1, samples.length - 1)].xy;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const { xy, r } = samples[i];
    left.push([xy[0] + nx * r, xy[1] + ny * r]);
    right.push([xy[0] - nx * r, xy[1] - ny * r]);
  }
  const pts = [...left, ...right.reverse()];
  return pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ") + " Z";
}

function circle(c: Pt, r: number): string {
  return `M${c[0] - r},${c[1]} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0 Z`;
}
// (kept for round end-caps if needed; limbs already close with round ends via samples)
void circle;

function headPath(x: number, y: number, r: number, tiltDeg: number): string {
  // gently imperfect round head, tiny side bump, no face or hair
  const q = (tiltDeg * Math.PI) / 180;
  const pt = (a: number, b: number): Pt => [
    x + a * Math.cos(q) - b * Math.sin(q),
    y + a * Math.sin(q) + b * Math.cos(q),
  ];
  const pts: Pt[] = [];
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI * 2) / 72;
    const rr = r * (1 + 0.016 * Math.sin(3 * a) + 0.012 * Math.cos(5 * a));
    pts.push(pt(Math.cos(a) * rr, Math.sin(a) * rr * 0.96));
  }
  return pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ") + " Z";
}

function footPath(foot: Pt): string {
  const [x, y] = foot;
  // rounded shoe pointing right (towards the desk/facing direction)
  return (
    `M${x - 7},${y - 3} Q${x + 3},${y - 3} ${x + 7},${y} Q${x + 17},${y + 1} ${x + 18},${y + 7} ` +
    `Q${x + 18},${y + 9} ${x + 14},${y + 9} L${x - 7},${y + 9} Q${x - 11},${y + 5} ${x - 7},${y - 3} Z`
  );
}

export const Stickman: React.FC<{
  actor: ActorState;
  haloId?: string;
}> = ({ actor, haloId = "actorHalo" }) => {
  const a = actor;
  // Far limbs first, then torso, then near limbs, then head.
  const farLeg = limbPath([a.hip, a.farKnee, a.farFoot], [9.6, 8.2, 7.4]);
  const nearLeg = limbPath([a.hip, a.nearKnee, a.nearFoot], [10.6, 9.0, 7.9]);
  const farArm = limbPath([a.shoulder, a.farElbow, a.farHand], [7.0, 6.9, 6.2]);
  const nearArm = limbPath([a.shoulder, a.nearElbow, a.nearHand], [7.7, 7.4, 6.6]);
  const torso = limbPath([a.neck, a.shoulder, a.hip], [8.8, 10.4, 10.6], 0.18);
  const head = headPath(a.head[0], a.head[1], BONES.headR, a.headTilt);
  // little side bump on the head (reference head())
  const bumpX = a.head[0] - BONES.headR * 0.92;
  const bumpY = a.head[1] + BONES.headR * 0.28;

  return (
    <g>
      {/* warm-white halo behind the silhouette (reference: blur radii 9 and 3.5, strength .12/.24) */}
      <g filter={`url(#${haloId})`} opacity={0.5}>
        <path d={farLeg} fill="#fff8e5" />
        <path d={nearLeg} fill="#fff8e5" />
        <path d={farArm} fill="#fff8e5" />
        <path d={torso} fill="#fff8e5" />
        <path d={nearArm} fill="#fff8e5" />
        <path d={head} fill="#fff8e5" />
        <path d={footPath(a.farFoot)} fill="#fff8e5" />
        <path d={footPath(a.nearFoot)} fill="#fff8e5" />
      </g>
      {/* silhouette: one colour so overlaps read as a single shape */}
      <path d={farLeg} fill={CORE} />
      <path d={nearLeg} fill={CORE} />
      <path d={footPath(a.farFoot)} fill={CORE} />
      <path d={footPath(a.nearFoot)} fill={CORE} />
      <path d={farArm} fill={CORE} />
      <path d={torso} fill={CORE} />
      <path d={head} fill={CORE} />
      <ellipse cx={bumpX} cy={bumpY} rx={3.5} ry={4.5} fill={CORE} />
      <path d={nearArm} fill={CORE} />
      {/* thin outline to keep the white shape defined against light wallpaper */}
      <g fill="none" stroke="#756e64" strokeOpacity={0.32} strokeWidth={0.7}>
        <path d={farLeg} />
        <path d={nearLeg} />
        <path d={farArm} />
        <path d={torso} />
        <path d={head} />
        <path d={nearArm} />
      </g>
    </g>
  );
};
