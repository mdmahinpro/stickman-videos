import { createRoot } from "react-dom/client";
import { Player } from "@remotion/player";
import { StartAtMidnight } from "../src/StartAtMidnight";
import { TIMELINE } from "../src/timeline";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Missing #root element");
}

const root = createRoot(rootElement);
root.render(
  <div
    style={{
      position: "fixed",
      inset: 0,
      display: "flex",
      flexDirection: "column",
      background: "#0e0e10",
      color: "#f5f5f5",
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
      padding: 16,
      boxSizing: "border-box",
    }}
  >
    <div style={{ fontSize: 18, fontWeight: 700 }}>
      Start at Midnight · B10 Slice of Life · 1920×1080 · 30 fps · 60 s
    </div>
    <div
      style={{
        width: "min(100vw - 32px, calc((100vh - 90px) * 16 / 9))",
        aspectRatio: "16 / 9",
        background: "#000",
        flex: "none",
      }}
    >
      <Player
        component={StartAtMidnight}
        durationInFrames={TIMELINE.durationInFrames}
        fps={TIMELINE.fps}
        compositionWidth={TIMELINE.width}
        compositionHeight={TIMELINE.height}
        controls
        clickToPlay
        doubleClickToFullscreen={false}
        spaceKeyToPlayOrPause
        acknowledgeRemotionLicense
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  </div>,
);
