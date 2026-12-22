// Generates the logo concept SVGs and a comparison page: node build.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const OUT = dirname(fileURLToPath(import.meta.url));

const C = {
  body: "#D9824B",
  dark: "#A9522B",
  cream: "#F7E9CB",
  ink: "#2B1D14",
  beak: "#F6B53C",
  white: "#FFFDF7",
  coral: "#F25F5C",
  yellow: "#FFE066",
  blue: "#247BA0",
  maroon: "#7A1030",
  blush: "#F7B2BD",
};

let small = false,
  uid = 0,
  seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
const f = (n) => +n.toFixed(1);

// Smooth curve through points, cut into short straight snips like scissors. [x, y, 1] is a sharp corner.
function cut(pts, k = 4, j = 0.9) {
  const n = pts.length,
    out = [];
  for (let i = 0; i < n; i++) {
    const a = pts[(i + n - 1) % n],
      b = pts[i],
      c = pts[(i + 1) % n],
      d = pts[(i + 2) % n];
    const t1 = b[2] ? [0, 0] : [(c[0] - a[0]) / 2, (c[1] - a[1]) / 2];
    const t2 = c[2] ? [0, 0] : [(d[0] - b[0]) / 2, (d[1] - b[1]) / 2];
    for (let s = 0; s < k; s++) {
      const t = s / k,
        t2_ = t * t,
        t3 = t2_ * t,
        w = s ? j : 0;
      const g = (q) =>
        (2 * t3 - 3 * t2_ + 1) * b[q] +
        (t3 - 2 * t2_ + t) * t1[q] +
        (3 * t2_ - 2 * t3) * c[q] +
        (t3 - t2_) * t2[q];
      out.push(`${f(g(0) + rnd() * w)} ${f(g(1) + rnd() * w)}`);
    }
  }
  return `M${out.join("L")}Z`;
}
const oval = (x, y, rx, ry = rx, n = 8) =>
  cut(
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * Math.PI;
      return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
    }),
    3,
    0.7
  );
const spiky = (x, y, r1, r2, n, sq = 1) =>
  cut(
    Array.from({ length: n * 2 }, (_, i) => {
      const a = (i / n) * Math.PI - Math.PI / 2,
        r = (i % 2 ? r1 : r2) + rnd() * 5;
      return [x + r * Math.cos(a), y + r * sq * Math.sin(a), 1];
    }),
    1,
    0
  );
const mirror = (pts) => pts.map(([x, y, c]) => [200 - x, y, c]);

// Layered paper: a soft offset copy underneath stands in for a shadow (no slow SVG filters).
const shade = (d, x = "") =>
  small
    ? ""
    : [
        [1, 4.5, 0.1],
        [0.6, 2.6, 0.22],
      ]
        .map(
          ([dx, dy, o]) =>
            `<path d="${d}" fill="${C.ink}" fill-opacity="${o}" transform="translate(${dx} ${dy})" ${x}/>`
        )
        .join("");
const P = (d, fill, x = "") =>
  shade(d) + `<path d="${d}" fill="${fill}" ${x}/>`;
const flat = (d, fill, x = "") => `<path d="${d}" fill="${fill}" ${x}/>`;
const line = (d, w = 5, col = C.ink) =>
  `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const sticker = (...ds) =>
  small
    ? ""
    : ds
        .map((d) =>
          shade(
            d,
            `stroke="${C.ink}" stroke-opacity=".12" stroke-width="13" stroke-linejoin="round"`
          )
        )
        .join("") +
      ds
        .map(
          (d) =>
            `<path d="${d}" fill="#fff" stroke="#fff" stroke-width="13" stroke-linejoin="round"/>`
        )
        .join("");
const beak = (x, y, w, h, tilt = 0) =>
  `<g transform="rotate(${tilt} ${x} ${y})">${P(`M${x - w} ${y}L${x} ${y - h * 0.28}L${x + w} ${y}L${x} ${y + h}Z`, C.beak)}</g>`;

// Paper eye. lid = how far down it covers (0..1), tilt = lid angle, look = pupil offset.
function eye(
  x,
  y,
  r,
  {
    lid = 0,
    tilt = 0,
    look = [0, 0],
    p = 0.52,
    fill = C.white,
    lidFill = C.dark,
    inner,
  } = {}
) {
  const id = `e${++uid}`,
    ly = y - r + 2 * r * lid;
  return (
    `<clipPath id="${id}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>` +
    P(oval(x, y, r), fill) +
    `<g clip-path="url(#${id})">` +
    (inner ??
      `<circle cx="${x + look[0]}" cy="${y + look[1]}" r="${f(r * p)}" fill="${C.ink}"/><circle cx="${f(x + look[0] + r * 0.18)}" cy="${f(y + look[1] - r * 0.1)}" r="${f(r * 0.14)}" fill="#fff"/>`) +
    (lid
      ? `<g transform="rotate(${tilt} ${x} ${ly})">${P(`M${x - 2 * r} ${ly - 3 * r}H${x + 2 * r}V${ly}H${x - 2 * r}Z`, lidFill)}</g>`
      : "") +
    `</g>`
  );
}

const concepts = [
  {
    id: "A",
    name: "Side-eye",
    idea: "The cocky one. One flopped ear, heavy lids, judging your word.",
    draw() {
      const h = cut([
        [24, 92],
        [30, 58],
        [34, 18, 1],
        [78, 40],
        [122, 40],
        [152, 30, 1],
        [188, 44, 1],
        [170, 66],
        [177, 98],
        [168, 146],
        [128, 178],
        [72, 178],
        [32, 146],
      ]);
      return (
        sticker(h) +
        P(h, C.body) +
        P(
          cut([
            [152, 30, 1],
            [188, 44, 1],
            [168, 64],
            [146, 50],
          ]),
          C.dark
        ) +
        P(oval(68, 104, 40, 42), C.cream) +
        P(oval(132, 104, 40, 42), C.cream) +
        eye(68, 100, 29, { lid: 0.46, tilt: 2, look: [11, 7] }) +
        eye(132, 100, 29, { lid: 0.2, tilt: -5, look: [11, 4] }) +
        beak(100, 126, 15, 27, -8)
      );
    },
  },
  {
    id: "B",
    name: "The W",
    idea: "The owl is a letter W: ears on top, feet at the bottom.",
    draw() {
      const w = cut(
        [
          [14, 26, 1],
          [58, 20, 1],
          [76, 54, 1],
          [84, 38, 1],
          [117, 36, 1],
          [125, 54, 1],
          [143, 20, 1],
          [187, 27, 1],
          [154, 178, 1],
          [113, 180, 1],
          [100, 150, 1],
          [86, 180, 1],
          [46, 177, 1],
        ],
        1
      );
      return (
        sticker(w) +
        P(w, C.body) +
        eye(70, 88, 29, { lid: 0.46, tilt: 2, look: [7, 7] }) +
        eye(130, 88, 29, { lid: 0.22, tilt: -5, look: [7, 4] }) +
        beak(100, 112, 15, 27)
      );
    },
  },
  {
    id: "C",
    name: "Letter eyes",
    idea: "The two letters of a round are its eyes. Most tied to the game.",
    draw() {
      const h = cut([
        [20, 100],
        [28, 60],
        [30, 20, 1],
        [76, 38],
        [124, 38],
        [170, 20, 1],
        [172, 60],
        [180, 100],
        [164, 152],
        [100, 180],
        [36, 152],
      ]);
      const T = `<path d="M46 86H84V100H72V130H58V100H46Z" fill="${C.ink}"/>`;
      const W = `<path d="M108 87H121L125 109L130 92H137L142 109L146 87H159L150 129H138L133.500 113L129 129H117Z" fill="${C.ink}"/>`;
      return (
        sticker(h) +
        P(h, C.maroon) +
        eye(65, 100, 36, {
          inner: T,
          fill: C.yellow,
          lid: 0.24,
          tilt: 3,
          lidFill: C.coral,
        }) +
        eye(135, 100, 36, {
          inner: W,
          fill: C.white,
          lid: 0.12,
          tilt: -5,
          lidFill: C.coral,
        }) +
        beak(100, 134, 15, 27)
      );
    },
  },
  {
    id: "D",
    name: "Fresh hatched",
    idea: "Baby owl still wearing its eggshell, already full of itself.",
    draw() {
      const h = cut([
        [30, 110],
        [36, 62],
        [70, 34],
        [130, 34],
        [164, 62],
        [170, 110],
        [150, 160],
        [50, 160],
      ]);
      const shell = cut([
        [20, 118, 1],
        [42, 134, 1],
        [62, 116, 1],
        [84, 138, 1],
        [104, 120, 1],
        [124, 138, 1],
        [142, 117, 1],
        [160, 134, 1],
        [181, 116, 1],
        [166, 162],
        [128, 186],
        [72, 186],
        [34, 162],
      ]);
      const cap = cut([
        [52, 50, 1],
        [66, 20],
        [100, 6],
        [136, 14],
        [156, 40, 1],
        [138, 38, 1],
        [124, 52, 1],
        [106, 38, 1],
        [90, 55, 1],
        [74, 42, 1],
      ]);
      return (
        sticker(h, shell, cap) +
        P(h, C.body) +
        eye(70, 84, 27, { lid: 0.46, tilt: 2, look: [6, 7] }) +
        eye(130, 84, 27, { lid: 0.17, tilt: -5, look: [6, 3] }) +
        beak(100, 102, 13, 22, -6) +
        P(shell, C.cream) +
        P(cap, C.cream)
      );
    },
  },
  {
    id: "E",
    name: "Peeker",
    idea: "Peeking over torn paper, waiting for you to mess up.",
    draw() {
      const card = cut(
        [
          [12, 14, 1],
          [187, 10, 1],
          [190, 187, 1],
          [10, 190, 1],
        ],
        3
      );
      const h = cut([
        [30, 130],
        [32, 84],
        [34, 36, 1],
        [78, 58],
        [122, 58],
        [166, 36, 1],
        [168, 84],
        [170, 130],
        [168, 182, 1],
        [32, 182, 1],
      ]);
      const strip = cut(
        [
          [10, 138, 1],
          [38, 132, 1],
          [62, 139, 1],
          [94, 133, 1],
          [126, 140, 1],
          [156, 132, 1],
          [190, 137, 1],
          [190, 187, 1],
          [10, 190, 1],
        ],
        2,
        2
      );
      const claw = (x) =>
        [0, 13, 26].map((d) => P(oval(x + d, 142, 7, 12), C.beak)).join("");
      return (
        sticker(card) +
        P(card, C.blue) +
        P(h, C.body) +
        eye(70, 100, 29, { look: [5, 8], lid: 0.4, tilt: 2 }) +
        eye(130, 100, 29, { look: [5, 6], lid: 0.16, tilt: -4 }) +
        beak(100, 118, 13, 20) +
        P(strip, C.cream) +
        claw(35) +
        claw(139)
      );
    },
  },
  {
    id: "F",
    name: "Trash talker",
    idea: "Its head is a speech bubble. It never shuts up.",
    draw() {
      const h = cut([
        [18, 90],
        [24, 56],
        [28, 16, 1],
        [72, 34],
        [128, 34],
        [172, 16, 1],
        [176, 56],
        [182, 90],
        [172, 134],
        [130, 154],
        [88, 156, 1],
        [44, 190, 1],
        [52, 150, 1],
        [28, 134],
      ]);
      return (
        sticker(h) +
        P(h, C.coral) +
        eye(66, 84, 31, {
          lid: 0.42,
          tilt: 3,
          look: [6, 6],
          lidFill: C.maroon,
        }) +
        eye(134, 84, 31, {
          lid: 0.14,
          tilt: -6,
          look: [6, 3],
          lidFill: C.maroon,
        }) +
        P("M88 122L112 122L101 146Z", C.maroon) +
        beak(100, 108, 18, 17, -5)
      );
    },
  },
  {
    id: "G",
    name: "Fluffball",
    idea: "Layers of snipped paper fluff. The cutest and most baby-like.",
    draw() {
      const a = spiky(100, 102, 76, 93, 19, 0.95),
        b = spiky(100, 104, 62, 76, 17, 0.95);
      const ears = [
        cut(
          [
            [34, 66, 1],
            [30, 6, 1],
            [84, 34, 1],
          ],
          1
        ),
        cut(
          [
            [166, 66, 1],
            [172, 8, 1],
            [116, 34, 1],
          ],
          1
        ),
      ];
      return (
        sticker(a, ...ears) +
        ears.map((d) => P(d, C.dark)).join("") +
        P(a, C.dark) +
        P(b, C.body) +
        P(
          cut([
            [100, 76, 1],
            [128, 58],
            [158, 84],
            [150, 126],
            [100, 158],
            [50, 126],
            [42, 84],
            [72, 58],
          ]),
          C.cream
        ) +
        eye(74, 102, 24, { p: 0.66, lid: 0.36, tilt: 2, look: [3, 4] }) +
        eye(126, 102, 24, { p: 0.66, lid: 0.12, tilt: -4, look: [3, 2] }) +
        beak(100, 118, 11, 20)
      );
    },
  },
  {
    id: "H",
    name: "Heart face",
    idea: "A barn owl. No ears and a heart-shaped face, so least like Duo.",
    draw() {
      const h = cut([
        [20, 92],
        [38, 40],
        [100, 16],
        [162, 40],
        [180, 92],
        [160, 150],
        [100, 184],
        [40, 150],
      ]);
      const heart = cut([
        [100, 58, 1],
        [122, 38],
        [156, 52],
        [162, 94],
        [138, 134],
        [100, 168, 1],
        [62, 134],
        [38, 94],
        [44, 52],
        [78, 38],
      ]);
      const o = { fill: C.ink, inner: "", lidFill: C.blush },
        glint = (x) => `<circle cx="${x}" cy="94" r="5" fill="#fff"/>`;
      return (
        sticker(h) +
        P(h, C.body) +
        P(heart, C.white) +
        eye(72, 96, 21, { ...o, lid: 0.4, tilt: 3 }) +
        glint(80).replace("94", "100") +
        eye(128, 96, 21, { ...o, lid: 0.14, tilt: -5 }) +
        glint(136) +
        beak(100, 112, 10, 27)
      );
    },
  },
  {
    id: "I",
    name: "Folded",
    idea: "Origami owl made of sharp folds. The sleekest, least silly one.",
    draw() {
      const o = "M22 22L100 52L178 22L172 112L100 184L28 112Z",
        t = (d, c) => flat(d, c, `stroke="${c}" stroke-width=".6"`);
      return (
        sticker(o) +
        (small ? "" : P(o, C.body)) +
        t("M22 22L100 52L28 112Z", C.body) +
        t("M178 22L100 52L172 112Z", "#C76F3B") +
        t("M28 112L100 52L100 184Z", C.cream) +
        t("M172 112L100 52L100 184Z", "#E6D2AA") +
        eye(66, 92, 26, {
          lid: 0.42,
          tilt: 10,
          look: [6, 5],
          lidFill: C.body,
        }) +
        eye(134, 92, 26, {
          lid: 0.24,
          tilt: -14,
          look: [6, 5],
          lidFill: "#C76F3B",
        }) +
        t("M100 92L82 114L100 146Z", C.beak) +
        t("M100 92L118 114L100 146Z", "#D8922A")
      );
    },
  },
  {
    id: "J",
    name: "The O",
    idea: "A cut-out letter O that is also the owl, so it can sit inside the name.",
    draw() {
      const card = cut(
        [
          [14, 22, 1],
          [182, 12, 1],
          [188, 180, 1],
          [20, 189, 1],
        ],
        3
      );
      const h = cut([
        [32, 104],
        [40, 68],
        [42, 30, 1],
        [80, 44],
        [120, 44],
        [158, 30, 1],
        [160, 68],
        [168, 104],
        [148, 156],
        [100, 174],
        [52, 156],
      ]);
      return (
        sticker(card) +
        P(card, C.yellow) +
        flat(h, C.ink) +
        flat(oval(100, 108, 47, 46), C.yellow) +
        eye(78, 100, 23, {
          lid: 0.44,
          tilt: 2,
          look: [5, 6],
          lidFill: C.coral,
        }) +
        eye(122, 100, 23, {
          lid: 0.15,
          tilt: -5,
          look: [5, 3],
          lidFill: C.coral,
        }) +
        beak(100, 120, 11, 20)
      );
    },
  },
];

// Round 2: F's speech-bubble owl in E's colours.
const bubble = () =>
  cut([
    [18, 90],
    [24, 56],
    [28, 16, 1],
    [72, 34],
    [128, 34],
    [172, 16, 1],
    [176, 56],
    [182, 90],
    [172, 134],
    [130, 154],
    [88, 156, 1],
    [44, 190, 1],
    [52, 150, 1],
    [28, 134],
  ]);
const smug = (lidFill, mouth, o = {}) =>
  eye(66, 84, 31, { lid: 0.42, tilt: 3, look: [6, 6], lidFill, ...o }) +
  eye(134, 84, 31, { lid: 0.14, tilt: -6, look: [6, 3], lidFill, ...o }) +
  P("M86 120L114 120L101 147Z", mouth) +
  beak(100, 108, 18, 17, -5);
const inset = (body, k = 0.82, dx = 18, dy = 17) =>
  `<g transform="translate(${dx} ${dy}) scale(${k})">${body}</g>`;
const card = (fill) => {
  const c = cut(
    [
      [12, 14, 1],
      [187, 10, 1],
      [190, 187, 1],
      [10, 190, 1],
    ],
    3
  );
  return sticker(c) + P(c, fill);
};
const round2 = [
  {
    id: "F1",
    name: "Orange talker",
    idea: "F, recoloured with E's orange owl. The simplest.",
    draw() {
      const h = bubble();
      return sticker(h) + P(h, C.body) + smug(C.dark, C.ink);
    },
  },
  {
    id: "F2",
    name: "Orange on blue",
    idea: "The same owl on E's blue paper card, ready as an app icon.",
    draw() {
      return card(C.blue) + inset(P(bubble(), C.body) + smug(C.dark, C.ink));
    },
  },
  {
    id: "F3",
    name: "Blue talker",
    idea: "Colours flipped: a blue owl with orange eyelids.",
    draw() {
      const h = bubble();
      return sticker(h) + P(h, C.blue) + smug(C.body, C.ink);
    },
  },
  {
    id: "F4",
    name: "Blue with a cream face",
    idea: "Blue owl with a cream face mask, for a stronger owl look.",
    draw() {
      const h = bubble();
      return (
        sticker(h) +
        P(h, C.blue) +
        P(
          cut([
            [100, 54, 1],
            [134, 42],
            [174, 84],
            [146, 128],
            [100, 148],
            [54, 128],
            [26, 84],
            [66, 42],
          ]),
          C.cream
        ) +
        smug(C.body, C.dark)
      );
    },
  },
  {
    id: "F5",
    name: "Peeking talker",
    idea: "F and E combined: the owl peeks over torn paper inside a blue speech bubble.",
    draw() {
      const b = cut([
        [12, 40],
        [22, 14],
        [100, 8],
        [178, 14],
        [189, 40],
        [190, 120],
        [178, 150],
        [104, 158, 1],
        [58, 193, 1],
        [62, 156, 1],
        [22, 150],
        [11, 120],
      ]);
      const id = `b${++uid}`,
        h = cut([
          [34, 150, 1],
          [36, 82],
          [36, 26, 1],
          [78, 46],
          [122, 46],
          [164, 26, 1],
          [164, 82],
          [166, 150, 1],
        ]);
      const strip = cut(
        [
          [4, 118, 1],
          [36, 112, 1],
          [60, 120, 1],
          [92, 113, 1],
          [124, 121, 1],
          [156, 113, 1],
          [198, 118, 1],
          [198, 198, 1],
          [4, 198, 1],
        ],
        2,
        2
      );
      const claw = (x) =>
        [0, 13, 26].map((d) => P(oval(x + d, 122, 7, 11), C.beak)).join("");
      return (
        sticker(b) +
        P(b, C.blue) +
        `<clipPath id="${id}"><path d="${b}"/></clipPath><g clip-path="url(#${id})">` +
        P(h, C.body) +
        eye(70, 82, 28, { look: [6, 6], lid: 0.42, tilt: 3 }) +
        eye(130, 82, 28, { look: [6, 3], lid: 0.14, tilt: -6 }) +
        beak(100, 98, 13, 20, -5) +
        P(strip, C.cream) +
        "</g>" +
        claw(36) +
        claw(138)
      );
    },
  },
  {
    id: "F6",
    name: "Orange with blue lids",
    idea: "Orange owl, with E's blue saved for the eyelids and mouth.",
    draw() {
      const h = bubble();
      return (
        sticker(h) +
        P(h, C.body) +
        P(oval(66, 86, 40, 40), C.cream) +
        P(oval(134, 86, 40, 40), C.cream) +
        smug(C.blue, "#143F55")
      );
    },
  },
];

const svg = (c, isSmall) => {
  small = isSmall;
  seed = 7 + c.id.charCodeAt(0) * 31;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${small ? "8 8 184 184" : "0 0 200 200"}">${c.draw()}</svg>`;
};

const fonts = ["Abril Fatface", "Bungee", "Rubik Mono One", "Special Elite"],
  bg = [C.white, C.coral, C.yellow, C.ink, C.blue, C.blush],
  fg = [C.ink, C.white, C.ink, C.white, C.white, C.maroon];
const word = (c, mark) =>
  [..."twolet"]
    .map((l, i) =>
      c.id === "J" && l === "o"
        ? `<span class="o">${mark}</span>`
        : `<b style="font-family:'${fonts[i % 4]}';background:${bg[i]};color:${fg[i]};transform:rotate(${[-4, 3, -2, 4, -3, 5][i]}deg)">${i % 2 ? l.toUpperCase() : l}</b>`
    )
    .join("");
const cards = (list) =>
  list
    .map((c) => {
      const big = svg(c, false),
        sm = svg(c, true);
      writeFileSync(join(OUT, `${c.id}.svg`), big);
      writeFileSync(join(OUT, `${c.id}-small.svg`), sm);
      const img = (s, w, k = "") =>
        `<img class="${k}" alt="" width="${w}" src="${s ? `${c.id}-small` : c.id}.svg">`;
      return `<section><h2>${c.id}. ${c.name}</h2><p>${c.idea}</p><div class="big">${img(0, 230)}</div><div class="row">${img(1, 64)}${img(1, 32)}${img(1, 16)}${img(1, 64, "sil")}</div><div class="word">${c.id === "J" ? "" : img(0, 62)}${word(c, img(0, 58))}</div></section>`;
    })
    .join("");
writeFileSync(
  join(OUT, "index.html"),
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Owlet logo concepts</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Abril+Fatface&family=Bungee&family=Rubik+Mono+One&family=Special+Elite&display=swap">
<style>body{margin:0;padding:28px;background:#d8c3a0;color:#2B1D14;font:15px/1.4 system-ui,sans-serif}h1{margin:0 0 4px}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:34px 26px;margin-top:26px}h2{margin:0;font-size:19px}p{margin:2px 0 8px;min-height:42px}.r{font-size:24px;margin-top:36px}.big{text-align:center}.row{display:flex;gap:16px;align-items:center;justify-content:center;background:#fffdf7;padding:8px;margin:8px 0;border-radius:3px}.sil{filter:brightness(0)}.word{display:flex;align-items:center;justify-content:center;gap:2px;height:70px}.word b{font-size:25px;font-weight:400;line-height:1;padding:5px 6px;box-shadow:0 2px 3px #0004}.o{display:flex}</style>
<h1>Owlet logo concepts</h1><div>Each one is shown large, at 64, 32 and 16 px (16 is a browser tab), as a black silhouette, and next to the name.</div><h2 class="r">Round 2: F in E's colours</h2><main>${cards(round2)}</main><h2 class="r">Round 1</h2><main>${cards(concepts)}</main></html>`
);
