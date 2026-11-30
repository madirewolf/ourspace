const SCRAPS = ["#ff5c8a", "#ffd36e", "#7fd6b8", "#b79cf5", "#fff8ef", "#ff8a5c"];

/**
 * Pressing a button throws a few scraps of cut paper, in stop-motion steps.
 * Purely decorative: the scraps ignore the pointer and remove themselves.
 */
export function installPaperPop(): () => void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const onDown = (event: PointerEvent) => {
    if (reduce.matches || !(event.target instanceof Element)) return;
    if (!event.target.closest("button, .btn")) return;
    for (let i = 0; i < 9; i++) {
      const scrap = document.createElement("span");
      const size = 6 + Math.random() * 9;
      const angle = (i / 9) * Math.PI * 2 + Math.random() * 0.6;
      const reach = 38 + Math.random() * 46;
      scrap.setAttribute("aria-hidden", "true");
      scrap.style.cssText =
        `position:fixed;left:${event.clientX - size / 2}px;top:${event.clientY - size / 2}px;` +
        `width:${size}px;height:${size * (0.6 + Math.random() * 0.7)}px;z-index:9999;` +
        `pointer-events:none;background:${SCRAPS[i % SCRAPS.length]};` +
        "clip-path:polygon(8% 0,100% 14%,86% 100%,0 82%);box-shadow:0 1px 0 rgba(74,31,43,.25)";
      document.body.appendChild(scrap);
      const x = Math.cos(angle) * reach;
      const y = Math.sin(angle) * reach;
      const spin = (Math.random() - 0.5) * 540;
      scrap
        .animate(
          [
            { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
            {
              transform: `translate(${x}px,${y - 14}px) rotate(${spin * 0.6}deg)`,
              opacity: 1,
              offset: 0.6,
            },
            { transform: `translate(${x * 1.15}px,${y + 26}px) rotate(${spin}deg)`, opacity: 0 },
          ],
          { duration: 620, easing: "steps(7, end)" },
        )
        .finished.finally(() => scrap.remove());
    }
  };
  window.addEventListener("pointerdown", onDown, { passive: true });
  return () => window.removeEventListener("pointerdown", onDown);
}
