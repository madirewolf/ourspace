/** Smoothly bring a module's section into view and flash it, from the room. */
export function scrollToModule(id: string) {
  const node = document.getElementById(`module-${id}`);
  if (!node) return;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  node.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  node.classList.remove("arrived");
  void node.offsetWidth;
  node.classList.add("arrived");
}
