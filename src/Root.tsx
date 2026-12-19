import { Composition } from "remotion";
import { StartAtMidnight } from "./StartAtMidnight";
import { TIMELINE } from "./timeline";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="StartAtMidnight"
        component={StartAtMidnight}
        durationInFrames={TIMELINE.durationInFrames}
        fps={TIMELINE.fps}
        width={TIMELINE.width}
        height={TIMELINE.height}
      />
    </>
  );
};
