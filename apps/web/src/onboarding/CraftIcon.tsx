/** Cut-paper pictures for each craft, in place of system emoji. */
const INK = "#4a1f2b";

export function CraftIcon({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true">
      {icon(id)}
    </svg>
  );
}

function icon(id: string) {
  switch (id) {
    case "visual":
      return (
        <>
          <path
            d="M6 26C6 13 16 6 26 7s17 9 15 19c-1 6-7 5-10 5s-4 3-3 6-3 6-9 4S6 34 6 26z"
            fill="#fff8ef"
          />
          <circle cx="16" cy="19" r="3.5" fill="#ff5c8a" />
          <circle cx="26" cy="15" r="3.5" fill="#7fd6b8" />
          <circle cx="15" cy="30" r="3.5" fill="#8f6cf0" />
          <circle cx="33" cy="22" r="3" fill="#ffc857" />
        </>
      );
    case "photography":
      return (
        <>
          <path d="M5 15l9-1 3-5h13l3 5 10 1-1 24-37-1z" fill="#b79cf5" />
          <circle cx="24" cy="26" r="9" fill="#fff8ef" />
          <circle cx="24" cy="26" r="5" fill={INK} />
          <rect x="35" y="18" width="5" height="3" fill="#ffd36e" />
        </>
      );
    case "music":
      return (
        <>
          <path d="M18 9l22-5v6l-16 4v20h-6z" fill="#ff5c8a" />
          <path d="M34 8l6-1.500V30h-6z" fill="#ff5c8a" />
          <ellipse cx="16" cy="35" rx="8" ry="6" fill={INK} />
          <ellipse cx="33" cy="31" rx="7" ry="5.5" fill={INK} />
        </>
      );
    case "writing":
      return (
        <>
          <path d="M8 6l28 2-2 36-28-3z" fill="#fff8ef" />
          <path d="M13 16l17 1M13 23l17 1M12 30l11 .7" stroke="#b79cf5" strokeWidth="2.5" />
          <path d="M30 40l3-11 10-17 5 3-10 17z" fill="#ffd36e" />
          <path d="M30 40l3-11 5 3z" fill={INK} />
        </>
      );
    case "film":
      return (
        <>
          <path d="M5 20h38l-2 22-34-1z" fill="#7fd6b8" />
          <path d="M4 12l37-7 2 8-37 7z" fill={INK} />
          <path d="M12 11l5 7M22 9l5 7M32 7l5 7" stroke="#fff8ef" strokeWidth="3" />
          <path d="M20 26l10 5-10 6z" fill="#fff8ef" />
        </>
      );
    default:
      return (
        <>
          <path d="M12 6h24l-2 5 2 26-2 5H14l-2-5 2-26z" fill="#ff8a5c" />
          <path d="M14 14h20M14 20h20M14 26h20M14 32h20" stroke="#ffd36e" strokeWidth="3.5" />
          <path
            d="M34 22c8 2 10 10 6 18"
            stroke={INK}
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
        </>
      );
  }
}
