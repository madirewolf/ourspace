import { App, type URLOpenListenerEvent } from "@capacitor/app";
import { supabase } from "../backend/client";
import { goTo } from "../navigation";
import { useApp } from "../store";

/**
 * Android app glue, loaded only inside the app:
 *
 * - the system back button closes what is open first (a place in a world),
 *   then walks back through the screens like the browser back button, and
 *   from your own space sends the app to the background instead of killing it
 * - sign-in links that reopen the app (ourspace://auth...) sign this device in
 */
export function installNativeShell() {
  document.documentElement.classList.add("native-app");

  void App.addListener("backButton", ({ canGoBack }) => {
    // A place opened inside a world closes on Escape (RoomHero listens for it).
    if (document.querySelector(".room-hero.focusing")) {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      return;
    }
    const screen = useApp.getState().screen;
    if (screen.name === "profile") {
      void App.minimizeApp();
      return;
    }
    if (canGoBack) window.history.back();
    else goTo({ name: "profile" });
  });

  void App.addListener("appUrlOpen", (event: URLOpenListenerEvent) => {
    void finishSignIn(event.url);
  });
  // A sign-in link can also start the app from closed.
  void App.getLaunchUrl().then((launch) => {
    if (launch?.url) void finishSignIn(launch.url);
  });
}

async function finishSignIn(link: string) {
  if (!supabase || !link.startsWith("ourspace://")) return;
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return;
  }
  const code = url.searchParams.get("code");
  if (code) {
    await supabase.auth.exchangeCodeForSession(code);
    return;
  }
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  const access = hash.get("access_token");
  const refresh = hash.get("refresh_token");
  if (access && refresh) {
    await supabase.auth.setSession({ access_token: access, refresh_token: refresh });
  }
}
