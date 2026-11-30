/**
 * SVG filters a style can point CSS at with `filter: url(#id)`. They are how
 * a style redraws things it does not own, above all the 3D scenes: a
 * `<canvas>` cannot be restyled with borders or fonts, but its pixels can be
 * redrawn as a drawing. Three copies of each moving filter differ only by
 * noise seed; a stepped CSS animation flips between them, which gives the
 * "boil" of hand-drawn animation (every frame traced again by hand).
 */

const SEEDS = [3, 11, 27] as const;

/** Diagonal pencil hatching, tiled under the shadows of a sketched scene. */
const HATCH = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="7" height="7"><path d="M-1 8 8 -1M-1 1 1 -1M6 8 8 6" stroke="#2a2740" stroke-width="0.9" stroke-opacity="0.55"/></svg>`,
)}`;
const CROSS = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="6" height="6"><path d="M-1 -1 7 7M5 -1 7 1M-1 5 1 7" stroke="#2a2740" stroke-width="0.8" stroke-opacity="0.6"/></svg>`,
)}`;

export function StyleFilters() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}
    >
      <defs>
        {SEEDS.map((seed, i) => (
          <filter
            key={`boil-${seed}`}
            id={`doodle-boil-${i}`}
            x="-4%"
            y="-8%"
            width="108%"
            height="116%"
          >
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed={seed} />
            <feDisplacementMap
              in="SourceGraphic"
              scale="3.2"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        ))}
        {SEEDS.map((seed, i) => (
          <filter
            key={`sketch-${seed}`}
            id={`doodle-sketch-${i}`}
            x="0"
            y="0"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            {/* Brightness, softened so texture noise does not become scribble. */}
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="0.3 0.59 0.11 0 0  0.3 0.59 0.11 0 0  0.3 0.59 0.11 0 0  0 0 0 1 0"
              result="lum"
            />
            <feGaussianBlur in="lum" stdDeviation="1.25" result="soft" />
            {/* Pen lines: where brightness changes sharply, the hand draws an edge. */}
            <feConvolveMatrix
              in="soft"
              order="3"
              kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1"
              preserveAlpha="true"
              result="edge"
            />
            <feComponentTransfer in="edge" result="ink">
              <feFuncR type="linear" slope="-7.5" intercept="1.05" />
              <feFuncG type="linear" slope="-7.5" intercept="1.04" />
              <feFuncB type="linear" slope="-6.8" intercept="1.07" />
            </feComponentTransfer>
            <feMorphology in="ink" operator="erode" radius="0.7" result="inkFat" />
            {/* Fill: flat marker colour, a few tones per channel, lightened toward paper. */}
            <feColorMatrix in="SourceGraphic" type="saturate" values="1.25" result="sat" />
            <feComponentTransfer in="sat" result="flat">
              <feFuncR type="discrete" tableValues="0.32 0.55 0.76 0.9 1" />
              <feFuncG type="discrete" tableValues="0.32 0.55 0.76 0.9 1" />
              <feFuncB type="discrete" tableValues="0.34 0.57 0.78 0.92 1" />
            </feComponentTransfer>
            <feComponentTransfer in="flat" result="marker">
              <feFuncR type="linear" slope="0.74" intercept="0.27" />
              <feFuncG type="linear" slope="0.74" intercept="0.255" />
              <feFuncB type="linear" slope="0.7" intercept="0.24" />
            </feComponentTransfer>
            {/* Shadows get pencil hatching; the deepest get cross hatching too. */}
            <feColorMatrix
              in="soft"
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1 0 0 0 1"
              result="dark"
            />
            <feComponentTransfer in="dark" result="shade1">
              <feFuncA type="discrete" tableValues="0 0 0 0.85 1 1" />
            </feComponentTransfer>
            <feComponentTransfer in="dark" result="shade2">
              <feFuncA type="discrete" tableValues="0 0 0 0 0 0.9 1" />
            </feComponentTransfer>
            <feImage href={HATCH} x="0" y="0" width="7" height="7" result="hatchTile" />
            <feTile in="hatchTile" result="hatch" />
            <feImage href={CROSS} x="0" y="0" width="6" height="6" result="crossTile" />
            <feTile in="crossTile" result="cross" />
            <feComposite in="hatch" in2="shade1" operator="in" result="h1a" />
            <feComposite in="h1a" in2="SourceAlpha" operator="in" result="h1" />
            <feComposite in="cross" in2="shade2" operator="in" result="h2a" />
            <feComposite in="h2a" in2="SourceAlpha" operator="in" result="h2" />
            <feBlend in="marker" in2="inkFat" mode="multiply" result="drawn" />
            <feMerge result="shaded">
              <feMergeNode in="drawn" />
              <feMergeNode in="h1" />
              <feMergeNode in="h2" />
            </feMerge>
            {/* The hand never traces the same line twice. */}
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.011"
              numOctaves="1"
              seed={seed}
              result="wob"
            />
            <feDisplacementMap
              in="shaded"
              in2="wob"
              scale="3.5"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        ))}
      </defs>
    </svg>
  );
}
