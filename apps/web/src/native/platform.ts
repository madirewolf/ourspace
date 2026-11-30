import { Capacitor } from "@capacitor/core";

/**
 * Where the app is running. Inside the Android app the page is served from
 * https://localhost, so anything shared with other people (profile links,
 * sign-in emails) has to point at the public site instead.
 */
export const isNativeApp = Capacitor.isNativePlatform();

const PUBLIC_ORIGIN =
  (import.meta.env.VITE_PUBLIC_ORIGIN as string | undefined) ?? "https://ourspace-lake.vercel.app";

/** The origin people outside the app can open: the website, never localhost. */
export function publicOrigin(): string {
  return isNativeApp ? PUBLIC_ORIGIN : window.location.origin;
}

/**
 * Where a sign-in link should land. In the app it reopens the app through the
 * ourspace:// scheme (see AndroidManifest.xml); Supabase only honors it once
 * that address is on the project's list of allowed redirects.
 */
export const NATIVE_AUTH_REDIRECT = "ourspace://auth";

export function authRedirect(): string {
  return isNativeApp ? NATIVE_AUTH_REDIRECT : window.location.origin;
}
