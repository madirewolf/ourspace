import { useEffect, useRef } from "react";
import { create } from "zustand";

/**
 * The living backdrop behind every flat screen: torn paper sheets, a woven
 * cloth panel and a loose mesh net, layered over clay. It moves in
 * stop-motion steps (about 10 frames a second) so it feels hand-animated,
 * drifts with scroll for depth, and every few seconds "glitches": the sheets
 * re-tear and a few horizontal slices slip sideways.
 *
 * One small WebGL fragment shader, drawn at reduced resolution. It pauses
 * when the tab is hidden or a full-screen 3D scene covers it, and draws a
 * single still frame for people who prefer reduced motion.
 */

export type BackdropColors = [string, string, string, string];

/** Paper, cloth, mesh and highlight tints. Profiles swap in colors from the person's art. */
export const DEFAULT_BACKDROP: BackdropColors = ["#fff1e4", "#b9a4ff", "#7fd1b9", "#ffd36e"];

interface BackdropState {
  colors: BackdropColors;
  hidden: boolean;
  /** Which arrangement of the layers to settle into; each screen picks its own. */
  layout: number;
}

export const useBackdrop = create<BackdropState>(() => ({
  colors: DEFAULT_BACKDROP,
  hidden: false,
  layout: 0,
}));

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform float uTime;
uniform float uScroll;
uniform float uGlitch;
uniform float uSeed;
uniform vec2 uMouse;
uniform float uTouch;
uniform vec3 uPaper;
uniform vec3 uCloth;
uniform vec3 uMesh;
uniform vec3 uHi;
uniform float uLayout;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.07;
    a *= 0.5;
  }
  return v;
}

// Ridged noise: sharp creases like paper that was balled up and smoothed out.
float ridge(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * (1.0 - abs(noise(p) * 2.0 - 1.0));
    p = p * 2.13 + 3.1;
    a *= 0.5;
  }
  return v;
}
// Light falling across those creases: one side of each fold lit, the other in shade.
float creaseLight(vec2 p) {
  return ridge(p) - ridge(p + vec2(0.05, 0.04));
}
// Fibres and specks pressed into handmade paper.
float fibres(vec2 uv, float seed) {
  vec2 a = mat2(0.8, -0.6, 0.6, 0.8) * uv;
  vec2 b = mat2(0.5, 0.87, -0.87, 0.5) * uv;
  float f = noise(a * vec2(220.0, 9.0) + seed) + noise(b * vec2(9.0, 200.0) - seed);
  float speck = step(0.992, hash(floor(uv * 190.0) + seed));
  return (f - 1.0) * 0.04 - speck * 0.12;
}

// Signed distance-ish to a torn edge. Positive is inside the sheet.
float tear(vec2 uv, vec2 o, float ang, float rough, float seed) {
  vec2 n = vec2(cos(ang), sin(ang));
  vec2 t = vec2(-n.y, n.x);
  float along = dot(uv - o, t);
  return dot(uv - o, n)
    + (fbm(vec2(along * 3.2 + seed, seed * 1.7)) - 0.5) * rough
    + (noise(vec2(along * 70.0, seed)) - 0.5) * 0.010;
}

vec3 layer(vec3 under, vec3 col, float d, float shadowD) {
  // soft cast shadow first, then the sheet with a fibrous light rim
  float sh = smoothstep(0.03, -0.01, -shadowD) * (1.0 - smoothstep(0.0, 0.004, d));
  under *= 1.0 - 0.22 * sh;
  float cover = smoothstep(0.0, 0.003, d);
  float rim = smoothstep(0.012, 0.0, d) * cover;
  vec3 c = mix(col, vec3(1.0), rim * 0.55);
  return mix(under, c, cover);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float aspect = uRes.x / uRes.y;
  vec2 uv = frag / uRes.y;

  // glitch: a few horizontal slices slip sideways for a couple of frames
  float slice = floor(uv.y * 26.0);
  float pick = step(0.72, hash(vec2(slice, uSeed)));
  uv.x += (hash(vec2(slice, uTime)) - 0.5) * 0.09 * uGlitch * pick;

  float t = uTime;
  // the cursor (or a finger) presses into the layers
  vec2 m = vec2(uMouse.x * aspect, uMouse.y);
  float md = distance(uv, m);
  float press = exp(-md * md * 28.0) * uTouch;
  vec2 away = (uv - m) / max(md, 0.001);
  float sc = uScroll;
  float seed = uSeed;
  // each screen settles the same layers into its own arrangement
  float L = uLayout;
  // (gently on phones, where the paper has to stay under the words)
  float roomy = 0.25 + 0.75 * smoothstep(0.6, 1.2, aspect);
  vec2 shift = vec2(sin(L * 2.1), cos(L * 1.7)) * roomy;

  // clay base
  vec3 clay = mix(vec3(0.97, 0.80, 0.74), vec3(0.93, 0.62, 0.58), uv.y * 0.2 + (1.0 - uv.y) * 0.6);
  clay *= 0.96 + 0.06 * fbm(uv * 9.0 + seed);
  // the clay keeps fingerprints and little pits from being pressed flat
  vec2 cell = floor(uv * 2.6);
  vec2 pc = (cell + 0.2 + 0.6 * vec2(hash(cell + seed), hash(cell + seed + 7.0))) / 2.6;
  float pd = distance(uv, pc);
  vec2 pr = uv - pc;
  float whorl = sin((pd + 0.012 * sin(atan(pr.y, pr.x) * 3.0)) * 520.0);
  clay *= 1.0 - 0.035 * whorl * smoothstep(0.075, 0.02, pd);
  clay *= 1.0 - 0.07 * step(0.985, hash(floor(uv * 120.0) + seed * 3.0));
  clay *= 1.0 + 0.06 * creaseLight(uv * 3.0 + seed);
  vec3 col = clay;

  // 1. big paper sheet from the top left
  vec2 o1 = vec2((0.62 + 0.07 * shift.x) * aspect + 0.02 * sin(t * 0.21), 0.3 + 0.1 * shift.y + sc * 0.08 + 0.015 * sin(t * 0.17));
  float a1 = 2.75 + 0.22 * roomy * sin(L * 1.3) + 0.04 * sin(t * 0.13);
  float d1 = tear(uv, o1, a1, 0.16, seed + 1.0);
  float s1 = tear(uv + vec2(-0.012, 0.016), o1, a1, 0.16, seed + 1.0);
  vec3 paper1 = uPaper * (0.94 + 0.08 * fbm(uv * vec2(140.0, 18.0) + seed));
  paper1 *= 1.0 + 0.22 * creaseLight(uv * 4.0 + seed) + fibres(uv, seed);
  col = layer(col, paper1, d1, s1);

  // 2. woven cloth panel from the right, rippling in the wind
  vec2 wv = uv + vec2(0.012 * sin(uv.y * 14.0 + t * 1.3), 0.01 * sin(uv.x * 11.0 - t * 1.1));
  // cloth ripples out from the touch
  wv += away * sin(md * 46.0 - t * 7.0) * exp(-md * 5.0) * 0.012 * uTouch;
  // on a phone the cloth keeps to the edge so text stays on paper
  float edge = mix(1.02, 0.8, smoothstep(0.6, 1.2, aspect));
  vec2 o2 = vec2(aspect * (edge + 0.035 * shift.y) + 0.02 * sin(t * 0.19), 0.42 + 0.12 * shift.x - sc * 0.12);
  float a2 = 3.4 + 0.16 * roomy * (sin(L * 0.9 + 1.0) - 0.84) + 0.05 * sin(t * 0.11);
  float d2 = -tear(wv, o2, a2, 0.10, seed + 2.0);
  float s2 = -tear(wv + vec2(0.014, 0.018), o2, a2, 0.10, seed + 2.0);
  vec2 w = wv * 150.0;
  float warp = 0.5 + 0.5 * sin(w.x * 3.1416);
  float weft = 0.5 + 0.5 * sin(w.y * 3.1416);
  float over = step(0.5, fract((floor(w.x) + floor(w.y)) * 0.5));
  float weave = mix(warp, weft, over);
  float fold = 0.88 + 0.12 * sin(wv.x * 9.0 + wv.y * 4.0 + t * 0.9);
  // uneven slubs in the yarn and a soft nap catching light
  float slub = noise(vec2(floor(w.x) * 0.37, w.y * 0.08)) * (1.0 - over) + noise(vec2(w.x * 0.08, floor(w.y) * 0.41)) * over;
  float nap = fbm(wv * 38.0 + seed);
  vec3 cloth = mix(uCloth, uPaper, 0.35) * (0.8 + 0.2 * weave + 0.1 * slub + 0.08 * (nap - 0.5)) * fold;
  col = layer(col, cloth, d2, s2);

  // stitching along the cloth edge
  float stitchBand = smoothstep(0.005, 0.002, abs(d2 - 0.028));
  float dash = step(0.45, fract((wv.y * 0.9 + wv.x * 0.2) * 48.0));
  col = mix(col, uHi, stitchBand * dash * step(0.0, d2) * 0.85);

  // 3. butter paper scrap at the bottom
  vec2 o3 = vec2(aspect * 0.35 + 0.015 * sin(t * 0.23), 0.12 + 0.05 * shift.x + sc * 0.2);
  float a3 = 1.45 + 0.14 * sin(L * 1.9) + 0.05 * sin(t * 0.15);
  float d3 = tear(uv, o3, a3, 0.2, seed + 3.0);
  float s3 = tear(uv + vec2(-0.01, 0.02), o3, a3, 0.2, seed + 3.0);
  vec3 paper3 = uHi * (0.93 + 0.1 * fbm(uv * vec2(20.0, 160.0) + seed * 2.0));
  // laid paper: fine ribs with a chain line every so often
  vec2 lp = mat2(cos(a3), -sin(a3), sin(a3), cos(a3)) * uv;
  paper3 *= 0.97 + 0.03 * sin(lp.x * 520.0) - 0.05 * smoothstep(0.004, 0.0, abs(fract(lp.y * 11.0) - 0.5) * 0.09);
  paper3 *= 1.0 + 0.1 * creaseLight(uv * 8.0 - seed) + fibres(uv + 3.0, seed);
  col = layer(col, paper3, -d3, -s3);

  // a crumpled sheet of tissue paper laid over the top, letting things show through
  vec2 o5 = vec2(aspect * (0.16 + 0.05 * shift.y) + 0.012 * sin(t * 0.18), 0.84 + 0.12 * (1.0 - roomy) + 0.05 * shift.x - sc * 0.1);
  float a5 = -1.75 + 0.18 * sin(L * 1.6) + 0.04 * sin(t * 0.12);
  float d5 = tear(uv, o5, a5, 0.22, seed + 5.0);
  float tissueLight = creaseLight(uv * 9.0 + seed * 1.3);
  vec3 tissue = mix(col, mix(uMesh, vec3(1.0), 0.55) * (1.0 + 0.3 * tissueLight), 0.24 + 0.1 * tissueLight);
  float tCover = smoothstep(0.0, 0.003, d5);
  col = mix(col, tissue, tCover);
  col = mix(col, vec3(1.0), smoothstep(0.008, 0.0, d5) * tCover * 0.35);

  // a scrap of gingham ribbon down the right edge, edges cut with pinking shears
  float ra = 1.4 + 0.22 * sin(L * 1.1);
  vec2 rc = vec2(aspect + 0.035 - 0.105 * roomy, 0.5 + 0.08 * shift.x + sc * 0.3);
  vec2 rp = mat2(cos(ra), -sin(ra), sin(ra), cos(ra)) * (uv - rc);
  rp.y += 0.006 * sin(rp.x * 16.0 + t * 1.1);
  float pink = abs(fract(rp.x * 34.0) - 0.5) * 0.012;
  float cut = 0.19 - abs(rp.x) + abs(fract(rp.y * 34.0) - 0.5) * 0.012;
  float rd = min(0.034 + pink - abs(rp.y), cut);
  float rs = min(0.034 + pink - abs(rp.y + 0.014), cut);
  vec2 chk = step(0.5, fract(rp * 26.0));
  vec3 ribbon = mix(vec3(1.0, 0.97, 0.93), vec3(1.0, 0.36, 0.54), (chk.x + chk.y) * 0.5);
  ribbon *= 0.9 + 0.1 * sin(rp.x * 420.0) * sin(rp.y * 420.0);
  col = layer(col, ribbon, rd, rs);

  // 4. a loose mesh net drifting across, knotted diamonds
  vec2 mv = uv - vec2(0.0, sc * 0.3);
  mv += 0.02 * vec2(sin(mv.y * 6.0 + t * 0.7), sin(mv.x * 5.0 + t * 0.6));
  mv -= away * press * 0.06; // the net bulges around the touch
  vec2 r = mat2(0.707, -0.707, 0.707, 0.707) * mv * 22.0;
  vec2 g = abs(fract(r) - 0.5);
  float line = smoothstep(0.06, 0.0, min(g.x, g.y));
  float region = smoothstep(0.48, 0.62, fbm(mv * 1.3 + vec2(t * 0.03, seed)));
  float knot = smoothstep(0.12, 0.0, length(g - 0.5));
  col = mix(col, uMesh * 0.7, (line * 0.7 + knot * 0.4) * region * 0.45);

  // three clay buttons on a loose thread, sewn near the bottom right
  float thY = 0.2 + 0.05 * shift.y + sc * 0.26;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 bc = vec2(aspect * (0.74 + 0.09 * fi) + 0.03 * shift.x, thY + 0.035 * sin(fi * 2.3 + L));
    float bd = distance(uv, bc);
    float br = 0.024 - 0.003 * fi;
    float bsh = smoothstep(br + 0.012, br - 0.004, distance(uv, bc + vec2(0.006, -0.009)));
    col *= 1.0 - 0.22 * bsh * step(br, bd);
    vec3 bcol = i == 1 ? uHi : (i == 0 ? vec3(1.0, 0.36, 0.54) : uMesh);
    bcol *= 0.92 + 0.16 * smoothstep(br, 0.0, distance(uv, bc + vec2(-0.008, 0.008)));
    bcol *= 1.0 - 0.18 * smoothstep(br * 0.62, br * 0.7, bd) * smoothstep(br * 0.8, br * 0.7, bd);
    float holes = min(distance(uv, bc + vec2(br * 0.28, 0.0)), distance(uv, bc - vec2(br * 0.28, 0.0)));
    bcol = mix(bcol, vec3(0.29, 0.12, 0.17), smoothstep(br * 0.17, br * 0.11, holes));
    col = mix(col, bcol, smoothstep(br, br - 0.003, bd));
  }
  float thx = clamp((uv.x - aspect * 0.5) / (aspect * 0.5), 0.0, 1.0);
  float thread = abs(uv.y - (thY - 0.03 + 0.03 * sin(uv.x * 9.0 + L + t * 0.4) * thx));
  col = mix(col, vec3(1.0, 0.97, 0.93), smoothstep(0.0035, 0.0015, thread) * step(aspect * 0.52, uv.x) * step(uv.x, aspect * 0.74) * 0.9);

  // a soft dent of light where the layers are pressed
  col = mix(col, col * 0.93 + vec3(0.07), press * 0.8);
  col *= 1.0 - 0.1 * smoothstep(0.0, 0.25, md) * (1.0 - smoothstep(0.25, 0.5, md)) * uTouch;

  // glitch tint on the slipped slices
  col = mix(col, uHi, 0.25 * uGlitch * pick);

  // soft light and a touch of grain
  col *= 0.92 + 0.1 * (1.0 - length((frag / uRes) - vec2(0.3, 0.8)) * 0.6);
  col += (hash(frag + uTime) - 0.5) * 0.035;
  gl_FragColor = vec4(col, 1.0);
}
`;

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const v = parseInt(
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h.slice(0, 6),
    16,
  );
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

const FPS = 10;
const SCALE = 0.55;

export function SoftBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, depth: false });
    if (!gl) {
      canvas.remove();
      return;
    }
    const compile = (type: number, source: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return sh;
      console.warn("backdrop shader", gl.getShaderInfoLog(sh));
      return null;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const uRes = u("uRes");
    const uTime = u("uTime");
    const uScroll = u("uScroll");
    const uGlitch = u("uGlitch");
    const uSeed = u("uSeed");
    const uMouse = u("uMouse");
    const uTouch = u("uTouch");
    const uLayout = u("uLayout");
    const uCols = [u("uPaper"), u("uCloth"), u("uMesh"), u("uHi")];

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let seed = 3.7;
    let glitchUntil = 0;
    let nextGlitch = performance.now() + 2500 + Math.random() * 3000;
    let last = 0;
    let lastDraw = performance.now();
    // While the sheets slide to a new screen's arrangement the backdrop draws on
    // every frame, so the slide is smooth; the paper itself still boils at FPS.
    let gliding = false;
    let raf = 0;
    let colors = useBackdrop.getState().colors;
    // Eased toward the screen's arrangement, so sheets slide into place on navigation.
    let layout = useBackdrop.getState().layout;
    // Pointer in 0..1, origin bottom left; eased so the layers lag like real material.
    const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, touch: 0, lastMove: 0 };
    const hover = window.matchMedia("(hover: hover)");
    const lean = { x: 0, y: 0 };
    const onMove = (event: PointerEvent) => {
      pointer.tx = event.clientX / window.innerWidth;
      pointer.ty = 1 - event.clientY / window.innerHeight;
      pointer.lastMove = performance.now();
    };
    // A tap anywhere tears the paper again.
    const onDown = (event: PointerEvent) => {
      onMove(event);
      if (reduce.matches) return;
      glitchUntil = performance.now() + 220;
      seed = Math.round(Math.random() * 1000) / 10;
    };

    const resize = () => {
      const w = Math.max(1, Math.round(window.innerWidth * SCALE));
      const h = Math.max(1, Math.round(window.innerHeight * SCALE));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const draw = (now: number) => {
      resize();
      const glitching = now < glitchUntil;
      if (!reduce.matches && now > nextGlitch) {
        glitchUntil = now + 160 + Math.random() * 160;
        nextGlitch = now + 3000 + Math.random() * 5000;
        seed = Math.round(Math.random() * 1000) / 10;
      }
      const stepT = Math.floor((now / 1000) * FPS) / FPS;
      const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, reduce.matches ? 0 : stepT);
      gl.uniform1f(uScroll, Math.min(1, window.scrollY / docH));
      gl.uniform1f(uGlitch, glitching ? 1 : 0);
      gl.uniform1f(uSeed, seed);
      const wanted = useBackdrop.getState().layout;
      // Time based, so the slide keeps its pace whether we draw at 10 or 60 fps.
      const ease = 1 - Math.exp(-Math.min(now - lastDraw, 100) * 0.0036);
      lastDraw = now;
      layout = reduce.matches ? wanted : layout + (wanted - layout) * Math.min(1, ease);
      if (Math.abs(wanted - layout) < 0.002) layout = wanted;
      gliding = layout !== wanted;
      gl.uniform1f(uLayout, layout);
      pointer.x += (pointer.tx - pointer.x) * 0.35;
      pointer.y += (pointer.ty - pointer.y) * 0.35;
      const active = now - pointer.lastMove < 1800 && pointer.lastMove > 0 ? 1 : 0;
      pointer.touch += (active - pointer.touch) * 0.25;
      gl.uniform2f(uMouse, pointer.x, pointer.y);
      // The page's own layers lean with the pointer too (see --px / --py in soft.css).
      if (hover.matches) {
        const px = Math.round((pointer.x - 0.5) * 40) / 20;
        const py = Math.round((0.5 - pointer.y) * 40) / 20;
        if (px !== lean.x || py !== lean.y) {
          lean.x = px;
          lean.y = py;
          document.documentElement.style.setProperty("--px", String(px));
          document.documentElement.style.setProperty("--py", String(py));
        }
      }
      gl.uniform1f(uTouch, reduce.matches ? 0 : pointer.touch);
      colors.forEach((c, i) => {
        const [r, g, b] = hexToRgb(c);
        gl.uniform3f(uCols[i] ?? null, r, g, b);
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (useBackdrop.getState().hidden || document.hidden) return;
      const moving = gliding || useBackdrop.getState().layout !== layout;
      if (!moving && now - last < 1000 / FPS) return;
      last = now;
      draw(now);
    };

    const still = () => draw(performance.now());
    const unsub = useBackdrop.subscribe((s) => {
      colors = s.colors;
      if (reduce.matches) still();
    });
    if (reduce.matches) {
      still();
      window.addEventListener("resize", still);
      window.addEventListener("scroll", still, { passive: true });
    } else {
      raf = requestAnimationFrame(loop);
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerdown", onDown, { passive: true });
    }
    return () => {
      cancelAnimationFrame(raf);
      unsub();
      window.removeEventListener("resize", still);
      window.removeEventListener("scroll", still);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      // Keep the context: StrictMode remounts reuse this same canvas.
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    };
  }, []);

  return <canvas ref={ref} className="soft-backdrop" aria-hidden="true" />;
}

/** Tints the backdrop with a person's art palette while their page is open. */
export function useBackdropPalette(
  palette: { accent: string; wall: string; swatches: string[]; fromArt: boolean } | null,
) {
  const key = palette ? [palette.accent, palette.wall, ...palette.swatches].join() : "";
  useEffect(() => {
    if (!palette || !palette.fromArt) return;
    const mesh = palette.swatches.find((c) => c !== palette.accent) ?? DEFAULT_BACKDROP[2];
    useBackdrop.setState({ colors: [DEFAULT_BACKDROP[0], palette.accent, mesh, palette.wall] });
    return () => useBackdrop.setState({ colors: DEFAULT_BACKDROP });
    // The key captures every color used above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
