import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createRng, isWorldTemplateId } from "@ourspace/core";
import { randomAvatar } from "@ourspace/avatar";
import { App } from "./App";
import { assembleProfile } from "./onboarding/Onboarding";
import { disableStorageWrites, useApp } from "./store";
import { startRouting } from "./navigation";
import { startSession } from "./backend/session";
import "@fontsource/bagel-fat-one/latin-400.css";
import "@fontsource/gochi-hand/latin-400.css";
import "@fontsource-variable/nunito/wght.css";
import "./index.css";
import "./soft.css";
import "./profile/worlds/worlds.css";
import { SoftBackdrop } from "./components/SoftBackdrop";
import { installPaperPop } from "./components/paperPop";
import { installMotion } from "./motion";
import { isNativeApp } from "./native/platform";

// Demo mode: `?demo=1` seeds a sample profile when none exists (handy for
// development and screenshots); `&room=1` jumps into the first gallery.
// Demo visits never write to storage — a demo must not become the browser's
// permanent profile.
const params = new URLSearchParams(window.location.search);
if (params.has("demo")) {
  disableStorageWrites();
  const state = useApp.getState();
  if (!state.profile) {
    state.createProfile(
      assembleProfile(
        "Sam Ellery",
        "samellery",
        "I paint small things very large, and sometimes I record the sounds the paintings make.",
        {
          ...randomAvatar(createRng("ourspace:avatar:v1:samellery")),
          hairStyle: "spiky",
          accessory: "headphones",
          top: "#8a6fc0",
        },
        ["visual", "music"],
        { title: "Neon Receiver — demo signal" },
      ),
    );
  }
  // `&world=river` (or planet, room) previews a profile world.
  const world = params.get("world");
  if (isWorldTemplateId(world)) useApp.getState().updateProfile({ world: { template: world } });
  if (params.has("room")) {
    const firstPhotos = useApp.getState().profile?.modules.find((m) => m.kind === "photos");
    if (firstPhotos) {
      useApp.getState().setScreen({ name: "gallery", moduleId: firstPhotos.id });
    }
  }
}

installPaperPop();
installMotion();
startSession();
startRouting();
// Inside the Android app: back button, sign-in links (kept out of the web bundle).
if (isNativeApp) void import("./native/shell").then((m) => m.installNativeShell());

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("index.html is missing #root");
}

createRoot(rootElement).render(
  <StrictMode>
    <SoftBackdrop />
    <App />
  </StrictMode>,
);
