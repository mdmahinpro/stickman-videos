// Small math helpers shared by the scene.

export const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Smoothstep (same family as the reference drawing toolkit's `ease`). */
export const ease = (x: number): number => {
  const v = clamp(x);
  return v * v * (3 - 2 * v);
};

/** Accelerate quickly, brake firmly (reference `fast`). */
export const fast = (x: number): number => {
  const v = clamp(x);
  return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
};

/** Smooth 0→1→0 hump with zero slope at both ends (u in [0,1]); 0 outside. */
export const hump = (u: number): number => {
  const v = clamp(u);
  const s = Math.sin(Math.PI * v);
  return s * s;
};

/** 0 -> 1 -> 0 bell over [start, start+dur] with optional rising edge. */
export const pulse = (t: number, start: number, dur: number, rise = 0.08): number => {
  const age = t - start;
  if (age < -rise || age > dur) {
    return 0;
  }
  return ease((age + rise) / rise) * (1 - ease(Math.max(age, 0) / dur));
};

/** Ease-in-out curve with configurable exponent for gentle arcs. */
export const easeOut = (x: number): number => {
  const v = clamp(x);
  return 1 - Math.pow(1 - v, 3);
};

export const easeIn = (x: number): number => {
  const v = clamp(x);
  return v * v * v;
};

export const deg = (r: number): number => (r * 180) / Math.PI;
export const rad = (d: number): number => (d * Math.PI) / 180;

/** Deterministic pseudo-random in [0,1) keyed by integer. */
export const hash01 = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

export type Pt = [number, number];

export const ptLerp = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

export const ptDist = (a: Pt, b: Pt): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

/**
 * Two-bone IK: returns the elbow/knee joint position for segment lengths
 * (a, b) reaching from origin toward target. If the target is unreachable the
 * returned hand position is clamped onto the reachable circle (like the
 * reference `reach`), never stretching the bones.
 */
export const solve2 = (
  origin: Pt,
  target: Pt,
  a: number,
  b: number,
  bend: 1 | -1 = 1
): { joint: Pt; end: Pt } => {
  const dx = target[0] - origin[0];
  const dy = target[1] - origin[1];
  const dist = Math.hypot(dx, dy) || 1;
  const q = Math.min(1, (a + b - 0.02) / dist);
  const ex = origin[0] + dx * q;
  const ey = origin[1] + dy * q;
  const d = Math.max(0.001, Math.hypot(ex - origin[0], ey - origin[1]));
  const along = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - along * along));
  const ux = (ex - origin[0]) / d;
  const uy = (ey - origin[1]) / d;
  // perpendicular to the bone; bend sign selects left/right elbow branch
  const joint: Pt = [origin[0] + along * ux - bend * h * uy, origin[1] + along * uy + bend * h * ux];
  return { joint, end: [ex, ey] };
};

export const polar = (origin: Pt, length: number, angleRad: number): Pt => [
  origin[0] + length * Math.cos(angleRad),
  origin[1] + length * Math.sin(angleRad),
];

/** Rotate (x, y) around the origin by angle (rad). */
export const rotate = (x: number, y: number, angle: number): Pt => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [x * c - y * s, x * s + y * c];
};
