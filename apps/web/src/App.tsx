import { useState } from "react";
import { AccountGateway } from "./account/AccountGateway";
import { Onboarding } from "./onboarding/Onboarding";
import { ProfilePage } from "./profile/ProfilePage";
import { GalleryPage } from "./gallery/GalleryPage";
import { RavePage } from "./rave/RavePage";
import { DiscoveryPage } from "./discovery/DiscoveryPage";
import { VisitorProfilePage } from "./discovery/VisitorProfilePage";
import { usePublicProfile } from "./data/directory";
import { useApp } from "./store";
import { withTransition } from "./navigation";

export function App() {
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
  // Other people's spaces are public: a shared link opens without an account.
  if (screen.name === "visitor") return <VisitorProfilePage username={screen.username} />;
  if (screen.name === "visitorGallery") {
    return <VisitorRoom kind="gallery" username={screen.username} moduleId={screen.moduleId} />;
  }
  if (screen.name === "visitorRave") {
    return <VisitorRoom kind="rave" username={screen.username} moduleId={screen.moduleId} />;
  }
  if (!profile || signedOut) {
    return (
      <AccountGateway profile={profile} onCreate={() => withTransition(() => setCreating(true))} />
    );
  }
  if (screen.name === "gallery") return <GalleryPage moduleId={screen.moduleId} />;
  if (screen.name === "rave") return <RavePage moduleId={screen.moduleId} />;
  if (screen.name === "discovery") return <DiscoveryPage resume={screen.resume} />;
  return <ProfilePage />;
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
