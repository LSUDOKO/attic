import { loadFont } from "@remotion/fonts";
import { Composition, staticFile } from "remotion";
import { Film, FPS, lengthOf } from "./Film";
import type { Manifest } from "./manifest";

const font = (family: string, file: string, weight: string) => loadFont({ family, url: staticFile(`capture/fonts/${file}`), weight });
void font("Attic VGA", "attic-vga.woff2", "400");

export function Root() {
  return (
    <Composition
      id="attic-demo"
      component={Film}
      width={1920}
      height={1080}
      fps={FPS}
      durationInFrames={1}
      defaultProps={{ manifest: null as Manifest | null }}
      calculateMetadata={async ({ abortSignal }) => {
        const answer = await fetch(staticFile("capture/manifest.json"), { signal: abortSignal });
        if (!answer.ok) throw new Error("There is nothing to show yet. Start Attic, then run: bun run capture");
        const manifest = (await answer.json()) as Manifest;
        return { props: { manifest }, durationInFrames: lengthOf(manifest) };
      }}
    />
  );
}
