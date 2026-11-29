import { lazy, Suspense, useState, type ReactNode } from "react";
import { AccountGateway } from "./account/AccountGateway";
import { Onboarding } from "./onboarding/Onboarding";
import { ProfilePage } from "./profile/ProfilePage";
import { getDiscoveryCreator } from "./discovery/catalog";
import { useApp } from "./store";
import { withTransition } from "./navigation";

// The walkable 3D worlds are the heaviest code in the app. Load each one only
// when someone actually enters it, so the first visit on a phone stays light.
const GalleryPage = lazy(() =>
  import("./gallery/GalleryPage").then((m) => ({ default: m.GalleryPage })),
);
const RavePage = lazy(() => import("./rave/RavePage").then((m) => ({ default: m.RavePage })));
const DiscoveryPage = lazy(() =>
  import("./discovery/DiscoveryPage").then((m) => ({ default: m.DiscoveryPage })),
);
const VisitorProfilePage = lazy(() =>
  import("./discovery/VisitorProfilePage").then((m) => ({ default: m.VisitorProfilePage })),
);

function Loading({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="screen-loading" role="status" aria-label="Loading" />}>
      {children}
    </Suspense>
  );
}

export function App() {
  return (
    <Loading>
      <Screens />
    </Loading>
  );
}

function Screens() {
  const profile = useApp((s) => s.profile);
  const signedOut = useApp((s) => s.signedOut);
  const screen = useApp((s) => s.screen);
  const [creating, setCreating] = useState(false);

  // Creation must win over the existing-profile route. This also lets a
  // signed-out user deliberately replace the one local account supported in v0.
  if (creating) {
    return (
      <Onboarding
        onCancel={() => withTransition(() => setCreating(false))}
        onComplete={() => setCreating(false)}
      />
    );
  }
  if (!profile || signedOut) {
    return (
      <AccountGateway profile={profile} onCreate={() => withTransition(() => setCreating(true))} />
    );
  }
  if (screen.name === "gallery") return <GalleryPage moduleId={screen.moduleId} />;
  if (screen.name === "rave") return <RavePage moduleId={screen.moduleId} />;
  if (screen.name === "discovery") return <DiscoveryPage resume={screen.resume} />;
  if (screen.name === "visitor") return <VisitorProfilePage profileId={screen.profileId} />;
  if (screen.name === "visitorGallery") {
    const creator = getDiscoveryCreator(screen.profileId);
    if (creator) {
      return (
        <GalleryPage
          moduleId={screen.moduleId}
          profileOverride={creator.profile}
          returnScreen={{ name: "visitor", profileId: creator.id }}
        />
      );
    }
  }
  if (screen.name === "visitorRave") {
    const creator = getDiscoveryCreator(screen.profileId);
    if (creator) {
      return (
        <RavePage
          moduleId={screen.moduleId}
          profileOverride={creator.profile}
          returnScreen={{ name: "visitor", profileId: creator.id }}
        />
      );
    }
  }
  return <ProfilePage />;
}
