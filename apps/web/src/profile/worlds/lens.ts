/**
 * The lens for a screen of this shape. Wide screens keep the world's own
 * angle; tall ones get the width a 0.8 (or, for worlds that also step back,
 * 0.55) screen would see, capped before the edges start to stretch.
 */
export function uprightFov(fov: number, aspect: number, pullback: boolean): number {
  const reference = pullback ? 0.55 : 0.8;
  if (aspect >= reference) return fov;
  const half = Math.tan(((fov / 2) * Math.PI) / 180) * (reference / aspect);
  return Math.min(78, (2 * Math.atan(half) * 180) / Math.PI);
}
