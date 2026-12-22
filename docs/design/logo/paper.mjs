// Cut-paper drawing helpers for the Fresh Hatched logo and poses.
export const C = {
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
// Each drawing sets its own seed, so the "hand-cut" wobble is the same every time.
export function begin(newSeed, flatShapes = false) {
  seed = newSeed;
  small = flatShapes;
}
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
const f = (n) => +n.toFixed(1);

// Smooth curve through points, cut into short straight snips like scissors. [x, y, 1] is a sharp corner.
export function cut(pts, k = 4, j = 0.9) {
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
export const oval = (x, y, rx, ry = rx, n = 8) =>
  cut(
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * 2 * Math.PI;
      return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
    }),
    3,
    0.7
  );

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
export const P = (d, fill, x = "") =>
  shade(d) + `<path d="${d}" fill="${fill}" ${x}/>`;
export const flat = (d, fill, x = "") => `<path d="${d}" fill="${fill}" ${x}/>`;
export const line = (d, w = 5, col = C.ink) =>
  `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const sticker = (...ds) =>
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
export const beak = (x, y, w, h, tilt = 0) =>
  `<g transform="rotate(${tilt} ${x} ${y})">${P(`M${x - w} ${y}L${x} ${y - h * 0.28}L${x + w} ${y}L${x} ${y + h}Z`, C.beak)}</g>`;

// Paper eye. lid = how far down it covers (0..1), tilt = lid angle, look = pupil offset.
export function eye(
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
