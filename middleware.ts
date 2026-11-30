import { personalizeHtml, usernameFromPath, type PreviewPerson } from "./apps/web/src/linkPreview";

/**
 * Vercel Routing Middleware: personal link previews for /@username pages.
 * Chat apps and social sites read the page's <head> without running the app,
 * so the host fills in that person's name, words and first picture here.
 * Anything unexpected (unknown person, slow database, no settings) falls
 * through to the normal page, so this can only make previews better.
 */

export const config = {
  runtime: "edge",
  matcher: ["/@:username", "/@:username/:rest*"],
};

declare const process: { env: Record<string, string | undefined> };

const LOOKUP_TIMEOUT_MS = 1200;

/** Carry on to the normal page (the header Vercel reads as "continue"). */
const next = () => new Response(null, { headers: { "x-middleware-next": "1" } });

async function lookUp(username: string): Promise<PreviewPerson | null> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const response = await fetch(`${url}/rest/v1/rpc/profile_by_username`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ handle: username }),
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
  });
  if (!response.ok) return null;
  const rows = (await response.json()) as PreviewPerson[];
  return rows[0] ?? null;
}

export default async function middleware(request: Request): Promise<Response> {
  const page = new URL(request.url);
  const username = usernameFromPath(page.pathname);
  if (request.method !== "GET" || !username) return next();
  try {
    const [person, shell] = await Promise.all([
      lookUp(username),
      fetch(new URL("/index.html", page)).then((r) => (r.ok ? r.text() : null)),
    ]);
    if (!person || !shell) return next();
    return new Response(personalizeHtml(shell, person, `${page.origin}${page.pathname}`), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        // Short shared cache: edits show up in previews within minutes.
        "cache-control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch {
    return next();
  }
}
