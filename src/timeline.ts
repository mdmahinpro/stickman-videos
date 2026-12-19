export type RowSpan = [text: string, kind: "base" | "kw"];

export interface CaptionCard {
  id: string;
  start: number; // seconds
  end: number;
  rows: RowSpan[][];
  phrase: string;
  voiceStart: number | null;
  voiceEnd: number | null;
}

export interface Beat {
  id: string;
  start: number;
  end: number;
  hud: { time: string; progress: number };
  title: string;
}

export interface Cue {
  id: string;
  at: number;
  dur: number;
}

export interface HudSegment {
  start: number;
  end: number;
  time: string;
  progress: number;
  spin?: boolean;
}

export interface ClockKey {
  t: number;
  m: number; // minutes after midnight (0..1440)
  spin?: boolean;
}

export interface Timeline {
  version: number;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  durationSeconds: number;
  voDuration: number;
  voice: string;
  beats: Beat[];
  captions: CaptionCard[];
  cues: Cue[];
  hud: HudSegment[];
  clockKeys: ClockKey[];
}

import raw from "./data/timeline.json";

export const TIMELINE = raw as unknown as Timeline;

export const cueAt = (id: string): Cue => {
  const c = TIMELINE.cues.find((x) => x.id === id);
  if (!c) {
    throw new Error(`Missing cue: ${id}`);
  }
  return c;
};
