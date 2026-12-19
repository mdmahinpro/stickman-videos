// Scene and character state as a pure function of time t (seconds).
// All cue times come from src/data/timeline.json (same cues as audio).
import { cueAt, TIMELINE } from "./timeline";
import { clamp, ease, fast, hump, lerp, polar, pulse, rad, solve2, ptLerp, type Pt } from "./helpers";

export const STAGE_W = 1920;
export const STAGE_H = 1080;

// World coordinate system: a 960 x 540 design plane scaled x2 for 1920x1080.
export const S = 2;

// Layout anchors (design units, 960x540 stage)
export const LAYOUT = {
  actor: { x: 352, floorY: 486, hipY: 470 },
  desk: { topY: 404, left: 300, right: 760 },
  clock: { x: 100, y: 452, r: 23 },
  window: { x0: 610, y0: 118, x1: 910, y1: 400 },
};

// Fixed bone lengths (design units)
export const BONES = {
  torso: 104,
  headNeck: 44,
  upperArm: 52,
  forearm: 56,
  thigh: 62,
  shin: 58,
  headR: 33,
};

export interface ActorState {
  hip: Pt;
  shoulder: Pt;
  head: Pt;
  neck: Pt;
  nearElbow: Pt;
  nearHand: Pt;
  farElbow: Pt;
  farHand: Pt;
  nearKnee: Pt;
  nearFoot: Pt;
  farKnee: Pt;
  farFoot: Pt;
  headTilt: number;
}

export interface DeskProps {
  mug: { x: number; y: number; lift: number; tilt: number };
  pen: { x: number; y: number; angle: number; lift: number };
  crumbs: number;
}

export interface PhoneState {
  x: number;
  y: number;
  angle: number; // degrees
  flip: number; // 0 = screen up, 1 = face down
  screenOn: number;
  scroll: number; // scroll offset of feed in px (design units)
  notify: number; // notification glow pulse 0..1
  heldByNear: boolean;
}

export interface LampState {
  warmth: number; // 0..1
  glow: number;
}

export interface WorldState {
  t: number;
  actor: ActorState;
  phone: PhoneState;
  deskProps: DeskProps;
  lamp: LampState;
  clockMinutes: number; // minutes after midnight (0..1440+)
  dim: number; // 0..1 room darkening (moon phase)
  moonX: number; // design px within window
  moonY: number;
  typing: number; // number of visible typed lines 0..5
  typingPartial: number; // progress of current line being typed 0..1
  progressFill: number; // 0..1 amber progress underline fill
  screenBlank: number; // laptop screen content 0..1
  lampPulse: number;
  chairCreak: number;
  /** Ambient (always-on, smooth) motion layers */
  ambient: AmbientState;
}

export interface AmbientState {
  breath: number; // design px offset of the breathing cycle
  lampSwayDeg: number; // pendant air-sway in degrees
  lampFlicker: number; // 0.9..1.1 luminous wobble
  curtainSwayDeg: number; // curtain hem sway
  curtainSway2Deg: number;
  plantSwayDeg: number;
  moonBob: number; // vertical moon bob in design px
  starTime: number;
  core: number; // 0..1 glow of the laptop screen core
  dustPhase: number;
}

const C = {
  notify: () => cueAt("phone_notify").at,
  scroll1: () => cueAt("scroll_1"),
  scroll2: () => cueAt("scroll_2"),
  deskTap: () => cueAt("desk_tap").at,
  shrug: () => cueAt("shrug").at,
  pickup: () => cueAt("phone_pickup").at,
  dim1: () => cueAt("dim_1").at,
  dim2: () => cueAt("dim_2").at,
  reach: () => cueAt("hand_reach").at,
  stop: () => cueAt("hand_stop").at,
  phoneSet: () => cueAt("phone_set").at,
  leanFwd: () => cueAt("lean_forward").at,
  type1: () => cueAt("type_1").at,
  type2: () => cueAt("type_2").at,
  type3: () => cueAt("type_3").at,
  type4: () => cueAt("type_4").at,
  chord: () => cueAt("chord").at,
  glance: () => cueAt("glance_clock").at,
  leanBack: () => cueAt("lean_back").at,
};

// Key anchors on the desk surface (design units)
const DESK = {
  surfaceY: 400,
  mugHome: [556, 396] as Pt,
  penHome: [500, 404] as Pt,
  phoneHome: [438, 400] as Pt, // lying flat on desk (face-up)
};

// Seated pose geometry
const SEAT = {
  hip: [330, 462] as Pt,
  foot: [392, 484] as Pt,
  farFoot: [360, 484] as Pt,
  knee: [392, 424] as Pt,
};

/** Torso lean angle (degrees; -90 = upright, more negative = leaning back/left, toward -60 = leaning forward/right). */
function torsoAngle(t: number): number {
  const leanBackStart = C.leanBack();
  // Lean back during "I'll wait until nine" (beat 1), returning before the phone beat.
  const backAmt = ease((t - leanBackStart) / 0.42) * (1 - ease((t - (leanBackStart + 2.6)) / 0.8));
  const shrug = Math.sin(Math.PI * clamp((t - C.shrug()) / 0.55)) * 3;
  const pickLean = ease((t - C.pickup() + 0.3) / 0.5) * (1 - ease((t - 27.6) / 1.2));
  const fwd = ease((t - C.leanFwd()) / 0.5) * (1 - 0.15 * ease((t - 55) / 4));
  const slump = ease((t - 19.0) / 0.6) * (1 - ease((t - 20.6) / 0.8));
  let angle = -86; // slight forward working hunch
  angle -= 4 * slump; // slumps slightly back/left
  angle -= 12 * backAmt; // leans back (left)
  angle += 2 * shrug;
  angle += 3 * pickLean; // small forward for the phone
  angle += 26 * fwd; // leans forward over the keyboard to type
  angle += 1.1 * Math.sin(t * 1.45 + 0.2); // subtle breathing sway
  return angle;
}

/** Clock minutes, interpolated from strictly non-decreasing keyframes. */
function clockMinutesAt(t: number): number {
  const keys = TIMELINE.clockKeys;
  if (t <= keys[0].t) {
    return keys[0].m;
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t <= b.t) {
      if (a.spin) {
        // accelerating spin from a.m to b.m across the gap
        return lerp(a.m, b.m, fast((t - a.t) / (b.t - a.t)));
      }
      return lerp(a.m, b.m, ease((t - a.t) / Math.max(0.0001, b.t - a.t)));
    }
  }
  return keys[keys.length - 1].m;
}

export function getWorldState(t: number): WorldState {
  const glanceT = C.glance();
  const leanBackT = C.leanBack();
  const notifyT = C.notify();
  const s1 = C.scroll1();
  const s2 = C.scroll2();
  const deskTapT = C.deskTap();
  const shrugT = C.shrug();
  const pickT = C.pickup();
  const dim1 = C.dim1();
  const dim2 = C.dim2();
  const reachT = C.reach();
  const stopT = C.stop();
  const setT = C.phoneSet();
  const leanFwdT = C.leanFwd();
  const type1T = C.type1();
  const type2T = C.type2();
  const type3T = C.type3();
  const type4T = C.type4();
  const chordT = C.chord();

  // ---- dimming: room darkens during the night, one step per moon drift
  const dim = clamp(ease((t - dim1) / 2.2) * 0.45 + ease((t - dim2) / 2.2) * 0.55);

  // ---- clock
  const clockMinutes = clockMinutesAt(t);

  // ---- torso / body
  const leanAngle = torsoAngle(t);
  // continuous breathing (visible, but secondary to the story beats)
  const breath = 2.4 * Math.sin(t * 1.45) + 0.6 * Math.sin(t * 2.3 + 0.6);
  const hip: Pt = [SEAT.hip[0] + breath * 0.12, SEAT.hip[1] + breath * 0.38];
  const shoulder = polar(hip, BONES.torso, rad(leanAngle));

  // ---- head: clock glance, desk glance, phone look, typing nod + gentle idle drift
  const lookAtClock = pulse(t, glanceT, 0.9, 0.18) * 0.9;
  const lookAtDesk = pulse(t, deskTapT, 1.4, 0.2) * 0.35;
  const lookAtPhone =
    (ease((t - pickT + 0.2) / 0.4) * (1 - ease((t - 27.4) / 1.0)) + pulse(t, notifyT, 1.2, 0.2) * 0.6);
  const headBias = -10 * lookAtClock + 12 * lookAtDesk + 10 * clamp(lookAtPhone);
  // slow "looking around" drift so the head never freezes; bigger while resting
  const idleHead = 3.2 * Math.sin(t * 0.62 + 0.7) + 1.3 * Math.sin(t * 1.45 + 0.3);
  const headAngle = rad(leanAngle - 6 + headBias + idleHead);
  const headBase = polar(shoulder, BONES.headNeck, headAngle);
  const typingActive = t > type1T - 0.15 && t < type4T + 2.4;
  const typingAmt0 = ease((t - (leanFwdT + 0.35)) / 0.5) * (1 - ease((t - 58.6) / 1.2));
  const typeNod = typingActive ? 1.5 * Math.sin((t - type1T) * 7.5) * typingAmt0 : 0;
  const head: Pt = [headBase[0] + breath * 0.2, headBase[1] + typeNod * 0.4 + breath * 0.75];
  const neck: Pt = ptLerp(head, shoulder, 0.27);

  // ---- seated legs (fixed lengths; hip -> knee -> foot), with a quiet toe-tap
  const footTap = hump((((t * 1.6) % 1) + 1) % 1) * 2.4;
  const nearFoot: Pt = [SEAT.foot[0], SEAT.foot[1] - footTap];
  const farFoot: Pt = [SEAT.farFoot[0], SEAT.farFoot[1]];
  const nearKnee: Pt = [SEAT.knee[0], SEAT.knee[1] - footTap * 0.35];
  const farKnee: Pt = [SEAT.knee[0] - 26, SEAT.knee[1] - 2];

  // ---- shoulders (near arm in front, far arm behind the torso)
  const nearShoulder: Pt = [shoulder[0] + 6, shoulder[1] + 4];
  const farShoulder: Pt = [shoulder[0] - 8, shoulder[1] + 2];

  // Resting hand positions on the desk (they breathe with the body)
  const restNear: Pt = [DESK.mugHome[0] - 70, DESK.surfaceY - 6 + breath * 0.3];
  const restFar: Pt = [DESK.penHome[0] - 46, DESK.surfaceY - 4 + breath * 0.25];

  // Phone positions
  const phoneScrollPos: Pt = [462, 360];
  const phoneFaceDownPos: Pt = [442, 400];

  // ------------------------------------------------------------------
  // Phone timeline (far/left hand holds the phone, near/right hand scrolls)
  //   beat 2: lift ~9.45-9.85, scroll during scroll_1 and scroll_2, put down 11.92-12.35
  //   beat 3: lift pickT-0.45 .. pickT-0.05, hold, put down 27.4-27.85
  //   beat 5: hand hovers (reach), pauses, then flips the phone face-down by ~45.5
  // ------------------------------------------------------------------
  const lift2Start = 9.45;
  const lift2End = 9.85;
  const down2Start = 11.92;
  const down2End = 12.35;
  const down3Start = 27.4;
  const down3End = 27.85;
  const lifting2 = t >= lift2Start && t < lift2End;
  const holdingPhone = t >= lift2End && t < down2Start;
  const puttingDown2 = t >= down2Start && t < down2End;
  const lifting3 = t >= pickT - 0.45 && t < pickT - 0.05;
  const holdingAgain = t >= pickT - 0.05 && t < down3Start;
  const puttingDown3 = t >= down3Start && t < down3End;

  const phone: PhoneState = {
    x: DESK.phoneHome[0],
    y: DESK.phoneHome[1],
    angle: 0,
    flip: 0,
    screenOn: 0,
    scroll: 0,
    notify: pulse(t, notifyT, 1.6, 0.12),
    heldByNear: false,
  };
  const scrollAmt =
    (t > s1.at ? Math.min(1, (t - s1.at) / s1.dur) : 0) * (t < s2.at ? 1 : 0) +
    (t > s2.at ? Math.min(1, (t - s2.at) / s2.dur) : 0) * 0.8;

  if (lifting2 || holdingPhone) {
    const q = lifting2 ? ease((t - lift2Start) / (lift2End - lift2Start)) : 1;
    phone.x = lerp(DESK.phoneHome[0], phoneScrollPos[0], q);
    phone.y = lerp(DESK.phoneHome[1], phoneScrollPos[1], q) - Math.sin(Math.PI * q) * 14;
    phone.angle = lerp(0, 12, q);
    phone.screenOn = q;
    // keep the feed drifting slowly while held so it never looks frozen
    phone.scroll = 30 * clamp(scrollAmt) + 12 + (holdingPhone ? 5.5 * (t - lift2End) : 0);
    phone.flip = 0;
    phone.heldByNear = true;
  } else if (puttingDown2) {
    const q = ease((t - down2Start) / (down2End - down2Start));
    phone.x = lerp(phoneScrollPos[0], DESK.phoneHome[0], q);
    phone.y = lerp(phoneScrollPos[1], DESK.phoneHome[1], q) - Math.sin(Math.PI * q) * 10;
    phone.angle = lerp(12, 0, q);
    phone.screenOn = 1 - q;
  } else if (lifting3 || holdingAgain) {
    const q = lifting3 ? ease((t - (pickT - 0.45)) / 0.4) : 1;
    phone.x = lerp(DESK.phoneHome[0], phoneScrollPos[0] + 4, q);
    phone.y = lerp(DESK.phoneHome[1], phoneScrollPos[1] + 2, q) - Math.sin(Math.PI * q) * 12;
    phone.angle = lerp(0, 12, q);
    phone.screenOn = q;
    phone.scroll = 42 + (holdingAgain ? 4.5 * (t - pickT) : 0);
    phone.flip = 0;
    phone.heldByNear = true;
  } else if (puttingDown3) {
    const q = ease((t - down3Start) / (down3End - down3Start));
    phone.x = lerp(phoneScrollPos[0] + 4, DESK.phoneHome[0], q);
    phone.y = lerp(phoneScrollPos[1] + 2, DESK.phoneHome[1], q) - Math.sin(Math.PI * q) * 8;
    phone.angle = lerp(12, 0, q);
    phone.screenOn = 1 - q;
  }

  // Midnight reach / pause / flip face-down
  const hoverStart = reachT - 0.55;
  const flipStart = stopT + 0.1;
  const flipEnd = stopT + 0.62;
  const setEnd = setT + 0.45;
  let nearOverride: Pt | null = null;
  const hoverPt: Pt = [DESK.phoneHome[0] + 16, DESK.phoneHome[1] - 44];
  if (t >= hoverStart && t < setEnd) {
    const approach = ease((t - hoverStart) / 0.55);
    if (t < flipStart) {
      // hand hovers above the phone; the phone stays on the desk, lit dimly
      phone.screenOn = 0.85 * ease((t - hoverStart) / 0.5) * (1 - ease((t - (reachT + 0.25)) / 1.1)) + 0.08;
      phone.x = DESK.phoneHome[0];
      phone.y = DESK.phoneHome[1];
      phone.flip = 0;
      phone.angle = 0;
      nearOverride = ptLerp(restNear, hoverPt, approach);
    } else {
      // grasp, flip face-down, settle on desk
      const flipQ = ease((t - flipStart) / (flipEnd - flipStart));
      const downQ = ease((t - (flipEnd - 0.15)) / (setEnd - (flipEnd - 0.15)));
      phone.x = lerp(DESK.phoneHome[0], phoneFaceDownPos[0], downQ);
      phone.y = lerp(DESK.phoneHome[1], phoneFaceDownPos[1], downQ) - Math.sin(Math.PI * flipQ) * 10 * (1 - downQ);
      phone.angle = lerp(0, 8, flipQ) * (1 - downQ * 0.5);
      phone.flip = flipQ;
      phone.screenOn = Math.max(0, 0.85 * (1 - flipQ));
      phone.heldByNear = flipQ > 0.05 && flipQ < 1;
      const gripPt: Pt = [phone.x + 14, phone.y - 18];
      // blend from hover to grip over the first 0.15 s of the flip
      nearOverride = ptLerp(hoverPt, gripPt, ease((t - flipStart) / 0.15));
    }
  } else if (t >= setEnd) {
    // rested face-down for the remaining night and ending
    phone.x = phoneFaceDownPos[0];
    phone.y = phoneFaceDownPos[1];
    phone.angle = 4;
    phone.flip = 1;
    phone.screenOn = 0;
    phone.heldByNear = false;
  }

  // ------------------------------------------------------------------ hand targets
  let nearTarget: Pt = restNear;
  let farTarget: Pt = restFar;

  // Smooth blend for the phone-holding pose so hands ease in/out instead of snapping.
  const blend = (a: number, b: number, c: number, d: number) =>
    ease((t - a) / Math.max(0.001, b - a)) * (1 - ease((t - c) / Math.max(0.001, d - c)));
  const holdBlend = Math.max(
    blend(lift2Start, lift2Start + 0.25, down2Start - 0.05, down2End),
    blend(pickT - 0.45, pickT - 0.2, down3Start - 0.05, down3End)
  );
  if (holdBlend > 0.0005) {
    const swipe = (c: { at: number; dur: number }) => t >= c.at && t <= c.at + c.dur;
    let scrollT: Pt = [phoneScrollPos[0] + 16, phoneScrollPos[1] + 14];
    if (swipe(s1) || swipe(s2)) {
      const c = t >= s2.at ? s2 : s1;
      const q = (t - c.at) / c.dur;
      scrollT = [
        phoneScrollPos[0] + 16 + 10 * Math.sin(Math.PI * q),
        phoneScrollPos[1] + 30 - 26 * q,
      ];
    }
    nearTarget = ptLerp(nearTarget, scrollT, holdBlend);
    farTarget = ptLerp(farTarget, [phoneScrollPos[0] - 34, phoneScrollPos[1] + 26], holdBlend);
  }

  // Beat 2 desk tidy: near hand tidies the mug, far hand the pen
  const tidyMug = ease((t - deskTapT) / 0.5) * (1 - ease((t - 15.6) / 0.9));
  const tidyPen = ease((t - deskTapT - 0.25) / 0.5) * (1 - ease((t - 15.5) / 0.9));
  if (tidyMug > 0.001) {
    nearTarget = ptLerp(nearTarget, [DESK.mugHome[0] - 14, DESK.mugHome[1] - 26], tidyMug);
  }
  if (tidyPen > 0.001) {
    farTarget = ptLerp(farTarget, [DESK.penHome[0] - 10, DESK.penHome[1] - 18], tidyPen);
  }

  // Shrug: hands open outward briefly
  const shrugPulse = hump((t - shrugT) / 0.55);
  if (shrugPulse > 0) {
    nearTarget = [nearTarget[0] + 18 * shrugPulse, nearTarget[1] - 10 * shrugPulse];
    farTarget = [farTarget[0] - 16 * shrugPulse, farTarget[1] - 8 * shrugPulse];
  }

  // Midnight hand override
  if (nearOverride) {
    nearTarget = nearOverride;
  }

  // Beat 6 typing: both hands alternate on the keyboard
  const typingAmt = ease((t - (leanFwdT + 0.15)) / 0.5) * (1 - ease((t - 58.6) / 1.2));
  if (typingAmt > 0.001) {
    const tap = Math.sin(t * 19) * 1.5 * Math.abs(Math.sin(t * 7.5));
    nearTarget = ptLerp(nearTarget, [DESK.penHome[0] + 40, DESK.surfaceY - 14 + tap], typingAmt);
    farTarget = ptLerp(farTarget, [DESK.penHome[0] + 18, DESK.surfaceY - 14 - tap], typingAmt);
  }

  // Solve arms with fixed bone lengths
  const nearSol = solve2(nearShoulder, nearTarget, BONES.upperArm, BONES.forearm, 1);
  const farSol = solve2(farShoulder, farTarget, BONES.upperArm, BONES.forearm, 1);
  const nearElbow: Pt = nearSol.joint;
  const nearHand: Pt = nearSol.end;
  const farElbow: Pt = farSol.joint;
  const farHand: Pt = farSol.end;

  // ---- desk props: mug and pen moved during the tidy
  const mugLift = hump((t - (deskTapT + 0.1)) / 0.9) * 16;
  const mugMove = ease((t - deskTapT) / 0.9) * (1 - ease((t - 15.6) / 0.9));
  const mug: DeskProps["mug"] = {
    x: DESK.mugHome[0] + mugMove * -52,
    y: DESK.mugHome[1] - mugLift,
    lift: mugLift / 16,
    tilt: hump((t - (deskTapT + 0.1)) / 0.9) * 8,
  };
  const penMove = ease((t - (deskTapT + 0.25)) / 0.8) * (1 - ease((t - 15.5) / 0.8));
  const penLift = hump((t - (deskTapT + 0.25)) / 0.7) * 10;
  const pen: DeskProps["pen"] = {
    x: DESK.penHome[0] - penMove * 36,
    y: DESK.penHome[1] - penLift,
    angle: -22 + penMove * 12,
    lift: penLift / 10,
  };
  const crumbs = 0.0;

  // ---- lamp warmth: warms during the ending
  const warmth = ease((t - (chordT - 3.5)) / 5.5);
  const lampGlow = 1 + 0.35 * warmth + 0.15 * pulse(t, chordT, 3.2, 0.4);

  // ---- typing lines
  const linesAt = [type1T, type2T, type3T, type4T];
  let typing = 0;
  let typingPartial = 0;
  for (let i = 0; i < linesAt.length; i++) {
    if (t >= linesAt[i]) {
      typing = i + 1;
      const dur = i === linesAt.length - 1 ? 0.9 : 0.45;
      typingPartial = clamp((t - linesAt[i]) / dur);
    }
  }
  if (t >= type4T + 2.3) {
    typingPartial = 1;
  }

  // ---- progress underline fill: lights up during the ending
  const progressFill = ease((t - (type1T + 0.25)) / (chordT + 2.2 - type1T - 0.25));

  // ---- laptop screen: blank until typing
  const screenBlank = 1 - clamp(typing / 4 + typingPartial * 0.2);

  // ---- moon drifts across the window during the night (29..40)
  const moonDrift = ease((t - 29.0) / 11.0);
  const moonX = lerp(700, 840, moonDrift);
  const moonY = lerp(190, 150, moonDrift) - Math.sin(Math.PI * moonDrift) * 18;

  const chairCreak = pulse(t, leanBackT, 0.5, 0.05) + pulse(t, leanFwdT, 0.5, 0.05);

  // ---- ambient (always-on) motion: subtle air/lamp/curtain/plant/moon life
  const ambient: AmbientState = {
    breath,
    lampSwayDeg: 1.05 * Math.sin(t * 0.72 + 0.4) + 0.32 * Math.sin(t * 1.9 + 0.7),
    lampFlicker: 1 + 0.045 * Math.sin(t * 2.15) + 0.022 * Math.sin(t * 5.3 + 0.9),
    curtainSwayDeg: 0.9 * Math.sin(t * 0.68 + 0.3) + 0.35 * Math.sin(t * 1.42),
    curtainSway2Deg: 0.75 * Math.sin(t * 0.61 + 1.1) + 0.3 * Math.sin(t * 1.33 + 0.5),
    plantSwayDeg: 1.9 * Math.sin(t * 0.82) + 0.6 * Math.sin(t * 1.7 + 0.4),
    moonBob: 1.6 * Math.sin(t * 0.5) + 0.5 * Math.sin(t * 1.1),
    starTime: t,
    core: 0.55 + 0.45 * Math.sin(t * 2.9) * 0.5 + 0.55 * clamp(0.5 + 0.5 * Math.sin(t * 1.3 + 0.6)),
    dustPhase: t,
  };

  return {
    t,
    actor: {
      hip,
      shoulder,
      head,
      neck,
      nearElbow,
      nearHand,
      farElbow,
      farHand,
      nearKnee,
      nearFoot,
      farKnee,
      farFoot,
      headTilt: lookAtClock * -6 + (typingActive ? 2 : 0) + idleHead * 0.6,
    },
    phone,
    deskProps: { mug, pen, crumbs },
    lamp: { warmth, glow: lampGlow * ambient.lampFlicker },
    clockMinutes,
    dim,
    moonX,
    moonY,
    typing,
    typingPartial,
    progressFill,
    screenBlank,
    lampPulse: pulse(t, chordT, 3.0, 0.5),
    chairCreak,
    ambient,
  };
}
