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

export function Ransom({
  text,
  size = "text-3xl",
  pad = "px-2 py-1",
  className = "",
}: {
  text: string;
  size?: string;
  pad?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex flex-wrap justify-center gap-1 ${className}`}
      aria-label={text}
    >
      {text.split("").map((ch, i) => (
        <Cutout key={i} ch={ch} index={i} size={size} pad={pad} />
      ))}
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
