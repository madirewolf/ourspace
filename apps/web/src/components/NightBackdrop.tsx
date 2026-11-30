import { useEffect, useRef } from "react";
import { useBackdrop } from "./SoftBackdrop";

/**
 * Night Garden's living backdrop: a moonlit garden at the bottom of the
 * page. Techniques, not assets:
 *
 * - Domain warped noise (Inigo Quilez's "warp" article) for a slow aurora
 *   mist that folds in on itself instead of scrolling.
 * - Layered jungle silhouettes in the manner of Henri Rousseau's night
 *   paintings, each layer lit only along its top edge (rim light, as in
 *   Ori and the Blind Forest's bioluminescent forests), with parallax.
 * - Glowing buds along the leaf edges that breathe in and out, tinted by the
 *   owner's art palette, and fireflies that drift and blink on their own
 *   clocks (Studio Roosegaarde's Firefly Garden for the pacing).
 * - Ground fog, a moon halo, sparse twinkling stars, film grain and
 *   dithering so the dark gradients never band.
 *
 * Everything moves slowly. One fragment shader at reduced resolution,
 * about 30 frames a second, paused when hidden or covered, one still frame
 * for reduced motion.
 */

const SCALE = 0.6;
const FPS = 30;

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uScroll;
uniform vec3 uBloomA;
uniform vec3 uBloomB;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float hash1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = r * p * 2.02 + 7.1;
    a *= 0.5;
  }
  return v;
}

float sdSeg(vec2 p, vec2 a, vec2 b, float r0, float r1) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return length(pa - ba * h) - mix(r0, r1, h);
}
// A pointed leaf: an ellipse pinched toward its tip, rotated by ang.
float sdLeaf(vec2 p, vec2 c, float ang, float len, float wid) {
  vec2 d = p - c;
  float cs = cos(ang);
  float sn = sin(ang);
  d = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y);
  float along = clamp(d.x / len, -1.0, 1.0);
  float w = wid * (1.0 - along * along) * (1.0 - 0.35 * along);
  return max(abs(d.y) - w, abs(d.x) - len);
}

// One plant rooted at root: fern, broad leaf, grass tuft or flower.
// Returns the distance to its silhouette; tip receives the bloom point.
float plant(vec2 p, vec2 root, float H, float kind, float seed, float t, out vec2 tip) {
  float sway = sin(t * 0.32 + seed * 6.0) * 0.06 + sin(t * 0.11 + seed) * 0.04;
  float lean = (hash1(seed * 3.1) - 0.5) * 0.5 + sway;
  vec2 mid = root + vec2(lean * H * 0.18, H * 0.55);
  tip = root + vec2(lean * H * 0.55, H);
  float d = 1e3;
  if (kind < 0.3) {
    // Fern: arching stem with paired leaflets shrinking toward the tip.
    d = min(sdSeg(p, root, mid, H * 0.018, H * 0.012), sdSeg(p, mid, tip, H * 0.012, H * 0.004));
    for (int j = 0; j < 7; j++) {
      float fj = float(j);
      float s = 0.25 + fj * 0.11;
      vec2 at = s < 0.55 ? mix(root, mid, s / 0.55) : mix(mid, tip, (s - 0.55) / 0.45);
      float len = H * 0.2 * (1.0 - fj * 0.11);
      vec2 dir = normalize(tip - root);
      float base = atan(dir.y, dir.x);
      d = min(d, sdLeaf(p, at + vec2(cos(base + 1.1), sin(base + 1.1)) * len * 0.9, base + 1.1, len, len * 0.22));
      d = min(d, sdLeaf(p, at + vec2(cos(base - 1.1), sin(base - 1.1)) * len * 0.9, base - 1.1, len, len * 0.22));
    }
  } else if (kind < 0.55) {
    // Broad leaf on a long stalk, like an elephant ear.
    d = sdSeg(p, root, mid, H * 0.02, H * 0.014);
    float ang = 1.2 + lean * 1.4;
    d = min(d, sdLeaf(p, mid + vec2(cos(ang), sin(ang)) * H * 0.3, ang, H * 0.32, H * 0.16));
    tip = mid + vec2(cos(ang), sin(ang)) * H * 0.6;
  } else if (kind < 0.85) {
    // Grass tuft: tapering blades fanning out.
    for (int j = 0; j < 5; j++) {
      float fj = float(j) - 2.0;
      vec2 bt = root + vec2(fj * H * 0.11 + lean * H * 0.4, H * (0.75 + 0.25 * hash1(seed + fj)));
      d = min(d, sdSeg(p, root + vec2(fj * H * 0.02, 0.0), bt, H * 0.022, 0.0));
    }
    tip = root + vec2(lean * H * 0.4, H * 0.9);
  } else {
    // Flower: a thin stem and two leaves; the bloom itself is light.
    d = min(sdSeg(p, root, mid, H * 0.012, H * 0.01), sdSeg(p, mid, tip, H * 0.01, H * 0.008));
    d = min(d, sdLeaf(p, root + vec2(H * 0.12, H * 0.2), 0.6, H * 0.14, H * 0.05));
    d = min(d, sdLeaf(p, root + vec2(-H * 0.1, H * 0.28), 2.5, H * 0.12, H * 0.045));
  }
  return d;
}

float groundAt(float x, float seed, float base) {
  return base + (fbm(vec2(x * 1.3 + seed, seed)) - 0.5) * 0.06;
}

// Distance to one garden layer: low ground plus a row of plants.
float garden(vec2 p, float seed, float base, float scale, float t, out vec2 bloom, out float bloomOn) {
  float d = p.y - groundAt(p.x, seed, base);
  bloom = vec2(-9.0);
  bloomOn = 0.0;
  float cw = 0.085 * scale;
  float cell = floor(p.x / cw);
  for (int k = -1; k <= 1; k++) {
    float c = cell + float(k);
    float r = hash1(c * 1.37 + seed * 9.1);
    float rx = (c + 0.5 + (hash1(c + seed) - 0.5) * 0.7) * cw;
    vec2 root = vec2(rx, groundAt(rx, seed, base) - 0.005);
    float H = cw * (0.9 + 1.2 * hash1(c * 2.9 + seed)) * (0.85 + 0.3 * r);
    vec2 tip;
    float pd = plant(p, root, H, r, c + seed * 13.0, t, tip);
    if (pd < d) d = pd;
    if (r > 0.85 || (r > 0.3 && r < 0.36)) {
      float dd = length(p - tip);
      if (dd < length(p - bloom)) {
        bloom = tip;
        bloomOn = hash1(c * 5.3 + seed);
      }
    }
  }
  return d;
}

vec3 glow(vec2 p, vec2 c, float r, vec3 col) {
  float d = length(p - c);
  return col * (exp(-d * d / (r * r)) * 0.9 + exp(-d / (r * 4.0)) * 0.12);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y);
  float t = uTime;
  vec2 m = (uMouse - 0.5);

  // Sky: velvet indigo deepening upward, a faint violet horizon.
  vec3 col = mix(vec3(0.10, 0.09, 0.22), vec3(0.035, 0.03, 0.09), smoothstep(0.0, 1.0, uv.y));
  col += vec3(0.10, 0.05, 0.16) * smoothstep(0.55, 0.0, abs(uv.y - 0.32));

  // Aurora mist: domain warped noise, drifting very slowly.
  vec2 a = p * vec2(1.1, 1.8) + vec2(0.0, uScroll * 0.6);
  vec2 q = vec2(fbm(a + vec2(0.0, t * 0.015)), fbm(a + vec2(5.2, 1.3) - t * 0.012));
  vec2 r = vec2(fbm(a + 3.5 * q + vec2(1.7, 9.2) + t * 0.01), fbm(a + 3.5 * q + vec2(8.3, 2.8)));
  float w = fbm(a + 3.0 * r);
  float band = smoothstep(0.2, 0.75, uv.y) * smoothstep(1.05, 0.55, uv.y);
  vec3 aurora = mix(vec3(0.16, 0.62, 0.58), vec3(0.45, 0.27, 0.78), clamp(q.x * 1.4, 0.0, 1.0));
  aurora = mix(aurora, vec3(0.86, 0.38, 0.6), clamp(r.y * r.y * 1.3, 0.0, 1.0));
  col += aurora * pow(w, 2.6) * band * 0.85;

  // Stars, sparse, twinkling on their own clocks, hidden behind the mist.
  vec2 sg = floor(p * 90.0);
  float s = hash(sg);
  if (s > 0.985) {
    vec2 sc = (sg + 0.5 + (vec2(hash(sg + 1.3), hash(sg + 2.7)) - 0.5) * 0.6) / 90.0;
    float tw = 0.55 + 0.45 * sin(t * (0.6 + s * 2.0) + s * 40.0);
    col += vec3(0.85, 0.85, 1.0) * exp(-length(p - sc) * 900.0) * tw * smoothstep(0.35, 0.8, uv.y) * (1.0 - w * 0.6);
  }

  // Moon and its halo, top right, with a little parallax.
  vec2 moon = vec2(aspect * 0.32, 0.8) - m * 0.01;
  float md = length(p - moon);
  float disc = smoothstep(0.062, 0.058, md);
  float craters = fbm((p - moon) * 38.0) * 0.18;
  col = mix(col, vec3(0.96, 0.93, 0.84) - craters, disc);
  col += vec3(0.55, 0.6, 0.9) * exp(-md * 7.0) * 0.22 + vec3(0.9, 0.85, 0.7) * exp(-md * 26.0) * 0.18;

  // Three garden layers, back to front, each rim-lit along its edge.
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float depth = 1.0 - fi * 0.33;
    float scale = 0.7 + fi * 0.5;
    vec2 lp = vec2(p.x + m.x * (0.015 + fi * 0.035) + fi * 3.1, uv.y);
    float base = 0.1 - fi * 0.045 + uScroll * (0.03 + fi * 0.04);
    vec2 bloom;
    float bloomOn;
    float d = garden(lp, 1.7 + fi * 4.3, base, scale, t, bloom, bloomOn);
    float px = 1.5 / uRes.y;
    float inside = smoothstep(px, -px, d);
    vec3 leaf = mix(vec3(0.045, 0.06, 0.12), vec3(0.012, 0.016, 0.035), fi / 2.0);
    leaf += vec3(0.015, 0.04, 0.05) * fbm(lp * 40.0) * depth;
    // Rim light hugs the silhouette's edge, brighter toward the moon.
    float rim = exp(min(d, 0.0) * 220.0) * inside;
    float moonward = 0.6 + 0.4 * clamp(lp.x - fi * 3.1, -1.0, 1.0);
    vec3 rimCol = mix(vec3(0.35, 0.95, 0.8), vec3(0.66, 0.58, 1.0), hash1(floor(lp.x * 5.0) + fi));
    leaf += rimCol * rim * (0.3 + 0.28 * fi) * moonward;
    vec3 haze = vec3(0.12, 0.1, 0.26) * (1.0 - fi * 0.45);
    col = mix(col, leaf + haze * 0.35, inside);

    // Blooms: points of light at flower tips, breathing on their own clocks.
    if (bloomOn > 0.0) {
      vec2 bp = vec2(bloom.x - m.x * (0.015 + fi * 0.035) - fi * 3.1, bloom.y);
      float breathe = 0.5 + 0.5 * sin(t * (0.35 + bloomOn * 0.5) + bloomOn * 30.0);
      vec3 bc = mix(uBloomA, uBloomB, step(0.6, bloomOn));
      col += glow(vec2(p.x, uv.y), bp, 0.005 + 0.003 * fi, bc) * (0.45 + 0.75 * breathe) * (0.8 + 0.4 * fi);
    }
  }

  // Ground fog, rolling low.
  float fog = fbm(vec2(p.x * 2.0 + t * 0.02, uv.y * 6.0 - t * 0.01));
  col += vec3(0.25, 0.22, 0.45) * smoothstep(0.3, 0.0, uv.y) * fog * 0.35;

  // Fireflies: drifting on slow loops, each blinking on its own clock.
  for (int i = 0; i < 22; i++) {
    float fi = float(i);
    float sx = hash1(fi * 3.17);
    float sy = hash1(fi * 7.31);
    float sp = 0.03 + hash1(fi * 1.9) * 0.05;
    vec2 c = vec2((sx - 0.5) * aspect * 1.1, 0.06 + sy * 0.55);
    c += vec2(sin(t * sp * 2.0 + fi), cos(t * sp * 1.6 + fi * 1.7)) * vec2(0.08, 0.05);
    c.x += m.x * (0.01 + sy * 0.04);
    float blink = pow(max(0.0, sin(t * (0.25 + sp * 3.0) + fi * 2.1)), 6.0);
    float size = 0.0025 + sy * 0.0025;
    col += glow(p, c, size, vec3(1.0, 0.86, 0.48)) * blink * 1.4;
  }

  // Vignette, grain and dithering.
  col *= 1.0 - 0.38 * pow(length((uv - 0.5) * vec2(1.0, 1.25)), 2.2);
  float grain = hash(gl_FragCoord.xy + fract(t * 3.0) * 100.0) - 0.5;
  col += grain * 0.028;
  col = pow(max(col, 0.0), vec3(0.95));
  gl_FragColor = vec4(col, 1.0);
}
`;

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Lifts a palette colour so a bud reads as light, not paint. */
function luminous(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b, 0.001);
  return [r / max, g / max, b / max];
}

export function NightBackdrop() {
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
      console.warn("night backdrop shader", gl.getShaderInfoLog(sh));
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
    const uMouse = u("uMouse");
    const uScroll = u("uScroll");
    const uBloomA = u("uBloomA");
    const uBloomB = u("uBloomB");

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    const onMove = (event: PointerEvent) => {
      pointer.tx = event.clientX / window.innerWidth;
      pointer.ty = 1 - event.clientY / window.innerHeight;
    };
    const start = performance.now() - 40_000;
    let raf = 0;
    let last = 0;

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
      const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      // Slow, heavy easing: the garden follows you like water, never snaps.
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      const [, accent, mesh] = useBackdrop.getState().colors;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, reduce.matches ? 40 : (now - start) / 1000);
      gl.uniform2f(uMouse, pointer.x, pointer.y);
      gl.uniform1f(uScroll, Math.min(1, window.scrollY / docH));
      const [ar, ag, ab] = luminous(accent);
      const [mr, mg, mb] = luminous(mesh);
      gl.uniform3f(uBloomA, ar * 0.9, ag * 0.75, ab * 0.95);
      gl.uniform3f(uBloomB, mr, mg, mb);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (useBackdrop.getState().hidden || document.hidden) return;
      if (now - last < 1000 / FPS) return;
      last = now;
      draw(now);
    };
    const still = () => draw(performance.now());

    if (reduce.matches) {
      still();
      window.addEventListener("resize", still);
      window.addEventListener("scroll", still, { passive: true });
    } else {
      raf = requestAnimationFrame(loop);
      window.addEventListener("pointermove", onMove, { passive: true });
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", still);
      window.removeEventListener("scroll", still);
      window.removeEventListener("pointermove", onMove);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    };
  }, []);

  return <canvas ref={ref} className="night-backdrop" aria-hidden="true" />;
}
