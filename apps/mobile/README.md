# ourspace for Android

The Android app is the web app (apps/web) running inside a Capacitor shell, so
every scene, texture and animation is the same code as the site.

- Build an APK on GitHub: the "Android app" workflow runs on pull requests and
  on main; download `ourspace-android` from the run and open `app-debug.apk` on
  a phone (allow installing from unknown sources).
- Build locally (Node 24, JDK 21, Android SDK): `pnpm --filter @ourspace/web... build`,
  then `pnpm --filter @ourspace/mobile apk`. The APK lands in
  `android/app/build/outputs/apk/debug/`.
- App glue lives in apps/web/src/native/: back button, sign-in links
  (ourspace://auth), public links pointing at the website instead of localhost.

Before the Play Store: a release signing key, a store listing, and adding
`ourspace://auth` to Supabase's allowed redirect URLs so email sign-in links
reopen the app.
