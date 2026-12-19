// Room backdrop in the 960x540 design plane (rendered inside an svg viewBox 0 0 960 540).
// All coordinates are design units; the stage is scaled 2x for 1920x1080.
import React from "react";
import { LAYOUT } from "./animation";
import type { AmbientState } from "./animation";

const INK = "#574735";
const CORE = "#f7f7f4";

/** Mix two "#rrggbb" colours (q in [0,1]). */
const mixHex = (a: string, b: string, q: number): string => {
  const v = Math.max(0, Math.min(1, q));
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return (
    "#" +
    pa
      .map((x, i) => Math.round(x + (pb[i] - x) * v).toString(16).padStart(2, "0"))
      .join("")
  );
};

const Clock: React.FC<{ minutes: number; t: number }> = ({ minutes, t }) => {
  const cx = LAYOUT.clock.x;
  const cy = LAYOUT.clock.y;
  const r = 25;
  const h = ((minutes / 60) % 12) + 12; // hours on 12h dial
  const minuteAngle = ((minutes % 60) / 60) * 360;
  const hourAngle = (h % 12) * 30 + (minutes % 60) * 0.5;
  // smooth sweeping second hand (continuous, never a frozen tick)
  const secondAngle = (((t * 6) % 360) + 360) % 360;
  const hand = (angleDeg: number, length: number, width: number, color: string) => {
    const a = (angleDeg - 90) * (Math.PI / 180);
    return (
      <line
        x1={cx}
        y1={cy}
        x2={cx + Math.cos(a) * length}
        y2={cy + Math.sin(a) * length}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
      />
    );
  };
  return (
    <g>
      <circle cx={cx} cy={cy} r={r + 3} fill="#92724f" stroke={INK} strokeWidth={1.2} />
      <circle cx={cx} cy={cy} r={r - 2} fill="#f3e8cb" stroke={INK} strokeWidth={0.8} />
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i * 30 - 90) * (Math.PI / 180);
        return (
          <circle
            key={i}
            cx={cx + Math.cos(a) * (r - 8)}
            cy={cy + Math.sin(a) * (r - 8)}
            r={i % 3 === 0 ? 1.1 : 0.7}
            fill="#88785a"
          />
        );
      })}
      {hand(hourAngle, 11, 1.9, "#3b372e")}
      {hand(minuteAngle, 16, 1.2, "#3b372e")}
      {hand(secondAngle, 18, 0.5, "#b0703a")}
      <circle cx={cx} cy={cy} r={1.8} fill="#3b372e" />
    </g>
  );
};

const Window: React.FC<{
  moonX: number;
  moonY: number;
  dim: number;
  t: number;
  moonBob: number;
  curtainL: number;
  curtainR: number;
}> = ({ moonX, moonY, dim, t, moonBob, curtainL, curtainR }) => {
  const { x0, y0, x1, y1 } = LAYOUT.window;
  const w = x1 - x0;
  const h = y1 - y0;
  // A soft night gradient, deepening smoothly with dim (no hard colour switch).
  const top = mixHex("#141f2e", "#0e1826", dim);
  const mid = mixHex("#233346", "#1c2b3f", dim);
  const low = mixHex("#3d5064", "#33465a", dim);
  const my = moonY + moonBob;
  const ridge = (pts: string) => (
    <path d={pts} fill="#243444" stroke="none" />
  );
  const stars = [
    [640, 150], [700, 142], [772, 160], [838, 148], [866, 196], [628, 210], [744, 206],
    [802, 188], [868, 238], [660, 232],
  ];
  return (
    <g>
      {/* deep reveal */}
      <rect x={x0 - 12} y={y0 - 8} width={w + 30} height={h + 26} rx={2} fill="#322923" opacity={0.27} />
      <rect x={x0 - 15} y={y0 - 12} width={w + 18} height={h + 22} rx={2} fill="#5d4936" stroke="#282723" strokeWidth={1.5} />
      <rect x={x0 - 10} y={y0 - 7} width={w + 8} height={h + 14} rx={1} fill="#1c2426" stroke="#282723" strokeWidth={1} />
      <rect x={x0 - 7} y={y0 - 4} width={w + 2} height={h + 8} rx={1} fill="#c1ad84" stroke="#262c2b" strokeWidth={1} />
      {/* glass */}
      <defs>
        <linearGradient id="nightSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={top} />
          <stop offset="55%" stopColor={mid} />
          <stop offset="100%" stopColor={low} />
        </linearGradient>
        <clipPath id="windowClip">
          <rect x={x0} y={y0} width={w} height={h} />
        </clipPath>
      </defs>
      <g clipPath="url(#windowClip)">
        <rect x={x0} y={y0} width={w} height={h} fill="url(#nightSky)" />
        {stars.map(([sx, sy], i) => (
          <circle
            key={i}
            cx={sx}
            cy={sy}
            r={i % 3 === 0 ? 0.9 : 0.6}
            fill="#bdcbd0"
            opacity={0.42 + 0.32 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 1.9))}
          />
        ))}
        {/* moon with soft halo, gently bobbing and pulsing */}
        <circle cx={moonX} cy={my} r={26 + 1.5 * Math.sin(t * 1.1)} fill="#b9ced5" opacity={0.14 + 0.03 * Math.sin(t * 1.1)} />
        <circle cx={moonX} cy={my} r={13} fill="#b9ced5" opacity={0.2} />
        <circle cx={moonX} cy={my} r={8.5} fill="#d6ddd3" />
        <circle cx={moonX + 2.5} cy={my - 2} r={1.6} fill="#a5b6bb" opacity={0.35} />
        <circle cx={moonX - 3.5} cy={my + 3} r={1.2} fill="#a5b6bb" opacity={0.3} />
        {/* thin cloud bands (slow drift) */}
        <g transform={`translate(${(9 * Math.sin(t * 0.22)).toFixed(2)} 0)`}>
          <path
            d={`M${x0 + 12},${y0 + 70} C${x0 + 80},${y0 + 60} ${x0 + 120},${y0 + 76} ${x0 + 180},${y0 + 66} C${x0 + 210},${y0 + 60} ${x0 + 240},${y0 + 64} ${x0 + 280},${y0 + 60}`}
            stroke="#728596"
            strokeWidth={2}
            fill="none"
            opacity={0.16}
            strokeLinecap="round"
          />
        </g>
        <g transform={`translate(${(7 * Math.sin(t * 0.19 + 1.3)).toFixed(2)} 0)`}>
          <path
            d={`M${x0 + 120},${y0 + 110} C${x0 + 170},${y0 + 102} ${x0 + 220},${y0 + 116} ${x0 + 290},${y0 + 108}`}
            stroke="#728596"
            strokeWidth={2}
            fill="none"
            opacity={0.12}
            strokeLinecap="round"
          />
        </g>
        {/* far skyline */}
        {ridge(
          `M${x0},${y0 + 200} C${x0 + 24},${y0 + 182} ${x0 + 52},${y0 + 196} ${x0 + 86},${y0 + 180} C${x0 + 120},${y0 + 166} ${x0 + 150},${y0 + 186} ${x0 + 190},${y0 + 176} C${x0 + 230},${y0 + 168} ${x0 + 260},${y0 + 182} ${x1},${y0 + 174} L${x1},${y1} L${x0},${y1} Z`
        )}
        {[
          [x0 + 22, y0 + 186, 16, 44], [x0 + 52, y0 + 172, 20, 58], [x0 + 86, y0 + 180, 14, 48],
          [x0 + 116, y0 + 168, 24, 64], [x0 + 154, y0 + 176, 16, 52], [x0 + 186, y0 + 164, 20, 66],
          [x0 + 222, y0 + 174, 18, 54], [x0 + 254, y0 + 168, 22, 60], [x0 + 288, y0 + 178, 16, 50],
        ].map(([bx, by, bw, bh], i) => (
          <g key={i}>
            <rect x={bx} y={by} width={bw} height={bh} fill="#293945" />
            <polygon points={`${bx - 1},${by} ${bx + bw * 0.53},${by - 7} ${bx + bw + 1},${by}`} fill="#24333e" />
            {i % 2 === 0 && <rect x={bx + 4} y={by + 10} width={2.2} height={3.2} fill="#c5b282" opacity={0.5} />}
            {i % 3 === 0 && <rect x={bx + bw - 7} y={by + 22} width={2.2} height={3.2} fill="#c5b282" opacity={0.42} />}
            {i % 4 === 1 && <rect x={bx + 3} y={by + 32} width={2.2} height={3.2} fill="#c5b282" opacity={0.4} />}
          </g>
        ))}
        {/* near street/houses */}
        <polygon points={`${x0 + 100},${y0 + 262} ${x0 + 20},${y0 + 240} ${x0 + 0},${y0 + 262} ${x0 + 0},${y1} ${x0 + 100},${y1}`} fill="#1c292f" />
        <polygon points={`${x0 - 2},${y0 + 244} ${x0 + 20},${y0 + 220} ${x0 + 104},${y0 + 242} ${x0 + 100},${y0 + 250} ${x0 + 20},${y0 + 228} ${x0 - 2},${y0 + 250}`} fill="#101a22" />
        <rect x={x0 + 34} y={y0 + 256} width={6} height={10} fill="#ddb67c" opacity={0.9} />
        <rect x={x0 + 58} y={y0 + 262} width={6} height={10} fill="#aa9b75" opacity={0.85} />
        <rect x={x0 + 22} y={y0 + 282} width={6} height={10} fill="#bba578" opacity={0.8} />
        <polygon points={`${x0 + 190},${y0 + 238} ${x0 + 220},${y0 + 214} ${x0 + 240},${y0 + 230} ${x0 + 240},${y1} ${x0 + 190},${y1}`} fill="#10191e" />
        <polygon points={`${x0 + 184},${y0 + 238} ${x0 + 220},${y0 + 206} ${x0 + 240},${y0 + 222} ${x0 + 240},${y0 + 232} ${x0 + 220},${y0 + 218} ${x0 + 190},${y0 + 244}`} fill="#080f16" />
        <rect x={x0 + 202} y={y0 + 250} width={10} height={12} fill="#b28a57" />
        <rect x={x0 + 203} y={y0 + 251} width={8} height={10} fill="#dfb77b" />
        <line x1={x0 + 207} y1={y0 + 251} x2={x0 + 207} y2={y0 + 261} stroke="#3d3930" strokeWidth={0.8} />
        <line x1={x0 + 203} y1={y0 + 256} x2={x0 + 211} y2={y0 + 256} stroke="#3d3930" strokeWidth={0.7} />
        {/* street */}
        <polygon points={`${x0 + 120},${y0 + 280} ${x0 + 132},${y0 + 280} ${x0 + 170},${y1} ${x0 + 70},${y1}`} fill="#34434b" opacity={0.9} />
        {/* glass reflections */}
        <polygon points={`${x0 + 1},${y0 + 1} ${x0 + 18},${y0 + 1} ${x0 + 1},${y0 + 80}`} fill="#a4bbc5" opacity={0.05} />
        <line x1={x0 + 6} y1={y0 + 4} x2={x0 + 34} y2={y0 + 4} stroke="#a4bbc5" strokeWidth={0.8} opacity={0.16} />
      </g>
      {/* mullions */}
      <rect x={x0 + w / 2 - 3.5} y={y0} width={7} height={h} fill="#161e23" />
      <rect x={x0 + w / 2 - 3.5} y={y0} width={3.5} height={h} fill="#c5ba9a" stroke="#594f3e" strokeWidth={0.6} />
      <line x1={x0 + w / 2 - 1.8} y1={y0 + 1} x2={x0 + w / 2 - 1.8} y2={y1 - 1} stroke="#f0d6a2" strokeWidth={0.8} opacity={0.6} />
      <rect x={x0} y={y0 + h * 0.52} width={w} height={7} fill="#111a20" />
      <rect x={x0} y={y0 + h * 0.52} width={w} height={4} fill="#c3b797" stroke="#594f3e" strokeWidth={0.65} />
      <line x1={x0 + 1} y1={y0 + h * 0.52 + 1} x2={x1 - 1} y2={y0 + h * 0.52 + 1} stroke="#e4cea5" strokeWidth={0.7} opacity={0.6} />
      {/* sill and curtain rod */}
      <rect x={x0 - 17} y={y1 + 6} width={w + 34} height={10} fill="#ccb389" stroke="#342f28" strokeWidth={1.2} />
      <line x1={x0 - 15} y1={y1 + 8} x2={x1 + 13} y2={y1 + 8} stroke="#f2dba8" strokeWidth={1.2} />
      <line x1={x0 - 22} y1={y0 - 20} x2={x1 + 22} y2={y0 - 20} stroke="#785a3e" strokeWidth={3} strokeLinecap="round" />
      <circle cx={x0 - 22} cy={y0 - 20} r={3} fill="#866348" />
      <circle cx={x1 + 22} cy={y0 - 20} r={3} fill="#866348" />
      {/* curtains (gently swaying from the rod) */}
      <g transform={`rotate(${curtainL.toFixed(3)} ${x0 + 2} ${y0 - 15})`}>
        <path
          d={`M${x0 - 18},${y0 - 15} L${x0 + 12},${y0 - 15} C${x0 + 9},${y0 + 40} ${x0 + 10},${y0 + 80} ${x0 - 2},${y0 + 120} L${x0 + 4},${y1 + 8} L${x0 - 24},${y1 + 14} L${x0 - 21},${y0 - 15} Z`}
          fill="#a56452"
          stroke="#49362e"
          strokeWidth={1.1}
        />
        <path
          d={`M${x0 - 10},${y0 - 14} L${x0 + 12},${y0 - 15} C${x0 + 9},${y0 + 40} ${x0 + 10},${y0 + 80} ${x0 - 2},${y0 + 120} L${x0 + 4},${y1 + 8} L${x0 - 8},${y1 + 9} L${x0 - 12},${y0 + 120} C${x0 + 2},${y0 + 80} ${x0 + 1},${y0 + 40} ${x0 - 10},${y0 - 14} Z`}
          fill="#5c3831"
          opacity={0.55}
        />
        {[x0 - 24, x0 - 15, x0 - 6].map((x) => (
          <path key={x} d={`M${x},${y0 - 12} C${x - 1},${y0 + 52} ${x + 2},${y0 + 96} ${x - 3},${y0 + 128}`} stroke="#df9672" strokeWidth={0.8} fill="none" opacity={0.4} />
        ))}
        <line x1={x0 - 20} y1={y0 + 132} x2={x0 - 1} y2={y0 + 128} stroke="#dfb37b" strokeWidth={3} />
      </g>
      <g transform={`rotate(${curtainR.toFixed(3)} ${x1 + 16} ${y0 - 15})`}>
        <path
          d={`M${x1 + 4},${y0 - 15} L${x1 + 28},${y0 - 15} L${x1 + 34},${y1 + 12} L${x1 + 8},${y1 + 8} L${x1 + 16},${y0 + 110} C${x1 + 4},${y0 + 80} ${x1 + 9},${y0 + 40} ${x1 + 4},${y0 - 15} Z`}
          fill="#955541"
          stroke="#49332c"
          strokeWidth={1.1}
        />
        <path
          d={`M${x1 + 4},${y0 - 15} L${x1 + 16},${y0 - 15} C${x1 + 22},${y0 + 40} ${x1 + 14},${y0 + 82} ${x1 + 26},${y0 + 114} L${x1 + 20},${y1 + 10} L${x1 + 8},${y1 + 8} L${x1 + 16},${y0 + 110} C${x1 + 4},${y0 + 80} ${x1 + 9},${y0 + 40} ${x1 + 4},${y0 - 15} Z`}
          fill="#4d302c"
          opacity={0.6}
        />
        {[x1 + 8, x1 + 17, x1 + 24].map((x) => (
          <path key={x} d={`M${x},${y0 - 12} C${x - 3},${y0 + 48} ${x + 1},${y0 + 90} ${x + 3},${y0 + 126}`} stroke="#d58b65" strokeWidth={0.8} fill="none" opacity={0.38} />
        ))}
        <line x1={x1 + 6} y1={y0 + 128} x2={x1 + 26} y2={y0 + 132} stroke="#dfb37b" strokeWidth={3} />
      </g>
    </g>
  );
};

const Plant: React.FC<{ swayDeg: number }> = ({ swayDeg }) => (
  <g>
    <ellipse cx={92} cy={478} rx={34} ry={7} fill="#172021" opacity={0.32} />
    {[
      [88, 440, -19], [85, 420, 21], [83, 462, -26], [87, 390, 11], [87, 452, 27],
    ].map(([x, y, dx], i) => (
      <g key={i} transform={`rotate(${(swayDeg * (0.7 + 0.15 * i) + 0.4 * Math.sin(i * 1.7)).toFixed(3)} 88 472)`}>
        <line x1={88} y1={472} x2={x} y2={y} stroke="#263a2d" strokeWidth={1.6} />
        <path
          d={`M${x},${y + 10} C${x + dx * 1.5},${y + 2} ${x + dx * 1.3},${y - 19} ${x + dx},${y - 23} C${x},${y - 20} ${x - 3},${y - 3} ${x},${y + 10} Z`}
          fill="#344b36"
          stroke="#1c2d25"
          strokeWidth={0.7}
        />
        <path d={`M${x},${y + 4} L${x + dx * 0.65},${y - 12}`} stroke="#79845a" strokeWidth={0.7} opacity={0.4} />
      </g>
    ))}
    <polygon points="68,452 107,452 101,482 74,482" fill="#875238" stroke="#342e26" strokeWidth={1} />
    <polygon points="92,457 107,457 101,482 89,482" fill="#4e392d" opacity={0.62} />
    <rect x={65} y={450} width={45} height={7} rx={2} fill="#ac7551" stroke="#3d3329" strokeWidth={1} />
  </g>
);

const Wallpaper: React.FC = () => {
  // striped wallpaper + subtle diamond pattern (design 960x540; wall band 0..374)
  const stripes = [];
  for (let x = -8; x < 962; x += 33) {
    stripes.push(
      <g key={x}>
        <rect x={x} y={0} width={12} height={374} fill="#d5b579" opacity={0.22} />
        <line x1={x + 15} y1={0} x2={x + 15} y2={374} stroke="#f9e8c2" strokeWidth={1} opacity={0.5} />
      </g>
    );
  }
  const diamonds = [];
  for (let row = 0, y = 30; y < 360; row++, y += 58) {
    for (let x = 20 + (row % 2) * 38; x < 960; x += 77) {
      diamonds.push(
        <g key={`${x}-${y}`} opacity={0.23}>
          <circle cx={x - 3} cy={y} r={1.7} fill="#bc9471" />
          <circle cx={x + 3} cy={y} r={1.7} fill="#bc9471" />
          <circle cx={x} cy={y - 3} r={1.7} fill="#bc9471" />
          <circle cx={x} cy={y + 3} r={1.7} fill="#bc9471" />
          <circle cx={x} cy={y} r={1} fill="#9b8261" opacity={0.9} />
        </g>
      );
    }
  }
  return (
    <g>
      <rect x={0} y={0} width={960} height={540} fill="#ead4a7" />
      {stripes}
      {diamonds}
      {/* framed minimal painting */}
      <rect x={40} y={150} width={108} height={92} fill="#9c7248" stroke={INK} strokeWidth={1.5} />
      <rect x={46} y={156} width={96} height={80} fill="#f0e1bb" stroke={INK} strokeWidth={0.7} />
      <rect x={53} y={163} width={82} height={66} fill="#b1c7bc" />
      <circle cx={112} cy={180} r={7} fill="#e8c478" />
      <path d="M53,215 C80,196 104,208 135,214 L135,229 L53,229 Z" fill="#84976c" />
      <path d="M53,222 C84,210 110,220 135,218 L135,229 L53,229 Z" fill="#6f855c" />
      {/* wainscot: panels, rail and skirting */}
      <rect x={0} y={372} width={960} height={78} fill="#b89564" />
      {Array.from({ length: 17 }).map((_, i) => {
        const x = 8 + i * 56;
        return (
          <g key={i}>
            <rect x={x} y={386} width={40} height={56} fill="#b28c5a" stroke="#9d7c53" strokeWidth={0.8} />
            <line x1={x + 2} y1={388} x2={x + 38} y2={388} stroke="#cfad78" strokeWidth={0.8} />
          </g>
        );
      })}
      <rect x={0} y={370} width={960} height={10} fill="#d0ad79" stroke={INK} strokeWidth={0.8} />
      <rect x={0} y={448} width={960} height={12} fill="#8d6b47" stroke={INK} strokeWidth={1.2} />
      {/* plank floor */}
      <rect x={0} y={460} width={960} height={80} fill="#a87b50" />
      {[478, 494, 512, 530, 544].map((y) => (
        <g key={y}>
          <line x1={0} y1={y} x2={960} y2={y} stroke="#7e5d40" strokeWidth={1} opacity={0.65} />
          <line x1={0} y1={y + 2} x2={960} y2={y + 2} stroke="#d4a46b" strokeWidth={1} opacity={0.33} />
        </g>
      ))}
      {Array.from({ length: 16 }).map((_, i) => {
        const x = -120 + i * 88;
        return <line key={i} x1={480 + (x - 480) * 0.65} y1={460} x2={x} y2={552} stroke="#86613f" strokeWidth={0.9} opacity={0.5} />;
      })}
    </g>
  );
};

const Pendant: React.FC<{ glow: number; warmth: number; swayDeg: number }> = ({ glow, warmth, swayDeg }) => {
  // pendant hangs near the desk, design x=300; it sways gently and its light flickers a little
  const px = 300;
  const light = `rgba(255, ${Math.round(242 - 20 * warmth)}, ${Math.round(188 - 60 * warmth)}, ${(0.09 * glow).toFixed(4)})`;
  const shade = mixHex("#bd9e65", "#c9a468", warmth);
  const inner = mixHex("#f4dda0", "#ffe9ae", warmth);
  const bulb = mixHex("#fff1bb", "#fff4c6", warmth);
  return (
    <g transform={`rotate(${swayDeg.toFixed(3)} ${px} 0)`}>
      <circle cx={px} cy={180} r={210} fill={light} />
      <line x1={px} y1={0} x2={px} y2={96} stroke="#605748" strokeWidth={2.1} />
      <polygon points={`${px - 22},96 ${px + 22},96 ${px + 40},135 ${px - 42},135`} fill={shade} stroke={INK} strokeWidth={1.25} />
      <ellipse cx={px} cy={134} rx={41} ry={6} fill={inner} stroke={INK} strokeWidth={1} />
      <ellipse cx={px} cy={135} rx={21} ry={3.4} fill={bulb} />
      <line x1={px - 18} y1={100} x2={px + 16} y2={100} stroke="#e0c690" strokeWidth={1} opacity={0.7} />
    </g>
  );
};

const DeskAndChair: React.FC<{
  mug: { x: number; y: number; lift: number; tilt: number };
  pen: { x: number; y: number; angle: number; lift: number };
  typing: number;
  typingPartial: number;
  t: number;
}> = ({ mug, pen, typing, typingPartial, t }) => {
  const screenFlicker = 1 + 0.1 * Math.sin(t * 2.7) + 0.04 * Math.sin(t * 6.1 + 0.5);
  // desk at design x 300..760, top y ~400; chair behind actor at x ~250
  return (
    <g>
      {/* chair shadow + chair (behind actor) */}
      <ellipse cx={300} cy={500} rx={70} ry={11} fill="#644f35" opacity={0.17} />
      <ellipse cx={352} cy={497} rx={20} ry={5} fill="#6e5437" opacity={0.18} />
      <ellipse cx={384} cy={500} rx={20} ry={5} fill="#6e5437" opacity={0.18} />
      {/* chair back (left of the actor, visible behind the hip) */}
      <polygon points="232,392 252,390 260,478 242,480" fill="#78836a" stroke={INK} strokeWidth={1.3} />
      <line x1={238} y1={398} x2={244} y2={470} stroke="#58694e" strokeWidth={0.9} />
      <line x1={246} y1={397} x2={252} y2={470} stroke="#58694e" strokeWidth={0.9} />
      {/* seat under the actor's thighs */}
      <polygon points="246,470 360,468 368,478 250,482" fill="#84916f" stroke={INK} strokeWidth={1.25} />
      <polygon points="250,482 260,482 256,506 248,506" fill="#726c50" stroke={INK} strokeWidth={1.2} />
      <polygon points="358,479 366,479 370,506 362,506" fill="#726c50" stroke={INK} strokeWidth={1.2} />
      {/* desk */}
      <polygon points="292,488 330,488 330,520 300,520" fill="#51422f" stroke="#252924" strokeWidth={1.3} />
      <polygon points="746,490 762,490 762,522 750,522" fill="#51422f" stroke="#252924" strokeWidth={1.3} />
      <polygon points="300,404 760,404 754,420 304,420" fill="#715033" stroke="#342c24" strokeWidth={1.2} />
      <polygon points="304,418 754,416 754,422 304,424" fill="#352e25" opacity={0.66} />
      <polygon points="298,398 742,394 764,406 302,410" fill="#cda36a" stroke={INK} strokeWidth={1.3} />
      <line x1={304} y1={408} x2={758} y2={404} stroke="#e2bd82" strokeWidth={0.8} opacity={0.65} />
      {[360, 480, 620].map((x) => (
        <path key={x} d={`M${x - 15},402 C${x},400 ${x + 9},404 ${x + 24},402`} stroke="#ab8151" strokeWidth={0.75} fill="none" opacity={0.55} />
      ))}
      <line x1={302} y1={410} x2={762} y2={406} stroke="#ecc18a" strokeWidth={1} opacity={0.5} />
      {/* table mat under laptop */}
      <ellipse cx={400} cy={400} rx={96} ry={8} fill="#876542" opacity={0.15} />
      {/* laptop: base + screen facing the actor (we see the back of the lid; the screen faces the actor,
          so we show a narrow glowing edge + the back of the lid). */}
      <g>
        {/* base */}
        <polygon points="376,398 470,396 492,406 386,410" fill="#d9d4c4" stroke={INK} strokeWidth={0.9} />
        <polygon points="386,406 490,402 492,406 386,410" fill="#b7b19f" />
        {/* keys row */}
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <rect key={i} x={394 + i * 11} y={400 + (i % 2) * 0.5} width={8} height={3} rx={0.6} fill="#8e8877" opacity={0.8} />
        ))}
        {/* lid tilted back, seen as a trapezoid; the screen glows along the front edge */}
        <polygon points="384,400 470,398 492,344 418,346" fill="#3a4046" stroke="#23272b" strokeWidth={1.1} />
        <polygon points="388,398 466,396 486,348 424,350" fill="#2c3339" />
        {/* screen glow: the front edge facing the actor (bottom) + faint screen content mirror on the lid's inner lip */}
        <line x1={386} y1={400} x2={470} y2={398} stroke="#9fc7e0" strokeWidth={6} opacity={(typing > 0 ? 0.75 : 0.45) * screenFlicker} />
        <line x1={388} y1={400} x2={468} y2={398} stroke="#d8ecf5" strokeWidth={2} opacity={(typing > 0 ? 0.8 : 0.5) * screenFlicker} />
        {/* back-lid highlight */}
        <line x1={424} y1={350} x2={486} y2={348} stroke="#4a5258" strokeWidth={1} opacity={0.6} />
        {/* pencil/typing lines won't be visible on the back; we show typed lines as light glyph
            marks on the lid's little inner screen glimpse */}
        {typing > 0 && (
          <g opacity={0.85}>
            {Array.from({ length: Math.min(4, typing) }).map((_, i) => (
              <g key={i}>
                <rect x={428} y={356 + i * 8} width={34 - i * 5} height={2.2} rx={1} fill="#cfe6f0" opacity={0.75} />
              </g>
            ))}
            {typingPartial > 0 && typing <= 4 && (
              <rect x={428} y={356 + (typing - 1) * 8} width={34 * typingPartial} height={2.2} rx={1} fill="#ffe6b0" />
            )}
          </g>
        )}
      </g>
      {/* mug */}
      <g transform={`translate(${mug.x} ${mug.y}) rotate(${mug.tilt})`}>
        <ellipse cx={0} cy={7} rx={20} ry={3.2} fill="#6d5739" opacity={0.16 + 0.05 * mug.lift} />
        <path d="M-13,-16 L13,-16 L10,4 C9,10 4,12 0,12 C-4,12 -9,10 -10,4 Z" fill="#e9dfbd" stroke={INK} strokeWidth={0.8} />
        <ellipse cx={0} cy={-16} rx={13} ry={4} fill="#d6cba6" stroke={INK} strokeWidth={0.7} />
        <ellipse cx={0} cy={-16} rx={9} ry={2.6} fill="#8a5a3a" />
        {/* handle */}
        <path d="M13,-11 C22,-11 22,2 11,2" stroke={INK} strokeWidth={1.6} fill="none" />
        {/* steam */}
        {mug.lift < 0.6 && (
          <g opacity={0.5 - mug.lift}>
            <path d="M-4,-24 C-8,-32 1,-36 -2,-46" stroke="#f9efcf" strokeWidth={1.4} fill="none" />
            <path d="M4,-22 C8,-29 -1,-33 3,-42" stroke="#f9efcf" strokeWidth={1.2} fill="none" />
          </g>
        )}
      </g>
      {/* pen */}
      <g transform={`translate(${pen.x} ${pen.y}) rotate(${pen.angle})`}>
        <ellipse cx={2} cy={5} rx={14} ry={2.4} fill="#6d5739" opacity={0.16} />
        <line x1={-14} y1={0} x2={14} y2={0} stroke="#2f3a3f" strokeWidth={2.6} strokeLinecap="round" />
        <line x1={8} y1={0} x2={16} y2={0} stroke="#c9a25e" strokeWidth={2.6} strokeLinecap="round" />
        <line x1={-14} y1={-0.6} x2={-10} y2={-0.6} stroke="#6d7a80" strokeWidth={0.8} />
      </g>
      {/* small folded paper */}
      <polygon points="640,394 668,392 678,404 648,407" fill="#e8dfbb" stroke={INK} strokeWidth={0.65} />
      <line x1={648} y1={396} x2={664} y2={395} stroke="#9f775a" strokeWidth={0.6} opacity={0.5} />
    </g>
  );
};

const PhoneLayer: React.FC<{
  phone: { x: number; y: number; angle: number; flip: number; screenOn: number; scroll: number; notify: number };
}> = ({ phone }) => {
  const { x, y, angle, flip, screenOn, scroll, notify } = phone;
  const w = 17;
  const h = 40;
  return (
    <g>
      {/* contact shadow */}
      <ellipse cx={x} cy={y + 2} rx={20} ry={4} fill="#715636" opacity={0.22} />
      {notify > 0 && (
        <circle cx={x} cy={y} r={30 + 8 * (1 - notify)} fill="#ffe6a0" opacity={0.18 * notify} />
      )}
      {/* when face-down, draw the back; else screen */}
      <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${1 - 0.35 * Math.sin(Math.PI * flip)} 1)`}>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={4} fill="#343b39" stroke="#28302c" strokeWidth={1.05} />
        {flip < 0.5 ? (
          <>
            <rect x={-w / 2 + 1.6} y={-h / 2 + 1.8} width={w - 3.2} height={h - 4} rx={2.4} fill="#1d2a33" />
            {screenOn > 0.05 && (
              <g opacity={screenOn}>
                <rect x={-w / 2 + 2.4} y={-h / 2 + 2.6} width={w - 4.8} height={h - 5.8} rx={2} fill="#a7c2ca" />
                {/* feed cards, scrolling */}
                {Array.from({ length: 5 }).map((_, i) => {
                  const cardY = -h / 2 + 4 + i * 9 - (scroll % 9);
                  return (
                    <rect
                      key={i}
                      x={-w / 2 + 3.4}
                      y={cardY}
                      width={w - 6.8}
                      height={7}
                      rx={1.2}
                      fill={["#b8d2d7", "#b68d73", "#8eb1aa", "#c8b989"][i % 4]}
                    />
                  );
                })}
                <rect x={-w / 2 + 2.4} y={-h / 2 + 2.6} width={w - 4.8} height={h - 5.8} rx={2} fill="none" stroke="#0e1519" strokeWidth={1} />
              </g>
            )}
          </>
        ) : (
          <>
            {/* back of phone: camera bump */}
            <rect x={-w / 2 + 2.2} y={-h / 2 + 2.6} width={6} height={9} rx={1.6} fill="#202a2b" />
            <circle cx={-w / 2 + 4.4} cy={-h / 2 + 5.6} r={1.3} fill="#7d8d84" />
            <circle cx={-w / 2 + 4.4} cy={-h / 2 + 9.2} r={1.3} fill="#7d8d84" />
          </>
        )}
      </g>
    </g>
  );
};

/** Slow floating dust motes caught in the warm lamp light (never still). */
export const DustMotes: React.FC<{ t: number }> = ({ t }) => (
  <g>
    {Array.from({ length: 7 }).map((_, i) => {
      const cx = 225 + ((i * 0.37 + 0.13) % 1) * 150 + 16 * Math.sin(t * 0.23 + i * 1.9);
      const cy = 330 - (((t * 5.2 + i * 47) % 175) + 175) % 175;
      const r = 0.65 + 0.35 * (i % 3);
      const a = 0.32 * (0.5 + 0.5 * Math.sin(t * 0.9 + i * 1.3)) * (0.55 + 0.45 * Math.sin(t * 0.37 + i * 0.7 + 1.2));
      return <circle key={i} cx={cx} cy={cy} r={r} fill="#fff3c8" opacity={Math.max(0, a)} />;
    })}
  </g>
);

export const RoomBackdrop: React.FC<{
  clockMinutes: number;
  moonX: number;
  moonY: number;
  dim: number;
  lampGlow: number;
  warmth: number;
  t: number;
  ambient: AmbientState;
}> = ({ clockMinutes, moonX, moonY, dim, lampGlow, warmth, t, ambient }) => {
  return (
    <g>
      <Wallpaper />
      <Window
        moonX={moonX}
        moonY={moonY}
        dim={dim}
        t={t}
        moonBob={ambient.moonBob}
        curtainL={ambient.curtainSwayDeg}
        curtainR={ambient.curtainSway2Deg}
      />
      <Clock minutes={clockMinutes} t={t} />
      <Pendant glow={lampGlow} warmth={warmth} swayDeg={ambient.lampSwayDeg} />
      <Plant swayDeg={ambient.plantSwayDeg} />
    </g>
  );
};

export const DeskLayer: React.FC<{
  mug: { x: number; y: number; lift: number; tilt: number };
  pen: { x: number; y: number; angle: number; lift: number };
  typing: number;
  typingPartial: number;
  t: number;
}> = (p) => <DeskAndChair {...p} />;

export const PhoneComponent: React.FC<{
  phone: { x: number; y: number; angle: number; flip: number; screenOn: number; scroll: number; notify: number };
}> = (p) => <PhoneLayer {...p} />;

export { CORE };
