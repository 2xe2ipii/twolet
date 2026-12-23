import type { ReactNode } from "react";

const SCRAPS = [
  { bg: "#F25F5C", fg: "#fff", font: '"Abril Fatface", Georgia, serif' },
  { bg: "#FFE066", fg: "#1d1d1d", font: '"Rubik Mono One", sans-serif' },
  { bg: "#247BA0", fg: "#fff", font: "Georgia, serif" },
  { bg: "#fff", fg: "#111", font: '"Bungee", Impact, sans-serif' },
  { bg: "#111", fg: "#FFE066", font: '"Special Elite", monospace' },
  { bg: "#70C1B3", fg: "#111", font: "Impact, sans-serif" },
  { bg: "#F7B2BD", fg: "#7a1030", font: '"Abril Fatface", Georgia, serif' },
];

// Stable pseudo-random per (char, index) so letters don't re-shuffle each render.
function pickScrap(ch: string, index: number) {
  const code = ch.charCodeAt(0) || 65;
  const h = (code * 31 + index * 17) % 997;
  return {
    ...SCRAPS[h % SCRAPS.length],
    rot: ((h % 15) - 7) * 1.4,
    lift: (h % 7) - 3,
  };
}

export function Cutout({
  ch,
  index = 0,
  size = "text-3xl",
  pad = "px-2 py-1",
  className = "",
}: {
  ch: string;
  index?: number;
  size?: string;
  pad?: string;
  className?: string;
}) {
  const scrap = pickScrap(ch, index);
  return (
    <span
      className={`inline-block ${size} ${pad} leading-none shadow-[2px_3px_0_rgba(0,0,0,.25)] select-none ${className}`}
      style={{
        background: scrap.bg,
        color: scrap.fg,
        fontFamily: scrap.font,
        transform: `rotate(${scrap.rot}deg) translateY(${scrap.lift}px)`,
      }}
    >
      {ch === " " ? "\u00A0" : ch}
    </span>
  );
}

/** Roughly how wide a line of tiles is, in multiples of its font size. */
const ransomLineWidth = (tiles: number, spaces: number) =>
  Math.max(1, tiles * 1.78 + spaces * 0.55 + 0.6);

export function Ransom({
  text,
  size = "text-3xl",
  pad = "px-2 py-1",
  className = "",
  singleLine = false,
  maxSize = "2.25rem",
  minSize = "0.75rem",
}: {
  text: string;
  size?: string;
  pad?: string;
  className?: string;
  singleLine?: boolean;
  maxSize?: string;
  minSize?: string;
}) {
  // Group characters into words while preserving original char indices so
  // pickScrap() stays deterministic and words never split mid-word on wrap.
  const words: Array<Array<{ ch: string; index: number }>> = [];
  let current: Array<{ ch: string; index: number }> = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === " ") {
      if (current.length > 0) {
        words.push(current);
        current = [];
      }
    } else {
      current.push({ ch, index: i });
    }
  }
  if (current.length > 0) words.push(current);

  if (singleLine) {
    const nonSpaceCount = words.reduce((sum, w) => sum + w.length, 0);
    const spaceCount = Math.max(0, words.length - 1);
    const effectiveUnits = ransomLineWidth(nonSpaceCount, spaceCount);
    return (
      <span
        className={`block w-full [container-type:inline-size] ${className}`}
        aria-label={text}
      >
        <span
          className="inline-flex flex-nowrap items-center justify-center gap-[0.5em] py-1"
          style={{
            fontSize: `clamp(${minSize}, calc(100cqi / ${effectiveUnits.toFixed(2)}), ${maxSize})`,
          }}
        >
          {words.map((word, wIdx) => (
            <span
              key={wIdx}
              className="inline-flex flex-nowrap items-center gap-[0.16em]"
            >
              {word.map(({ ch, index }) => (
                <Cutout
                  key={index}
                  ch={ch}
                  index={index}
                  size=""
                  pad="px-[0.28em] py-[0.16em]"
                />
              ))}
            </span>
          ))}
        </span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 ${className}`}
      aria-label={text}
    >
      {words.map((word, wIdx) => (
        <span key={wIdx} className="inline-flex flex-nowrap items-center gap-1">
          {word.map(({ ch, index }) => (
            <Cutout key={index} ch={ch} index={index} size={size} pad={pad} />
          ))}
        </span>
      ))}
    </span>
  );
}

const MAX_TILES_PER_LINE = 12;

/**
 * One word of any length, always inside its container: it shrinks to fit, and
 * a long word breaks into even lines so its letters stay readable.
 */
export function RansomWord({
  text,
  maxSize,
}: {
  text: string;
  maxSize: string;
}) {
  const chars = [...text];
  const lineCount = Math.ceil(chars.length / MAX_TILES_PER_LINE);
  const perLine = Math.ceil(chars.length / lineCount);
  const lines = Array.from({ length: lineCount }, (_, i) =>
    chars.slice(i * perLine, (i + 1) * perLine)
  );

  return (
    <span className="block w-full [container-type:inline-size]">
      <span
        className="flex flex-col items-center gap-[0.3em] py-1"
        aria-label={text}
        style={{
          fontSize: `min(100cqi / ${ransomLineWidth(perLine, 0).toFixed(2)}, ${maxSize})`,
        }}
      >
        {lines.map((line, i) => (
          <span key={i} className="flex items-center gap-[0.16em]">
            {line.map((ch, j) =>
              ch === " " ? (
                <span key={j} className="w-[0.55em]" />
              ) : (
                <Cutout
                  key={j}
                  ch={ch}
                  index={i * perLine + j}
                  size=""
                  pad="px-[0.28em] py-[0.16em]"
                />
              )
            )}
          </span>
        ))}
      </span>
    </span>
  );
}

export function Tape({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute h-5 w-14 bg-[#FFF3B0]/80 shadow-sm ${className}`}
    />
  );
}

export function TornBubble({
  text,
  tilt = -3,
  tail,
  className = "",
}: {
  text: string;
  tilt?: number;
  tail?: "left";
  className?: string;
}) {
  return (
    <div
      className={`relative ${className}`}
      style={{ transform: `rotate(${tilt}deg)` }}
    >
      {tail === "left" && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -left-2.5 bottom-3 h-4 w-4 bg-[#FFFDF7] shadow-[-2px_3px_0_rgba(0,0,0,.18)]"
          style={{
            clipPath: "polygon(100% 0, 0 65%, 100% 100%)",
          }}
        />
      )}
      {/* eslint-disable-next-line no-restricted-syntax -- the Owlet speaks on torn paper */}
      <div className="relative bg-[#FFFDF7] px-3 py-2 text-xs sm:text-sm font-bold text-neutral-900 shadow-[3px_4px_0_rgba(0,0,0,.2)] font-typewriter torn-bubble-clip">
        {text}
      </div>
    </div>
  );
}

export function FuseTimer({
  ratio,
  urgent = false,
  className = "",
}: {
  ratio: number;
  urgent?: boolean;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(1, ratio));
  return (
    <div className={`h-5 bg-black/15 shadow-inner ${className}`}>
      <div
        className={`h-full transition-[width] duration-100 ease-linear torn-fuse-clip ${
          urgent ? "bg-[#F25F5C]" : "bg-[#FFFDF7]"
        }`}
        style={{ width: `${clamped * 100}%` }}
      />
    </div>
  );
}

export function PaperCard({
  children,
  className = "",
  tilt = 0,
}: {
  children: ReactNode;
  className?: string;
  tilt?: number;
}) {
  return (
    <div
      className={`relative bg-[#FFFDF7] text-neutral-900 shadow-[4px_5px_0_rgba(0,0,0,.25)] border-2 border-neutral-900/10 ${className}`}
      style={tilt ? { transform: `rotate(${tilt}deg)` } : undefined}
    >
      {children}
    </div>
  );
}
