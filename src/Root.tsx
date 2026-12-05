import React from "react";
import { Composition } from "remotion";
import { NaniShort, NANI_FRAMES } from "./Nani";

export const Root: React.FC = () => (
  <>
    <Composition
      id="NaniB2"
      component={NaniShort}
      durationInFrames={NANI_FRAMES}
      fps={30}
      width={1080}
      height={1920}
    />
  </>
);
