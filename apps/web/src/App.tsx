import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { useBackdrop } from "./components/SoftBackdrop";
import { AccountGateway } from "./account/AccountGateway";
import { Onboarding } from "./onboarding/Onboarding";
import { ProfilePage } from "./profile/ProfilePage";
import { usePublicProfile } from "./data/directory";
import { useApp } from "./store";
import { withTransition } from "./navigation";
import { cloudEnabled } from "./backend/client";
import { claimLocalProfile, useSession } from "./backend/session";
import { ClaimSpace } from "./account/ClaimSpace";
import { Compass } from "./components/Compass";
import { TitleCard } from "./components/TitleCard";

// The walkable 3D worlds are the heaviest code in the app. Load each one only
// when someone actually enters it, so the first visit on a phone stays light.
const GalleryPage = lazy(() =>
  import("./gallery/GalleryPage").then((m) => ({ default: m.GalleryPage })),
);
const RavePage = lazy(() => import("./rave/RavePage").then((m) => ({ default: m.RavePage })));
const DiscoveryPage = lazy(() =>
  import("./discovery/DiscoveryPage").then((m) => ({ default: m.DiscoveryPage })),
);
const CirclesPage = lazy(() =>
  import("./circles/CirclesPage").then((m) => ({ default: m.CirclesPage })),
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
    <>
      <Loading>
        <Screens />
      </Loading>
      {/* Outside the Suspense boundary, so a lazy screen loading in does not
          unmount the map or cut a title card short. */}
      <MapWhenHome />
      <TitleCard />
    </>
  );
}

function Screens() {
  const profile = useApp((s) => s.profile);
  const signedOut = useApp((s) => s.signedOut);
  const screen = useApp((s) => s.screen);
  const [creating, setCreating] = useState(false);
  const ownerId = useApp((s) => s.ownerId);
  const session = useSession();

  // Full-screen 3D scenes cover the paper backdrop, so let it rest there.
  const covered = ["gallery", "rave", "discovery", "visitorGallery", "visitorRave"].includes(
    screen.name,
  );
  useEffect(() => useBackdrop.setState({ hidden: covered }), [covered]);

  // Each screen settles the backdrop's layers into its own arrangement, and the
  // sheets slide there when you move between screens.
  const layout = creating
    ? 1
    : screen.name === "visitor"
      ? 3 + ([...screen.username].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 5)
      : !profile || signedOut
        ? 0
        : 2;
  useEffect(() => useBackdrop.setState({ layout }), [layout]);

  // Other people's spaces are public: a shared link opens without an account.
  if (screen.name === "visitor") return <VisitorProfilePage username={screen.username} />;
  if (screen.name === "visitorGallery") {
    return <VisitorRoom kind="gallery" username={screen.username} moduleId={screen.moduleId} />;
  }
  if (screen.name === "visitorRave") {
    return <VisitorRoom kind="rave" username={screen.username} moduleId={screen.moduleId} />;
  }

  // Creation must win over the existing-profile route. This also lets a
  // signed-out user deliberately replace the one local account supported in v0.
  if (cloudEnabled) {
    if (session.status === "loading") return <main className="gateway-shell" aria-busy="true" />;
    if (session.status === "signedOut") {
      return <AccountGateway profile={null} onCreate={() => undefined} />;
    }
    if (creating || (!profile && session.remote === "missing")) {
      return (
        <Onboarding
          onCancel={creating ? () => withTransition(() => setCreating(false)) : undefined}
          onComplete={() => {
            claimLocalProfile();
            setCreating(false);
          }}
        />
      );
    }
    const mine = profile !== null && ownerId === session.userId;
    if (profile && (!mine || session.sync === "usernameTaken") && session.remote === "missing") {
      return (
        <ClaimSpace
          profile={profile}
          taken={mine}
          onStartFresh={() => {
            backupLocalProfile(profile);
            withTransition(() => setCreating(true));
          }}
        />
      );
    }
    if (!mine) {
      // Loading this account's space (or retrying after a network error).
      return <main className="gateway-shell" aria-busy="true" />;
    }
  } else if (creating) {
    return (
      <Onboarding
        onCancel={() => withTransition(() => setCreating(false))}
        onComplete={() => setCreating(false)}
      />
    );
  }
  if (!profile || (signedOut && !cloudEnabled)) {
    return (
      <AccountGateway profile={profile} onCreate={() => withTransition(() => setCreating(true))} />
    );
  }
  if (screen.name === "gallery") return <GalleryPage moduleId={screen.moduleId} />;
  if (screen.name === "rave") return <RavePage moduleId={screen.moduleId} />;
  if (screen.name === "discovery") return <DiscoveryPage resume={screen.resume} />;
  if (screen.name === "circles") return <CirclesPage />;
  return <ProfilePage />;
}

/**
 * The map shows on every screen once you have a space of your own and are
 * signed in, and never over the front door or onboarding.
 */
function MapWhenHome() {
  const profile = useApp((s) => s.profile);
  const signedOut = useApp((s) => s.signedOut);
  const ownerId = useApp((s) => s.ownerId);
  const session = useSession();
  const home = cloudEnabled
    ? session.status === "signedIn" && profile !== null && ownerId === session.userId
    : profile !== null && !signedOut;
  return home ? <Compass /> : null;
}

function backupLocalProfile(profile: unknown) {
  try {
    window.localStorage.setItem("ourspace-local-backup", JSON.stringify(profile));
  } catch {
    // Best effort only.
  }
}

function VisitorRoom({
  kind,
  username,
  moduleId,
}: {
  kind: "gallery" | "rave";
  username: string;
  moduleId: string;
}) {
  const lookup = usePublicProfile(username);
  if (lookup.status === "loading") return <div className="route-loading">finding @{username}…</div>;
  if (lookup.status === "missing") return <VisitorProfilePage username={username} />;
  const Room = kind === "gallery" ? GalleryPage : RavePage;
  return (
    <Room
      moduleId={moduleId}
      profileOverride={lookup.creator.profile}
      returnScreen={{ name: "visitor", username }}
    />
  );
}
