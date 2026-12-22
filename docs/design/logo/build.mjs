// Builds the logo set, app icon and Owlet poses, writing the ones the game uses into client/: node build.mjs
// The PNG icons are exported from icon.svg and icon-square.svg by hand (macOS: sips -s format png -z 180 180 ...).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  C,
  P,
  beak,
  begin,
  cut,
  eye,
  flat,
  line,
  oval,
  sticker,
} from "./paper.mjs";

const OUT = dirname(fileURLToPath(import.meta.url));
const ART = "../../../client/src/assets/owlet";
const save = (name, box, body, title) => {
  const [, , w, h] = box.split(" ");
  writeFileSync(
    join(OUT, name),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w}" height="${h}" role="img" aria-label="${title}">${body}</svg>\n`
  );
};

const CAP = [
  [52, 50, 1],
  [64, 21],
  [98, 6],
  [136, 13],
  [156, 40, 1],
  [138, 37, 1],
  [124, 53, 1],
  [106, 37, 1],
  [90, 56, 1],
  [74, 41, 1],
];
const SHELL = [
  [20, 118, 1],
  [42, 134, 1],
  [62, 116, 1],
  [84, 138, 1],
  [104, 120, 1],
  [124, 138, 1],
  [142, 117, 1],
  [160, 134, 1],
  [181, 116, 1],
  [167, 160],
  [130, 186],
  [70, 186],
  [33, 160],
];
const HEAD = [
  [30, 110],
  [36, 62],
  [70, 34],
  [130, 34],
  [164, 62],
  [170, 110],
  [150, 142],
  [50, 142],
];
const LOGO_EYES = [
  { lid: 0.46, tilt: 2, look: [6, 7] },
  { lid: 0.17, tilt: -5, look: [6, 3] },
];

const move = (body, { x = 0, y = 0, rot = 0, cx = 104, cy = 34 } = {}) =>
  `<g transform="translate(${x} ${y}) rotate(${rot} ${cx} ${cy})">${body}</g>`;
const wing = (x, rot) => {
  const d = cut([
    [0, -8],
    [15, 8],
    [13, 34],
    [0, 50, 1],
    [-13, 34],
    [-15, 8],
  ]);
  return move(sticker(d) + P(d, C.dark), { x, y: 118, rot, cx: 0, cy: 0 });
};
const drop = (x, y) => P(`M${x} ${y}q9 14 0 19q-9 -5 0 -19Z`, C.blue);
const star = (x, y, r = 10) =>
  P(
    `M${x} ${y - r}l${r * 0.3} ${r * 0.7}l${r * 0.7} ${r * 0.3}l${-r * 0.7} ${r * 0.3}l${-r * 0.3} ${r * 0.7}l${-r * 0.3} ${-r * 0.7}l${-r * 0.7} ${-r * 0.3}l${r * 0.7} ${-r * 0.3}Z`,
    C.yellow
  );
const smile = (x) => line(`M${x - 18} 90Q${x} 62 ${x + 18} 90`, 7);
const squeeze = (x, s) =>
  line(`M${x - 13 * s} 72L${x + 13 * s} 84L${x - 13 * s} 96`, 7);

function owl({
  eyes = LOGO_EYES,
  face,
  open = false,
  sink = 0,
  cap = {},
  capColor = C.cream,
  crown = false,
  wings,
  tilt = -6,
  extras = "",
} = {}) {
  const head = cut(HEAD),
    shell = cut(SHELL),
    capD = cut(CAP);
  const faceArt =
    (face ?? eye(70, 84, 27, eyes[0]) + eye(130, 84, 27, eyes[1])) +
    (open
      ? P("M87 108L113 108L100 132Z", C.maroon) + beak(100, 99, 15, 14, tilt)
      : beak(100, 102, 13, 22, tilt));
  const lid = crown ? { x: 0, y: 2, rot: 176, cx: 104, cy: 30 } : cap;
  return (
    (wings ? wing(28, wings[0]) + wing(172, wings[1]) : "") +
    move(sticker(head), { y: sink }) +
    sticker(shell) +
    move(sticker(capD), lid) +
    move(P(head, C.body) + faceArt, { y: sink }) +
    P(shell, C.cream) +
    line("M58 150l7 9l-4 8l8 8", 2.6, "#CDB88F") +
    move(P(capD, crown ? C.yellow : capColor), lid) +
    extras
  );
}

mkdirSync(join(OUT, ART), { recursive: true });

// Logo
begin(131);
const mark = owl();
save("logo-mark.svg", "0 -8 200 210", mark, "Twolet");

// Name: letters are drawn shapes, so no fonts are needed.
const LETTERS = {
  T: "M-23 -31L23 -29V-13L8 -14L9 31L-8 30V-14L-23 -13Z",
  W: "M-32 -30L-16 -31L-11 4L-6 -18H6L11 4L16 -30L32 -29L20 31L6 30L0 8L-6 31L-20 30Z",
  L: "M-19 -31L-2 -30V14L21 13L20 30L-18 31Z",
  E: "M-18 -30L20 -31V-15H-2V-7L15 -8V7H-2V15L20 14V30L-19 31Z",
};
const SCRAPS = [
  ["T", C.coral, C.white, -4],
  ["W", C.yellow, C.ink, 3],
  ["O", C.blue, C.white, -3],
  ["L", C.white, C.ink, 4],
  ["E", C.ink, C.yellow, -3],
  ["T", C.blush, C.maroon, 5],
];
const word = SCRAPS.map(([l, bg, fg, rot], i) => {
  const scrap = cut(
    [
      [-40, -45, 1],
      [39, -47, 1],
      [41, 45, 1],
      [-38, 47, 1],
    ],
    3,
    1.6
  );
  const glyph =
    l === "O"
      ? flat(
          cut([
            [0, -33],
            [22, -22],
            [28, 0],
            [22, 22],
            [0, 33],
            [-22, 22],
            [-28, 0],
            [-22, -22],
          ]),
          fg
        ) + flat(oval(0, 0, 11, 15), bg)
      : flat(LETTERS[l], fg);
  return `<g transform="translate(${258 + i * 84} ${108 + [2, -5, 4, -3, 5, -2][i]}) rotate(${rot})">${P(scrap, bg)}${glyph}</g>`;
}).join("");
save("logo-with-name.svg", "0 -8 734 210", mark + word, "Twolet");
save(`${ART}/name.svg`, "206 48 524 118", word, "Twolet");

// Icon: bigger face, fewer teeth, on blue so the cream shell shows on any tab colour.
const icon = (rx) => {
  begin(131, true);
  const art =
    flat(
      cut([
        [20, 120],
        [28, 66],
        [66, 34],
        [134, 34],
        [172, 66],
        [180, 120],
        [176, 170, 1],
        [24, 170, 1],
      ]),
      C.body
    ) +
    eye(62, 96, 36, { lid: 0.42, tilt: 2, look: [7, 8], p: 0.56 }) +
    eye(138, 96, 36, { lid: 0.14, tilt: -5, look: [7, 3], p: 0.56 }) +
    beak(100, 116, 17, 28, -6) +
    flat(
      "M0 138L34 158L68 140L100 164L132 140L166 158L200 138V200H0Z",
      C.cream
    ) +
    flat(
      cut([
        [42, 54, 1],
        [60, 20],
        [100, 6],
        [142, 14],
        [164, 46, 1],
        [134, 38, 1],
        [106, 60, 1],
        [74, 40, 1],
      ]),
      C.cream
    );
  return `<clipPath id="tile"><rect width="200" height="200" rx="${rx}"/></clipPath><g clip-path="url(#tile)"><rect width="200" height="200" fill="${C.blue}"/>${art}</g>`;
};
save("../../../client/public/icon.svg", "0 0 200 200", icon(40), "Twolet");
save("icon-square.svg", "0 0 200 200", icon(0), "Twolet"); // phones round the corners themselves

// Mascot poses
const both = (o) => [o, o];
const poses = {
  idle: {
    eyes: both({ lid: 0.16, tilt: 0, look: [3, 3] }),
    wings: [14, -14],
    tilt: 0,
  },
  smug: { cap: { rot: 6, x: 3 } },
  panic: {
    eyes: both({ p: 0.2 }),
    open: true,
    tilt: 0,
    wings: [128, -128],
    cap: { y: -20, rot: -14 },
    extras: drop(16, 44) + drop(184, 52),
  },
  cheer: {
    face: smile(70) + smile(130),
    open: true,
    tilt: 0,
    wings: [148, -148],
    cap: { y: -27, x: 6, rot: 16 },
    extras: star(8, 22) + star(192, 18, 12) + star(202, 140, 8),
  },
  laugh: {
    face: squeeze(70, 1) + squeeze(130, -1),
    open: true,
    tilt: 0,
    wings: [42, -42],
    cap: { y: -8, rot: -9 },
    extras: drop(30, 88) + drop(170, 88),
  },
  sulk: {
    eyes: [
      { lid: 0.46, tilt: -9, look: [-2, 9] },
      { lid: 0.46, tilt: 9, look: [-2, 9] },
    ],
    sink: 20,
    cap: { y: 17, rot: -3 },
    wings: [4, -4],
    tilt: 0,
  },
  gloat: {
    crown: true,
    wings: [122, -122],
    extras: star(12, 30, 12) + star(190, 22) + star(204, 150, 8),
  },
};
for (const [name, o] of Object.entries(poses)) {
  begin(131);
  save(`${ART}/${name}.svg`, "-25 -35 250 240", owl(o), `Owlet, ${name}`);
}
