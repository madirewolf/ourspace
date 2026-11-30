/**
 * Fold lines laid over a page while it is crumpled or unfolded. The overlay is
 * its own view-transition layer (see motion.css), moved with the same poses as
 * the page so the creases stay on the paper.
 */
const CREASES =
  "M100 69L49 36L15 46 M51 0L64 26L70 96 M0 75L60 47L100 38 M41 100L27 41L59 0 M0 37L62 29L100 39 M16 100L45 33L92 0 M0 7L35 73L100 100 M76 0L31 49L40 85 M100 89L40 73L0 2";

export function creaseOverlay(): HTMLElement {
  const overlay = document.createElement("div");
  overlay.className = "paper-creases";
  overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML =
    '<svg viewBox="0 0 100 100" preserveAspectRatio="none" width="100%" height="100%" fill="none">' +
    `<path d="${CREASES}" stroke="rgba(74,31,43,.34)" stroke-width="1.6" vector-effect="non-scaling-stroke" transform="translate(.25 .3)"/>` +
    `<path d="${CREASES}" stroke="rgba(255,255,255,.8)" stroke-width="1.6" vector-effect="non-scaling-stroke"/>` +
    "</svg>";
  return overlay;
}
