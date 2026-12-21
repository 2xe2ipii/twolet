import { useId } from "react";
import type { OwletPose } from "../../utils/owletPose";

const COLLAGE_PALETTE = {
  body: "#D9824B",
  belly: "#F4E6C8",
  wing: "#B65F35",
  line: "#2B1D14",
};

// Wing angles (deg) around each shoulder; positive left / negative right = outward.
const WINGS: Record<OwletPose, [number, number, number]> = {
  idle: [12, -12, 0],
  smug: [-48, 48, 0],
  panic: [125, -125, 0],
  cheer: [150, -150, 0],
  laugh: [-28, 28, 0],
  sulk: [2, -2, 6],
  gloat: [135, -135, 0],
};

const ANIM: Record<OwletPose, string> = {
  idle: "owlet-bob",
  smug: "owlet-tilt",
  panic: "owlet-shake",
  cheer: "owlet-jump",
  laugh: "owlet-wobble",
  sulk: "owlet-slump",
  gloat: "owlet-bounce",
};

function Eye({
  cx,
  pose,
  side,
  line,
  lid,
}: {
  cx: number;
  pose: OwletPose;
  side: 1 | -1;
  line: string;
  lid: string;
}) {
  const cy = 62;
  if (pose === "cheer") {
    return (
      <path
        d={`M${cx - 9} ${cy + 3} Q${cx} ${cy - 9} ${cx + 9} ${cy + 3}`}
        fill="none"
        stroke={line}
        strokeWidth={3.5}
        strokeLinecap="round"
      />
    );
  }
  if (pose === "laugh") {
    const d =
      side === -1
        ? `M${cx - 8} ${cy - 6} L${cx + 6} ${cy} L${cx - 8} ${cy + 6}`
        : `M${cx + 8} ${cy - 6} L${cx - 6} ${cy} L${cx + 8} ${cy + 6}`;
    return (
      <path
        d={d}
        fill="none"
        stroke={line}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  const r = pose === "panic" ? 18 : 16;
  const pupil =
    pose === "panic" ? 2.6 : pose === "smug" || pose === "gloat" ? 6 : 7;
  const px = pose === "smug" || pose === "gloat" ? cx + 3 * side * -1 + 3 : cx;
  const py =
    pose === "sulk"
      ? cy + 6
      : pose === "smug" || pose === "gloat"
        ? cy + 3
        : cy + 1;
  const lidded = pose === "smug" || pose === "gloat" || pose === "sulk";

  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="#FFFDF7"
        stroke={line}
        strokeWidth={2.5}
      />
      <circle cx={px} cy={py} r={pupil} fill="#1E1611" />
      <circle cx={px + 2} cy={py - 2.5} r={pupil > 3 ? 2 : 0.8} fill="#fff" />
      {lidded && (
        <path
          d={`M${cx - r - 1} ${cy - (pose === "sulk" ? 1 : 3)} L${cx + r + 1} ${cy - (pose === "sulk" ? 1 : 3)} L${cx + r + 1} ${cy - r - 2} L${cx - r - 1} ${cy - r - 2} Z`}
          fill={lid}
          stroke={line}
          strokeWidth={2.5}
        />
      )}
    </g>
  );
}

export function Owlet({
  pose,
  size = 140,
  className = "",
}: {
  pose: OwletPose;
  size?: number;
  className?: string;
}) {
  const uid = useId().replace(/[:]/g, "");
  const c = COLLAGE_PALETTE;
  const [wl, wr, droop] = WINGS[pose];
  const line = c.line;
  const sw = 3;
  const mouthOpen = pose === "cheer" || pose === "laugh" || pose === "panic";
  const beakFill = "#F2A93B";

  const bodyPath =
    "M60 30 C88 30 101 52 101 78 C101 104 84 120 60 120 C36 120 19 104 19 78 C19 52 32 30 60 30 Z";

  return (
    <svg
      viewBox="-10 -10 140 145"
      width={size}
      height={size * (145 / 140)}
      className={`overflow-visible shrink-0 ${className}`}
      role="img"
      aria-label={`Owlet, ${pose}`}
    >
      <defs>
        <filter id={`rough-${uid}`}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.035"
            numOctaves="2"
            seed="3"
          />
          <feDisplacementMap in="SourceGraphic" scale={2.2} />
        </filter>
        <filter
          id={`shadow-${uid}`}
          x="-20%"
          y="-20%"
          width="140%"
          height="140%"
        >
          <feDropShadow dx="2" dy="4" stdDeviation="2.5" floodOpacity="0.25" />
        </filter>
        <pattern
          id={`news-${uid}`}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
        >
          <rect width="6" height="1.2" fill="#2B1D14" opacity="0.35" />
        </pattern>
        <pattern
          id={`dots-${uid}`}
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="3.5" cy="3.5" r="1.6" fill="#FFF1D6" opacity="0.75" />
        </pattern>
      </defs>

      <g
        className={ANIM[pose]}
        style={{ transformOrigin: "60px 120px", transformBox: "view-box" }}
      >
        <g filter={`url(#shadow-${uid})`}>
          <g filter={`url(#rough-${uid})`}>
            {/* sticker cut-out border */}
            <path
              d={bodyPath}
              fill="#fff"
              stroke="#fff"
              strokeWidth={14}
              strokeLinejoin="round"
            />

            {/* feet */}
            {[48, 72].map((x) => (
              <path
                key={x}
                d={`M${x - 7} 121 l4 -6 l3 6 l3 -6 l3 6 l1 -6`}
                fill={beakFill}
                stroke={line}
                strokeWidth={2}
                strokeLinejoin="round"
              />
            ))}

            {/* wings */}
            {[
              { x: 26, a: wl, k: "l" },
              { x: 94, a: wr, k: "r" },
            ].map((w) => (
              <g
                key={w.k}
                transform={`translate(${w.x} ${72 + droop}) rotate(${w.a})`}
              >
                <ellipse
                  cx="0"
                  cy="20"
                  rx="11"
                  ry="22"
                  fill={c.wing}
                  stroke={line}
                  strokeWidth={sw}
                />
                <ellipse
                  cx="0"
                  cy="20"
                  rx="11"
                  ry="22"
                  fill={`url(#dots-${uid})`}
                />
              </g>
            ))}

            {/* ear tufts */}
            <path
              d="M30 46 L24 24 L44 36 Z"
              fill={c.body}
              stroke={line}
              strokeWidth={sw}
              strokeLinejoin="round"
            />
            <path
              d="M90 46 L96 24 L76 36 Z"
              fill={c.body}
              stroke={line}
              strokeWidth={sw}
              strokeLinejoin="round"
            />

            {/* body */}
            <path d={bodyPath} fill={c.body} stroke={line} strokeWidth={sw} />
            <path d={bodyPath} fill={`url(#news-${uid})`} />

            {/* fuzzy baby head fluff (half-fledged) */}
            <path
              d="M48 33 q2 -10 8 -3 q4 -12 8 0 q6 -8 8 3"
              fill={c.body}
              stroke={line}
              strokeWidth={sw}
              strokeLinecap="round"
            />
            {/* side fuzz */}
            <path
              d="M20 84 q-6 2 -3 7 M100 84 q6 2 3 7 M22 96 q-6 3 -1 7 M98 96 q6 3 1 7"
              fill="none"
              stroke={line}
              strokeWidth={2}
              strokeLinecap="round"
            />

            {/* belly */}
            <ellipse
              cx="60"
              cy="94"
              rx="25"
              ry="23"
              fill={c.belly}
              stroke={line}
              strokeWidth={sw * 0.8}
            />
            <ellipse
              cx="60"
              cy="94"
              rx="25"
              ry="23"
              fill={`url(#news-${uid})`}
              opacity="0.6"
            />
            {[
              [-10, 88],
              [0, 96],
              [10, 88],
              [-6, 104],
              [6, 104],
            ].map(([dx, y], i) => (
              <path
                key={i}
                d={`M${60 + dx - 4} ${y} q4 4 8 0`}
                fill="none"
                stroke={line}
                strokeWidth={1.8}
                strokeLinecap="round"
                opacity="0.7"
              />
            ))}

            {/* eyes */}
            <Eye cx={44} pose={pose} side={-1} line={line} lid={c.body} />
            <Eye cx={76} pose={pose} side={1} line={line} lid={c.body} />

            {/* brows */}
            {pose === "smug" && (
              <path
                d="M66 40 q10 -8 20 -2"
                fill="none"
                stroke={line}
                strokeWidth={3}
                strokeLinecap="round"
              />
            )}
            {pose === "sulk" && (
              <>
                <path
                  d="M32 46 L54 50"
                  stroke={line}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
                <path
                  d="M88 46 L66 50"
                  stroke={line}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              </>
            )}
            {pose === "panic" && (
              <>
                <path
                  d="M30 38 q12 -8 22 0"
                  fill="none"
                  stroke={line}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
                <path
                  d="M68 38 q12 -8 22 0"
                  fill="none"
                  stroke={line}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              </>
            )}

            {/* beak */}
            {mouthOpen ? (
              <>
                <path
                  d="M51 73 L69 73 L60 80 Z"
                  fill={beakFill}
                  stroke={line}
                  strokeWidth={sw * 0.8}
                  strokeLinejoin="round"
                />
                <path
                  d="M53 80 L67 80 L60 90 Z"
                  fill="#7a2d1a"
                  stroke={line}
                  strokeWidth={sw * 0.8}
                  strokeLinejoin="round"
                />
              </>
            ) : (
              <path
                d="M52 73 L68 73 L60 84 Z"
                fill={beakFill}
                stroke={line}
                strokeWidth={sw * 0.8}
                strokeLinejoin="round"
                transform={
                  pose === "smug" || pose === "gloat"
                    ? "rotate(-8 60 76)"
                    : pose === "sulk"
                      ? "translate(0 2)"
                      : undefined
                }
              />
            )}
          </g>
        </g>

        {/* pose extras (not roughened, read as stickers/marks) */}
        {pose === "panic" && (
          <>
            <path d="M104 40 q5 9 0 12 q-5 -3 0 -12 Z" fill="#5BA7E0" />
            <path d="M14 48 q5 9 0 12 q-5 -3 0 -12 Z" fill="#5BA7E0" />
          </>
        )}
        {pose === "laugh" && (
          <>
            <path d="M30 70 q-3 8 1 10 q3 -2 -1 -10 Z" fill="#5BA7E0" />
            <path d="M90 70 q3 8 -1 10 q-3 -2 1 -10 Z" fill="#5BA7E0" />
            <text
              x="96"
              y="30"
              fontSize="14"
              fontWeight="900"
              fill="#E4572E"
              transform="rotate(15 96 30)"
            >
              HA
            </text>
            <text
              x="-6"
              y="26"
              fontSize="11"
              fontWeight="900"
              fill="#E4572E"
              transform="rotate(-15 0 26)"
            >
              HA
            </text>
          </>
        )}
        {pose === "sulk" && (
          <path
            d="M40 12 q-8 -10 4 -12 q4 -8 12 -2 q10 -6 12 4 q10 2 2 10 Z"
            fill="#9AA0AA"
            opacity="0.8"
          />
        )}
        {pose === "gloat" && (
          <path
            d="M42 30 L46 10 L54 22 L60 6 L66 22 L74 10 L78 30 Z"
            fill="#F6C343"
            stroke="#B8860B"
            strokeWidth={2}
            strokeLinejoin="round"
          />
        )}
        {(pose === "cheer" || pose === "gloat") &&
          [
            [4, 20],
            [112, 26],
            [108, 96],
            [0, 92],
          ].map(([x, y], i) => (
            <path
              key={i}
              d={`M${x} ${y - 7} L${x + 2} ${y - 2} L${x + 7} ${y} L${x + 2} ${y + 2} L${x} ${y + 7} L${x - 2} ${y + 2} L${x - 7} ${y} L${x - 2} ${y - 2} Z`}
              fill="#F6C343"
            />
          ))}

        {/* masking tape holding the sticker on the board */}
        <rect
          x="16"
          y="20"
          width="30"
          height="10"
          fill="#FFF3B0"
          opacity="0.75"
          transform="rotate(-30 31 25)"
        />
      </g>
    </svg>
  );
}
