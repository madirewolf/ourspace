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
import "./styles/soft.style.css";
import "./styles/night.style.css";
import "./styles/doodle.style.css";
import "./profile/worlds/worlds.css";
import { SoftBackdrop } from "./components/SoftBackdrop";
import { NightBackdrop } from "./components/NightBackdrop";
import { DoodleBackdrop } from "./components/DoodleBackdrop";
import { StyleFilters } from "./styles/StyleFilters";
import { installPaperPop } from "./components/paperPop";
import { installMotion } from "./motion";
import { installStyle, useStyleInfo } from "./styles/useStyle";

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
        { title: "Small hours (demo song)" },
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

installStyle();
installPaperPop();
installMotion();
startSession();
startRouting();

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("index.html is missing #root");
}

createRoot(rootElement).render(
  <StrictMode>
    <StyleFilters />
    <StyleBackdrop />
    <App />
  </StrictMode>,
);

/** The living backdrop belongs to the style; styles without one draw nothing. */
function StyleBackdrop() {
  const backdrop = useStyleInfo().backdrop;
  if (backdrop === "soft") return <SoftBackdrop />;
  if (backdrop === "night") return <NightBackdrop />;
  if (backdrop === "doodle") return <DoodleBackdrop />;
  return null;
}
