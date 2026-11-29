import { lazy, Suspense } from "react";
import type { AvatarStageProps } from "./AvatarStage";

// three.js is most of the app's download. Loading the avatar stage on demand
// lets the page's text and layout appear first; the stage already fades in
// once its shaders are ready, so an empty placeholder keeps that same feel.
const AvatarStage = lazy(() => import("./AvatarStage").then((m) => ({ default: m.AvatarStage })));

export function LazyAvatarStage(props: AvatarStageProps) {
  return (
    <Suspense fallback={<div className="avatar-stage-placeholder" aria-hidden="true" />}>
      <AvatarStage {...props} />
    </Suspense>
  );
}
