/**
 * Doodle's backdrop: a page torn from a school notebook, with whatever its
 * owner drew in the margins while not paying attention. A little stick
 * person walks the bottom line carrying a paper boat (the paper ship of the
 * sky of spaces, as a kid would draw it). Everything is pen on paper and
 * boils, like a flipbook traced again on every page.
 *
 * Plain SVG and CSS, no WebGL: the notebook should cost nothing to draw.
 * Styling lives in styles/doodle.style.css.
 */

const PEN = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function DoodleBackdrop() {
  return (
    <div className="doodle-backdrop" aria-hidden="true">
      <div className="doodle-paper" />
      <div className="doodle-rings">
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} />
        ))}
      </div>

      <svg className="doodle-bit doodle-sun" viewBox="0 0 120 120">
        <g {...PEN}>
          <path d="M60 38c13-1 23 9 22 22s-10 22-23 21-21-11-20-23 9-19 21-20z" />
          <path d="M60 12v14M60 94v14M12 60h14M94 60h14M26 26l10 10M84 84l10 10M26 94l10-10M84 36l10-10" />
          <path d="M51 56q2-3 4 0M65 56q2-3 4 0M52 67q8 7 16 0" />
        </g>
      </svg>

      <svg className="doodle-bit doodle-spiral" viewBox="0 0 120 120">
        <path
          {...PEN}
          d="M60 60c3-4 9 1 6 6s-13 3-13-5 12-15 21-8 7 23-6 27-26-3-26-18 14-29 31-26 27 17 22 33-22 27-39 23"
        />
      </svg>

      <svg className="doodle-bit doodle-stars" viewBox="0 0 160 110">
        <g {...PEN}>
          <path d="M40 14l7 18 19 1-15 12 6 19-17-11-16 11 5-19-15-12 19-1z" />
          <path d="M118 52l4 10 11 1-9 7 4 11-10-6-9 6 3-11-9-7 11-1z" />
          <path d="M96 18l2 6M93 21h7M24 84l2 6M21 87h7M140 96l2 5M137 98h7" />
        </g>
      </svg>

      <svg className="doodle-bit doodle-cloud" viewBox="0 0 200 110">
        <g {...PEN}>
          <path d="M40 80c-18 1-26-21-8-28-2-18 22-26 32-12 6-20 38-20 44 1 14-10 36 0 31 17 18 2 18 23 0 23z" />
          <path d="M64 98l-6 8M96 98l-6 8M128 98l-6 8" />
        </g>
      </svg>

      <svg className="doodle-bit doodle-arrow" viewBox="0 0 220 90">
        <g {...PEN}>
          <path d="M14 66c40 10 98 6 150-30" />
          <path d="M146 30l20 4-6 19" />
        </g>
        <text x="20" y="40" className="doodle-note">
          you are here-ish
        </text>
      </svg>

      <svg className="doodle-bit doodle-cube" viewBox="0 0 120 120">
        <g {...PEN}>
          <path d="M30 44l40-14 32 14-40 16z" />
          <path d="M30 44v40l32 18V60M102 44v38l-40 20" />
          <path d="M44 52l6 3M52 84l8 4M84 72l8-4" opacity="0.6" />
        </g>
      </svg>

      <svg className="doodle-bit doodle-ring" viewBox="0 0 160 160">
        <circle cx="80" cy="80" r="58" className="doodle-stain" />
        <circle cx="82" cy="78" r="52" className="doodle-stain thin" />
      </svg>

      <div className="doodle-walker">
        {[0, 1, 2, 3].map((frame) => (
          <svg key={frame} className={`doodle-frame f${frame}`} viewBox="0 0 80 120">
            <g {...PEN}>
              {/* paper boat held overhead */}
              <path d="M14 22h52l-9 12H23z" />
              <path d="M40 22V4l14 16" />
              <path d={frame % 2 ? "M30 34l-2 22M50 34l2 22" : "M30 34l-3 22M50 34l3 22"} />
              {/* head and body */}
              <circle cx="40" cy="66" r="9" />
              <path d="M40 75v24" />
              <path d="M28 56l12 21 12-21" />
              <path d={LEGS[frame]} />
            </g>
          </svg>
        ))}
      </div>
    </div>
  );
}

const LEGS = [
  "M40 99l-10 18M40 99l10 18",
  "M40 99l-5 19M40 99l7 18",
  "M40 99l-1 19M40 99l1 19",
  "M40 99l7 18M40 99l-5 19",
];
