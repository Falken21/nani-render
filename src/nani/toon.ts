// Our own flat 2D cartoon cast (riflemen, officer, townsfolk, kid, parent) + 2D effects, drawn on a canvas.
// Construction v2 (characters.md, our own cast): superellipse heads (pointed crown 1.75 / full jaw 2.3, chin taper,
// seeded side bulge + tilt), bean torsos, single-stroke limbs with ink-dot hands, a thick-thin plum outline weighted
// away from the light, soft painted crescents, deadpan lidded eyes, no blush, no catchlights.
// Design space 600 x 1000 units (soles at y = 975); the canvas transform scales it.
export const INK = "#241726";
export const SKIN = "#ffe2c2";
const WHITE = "#ffffff";
const MOUTH = "#5a1e28";
const TONGUE = "#e86e78";
type C3 = [number, number, number];
const SH_SKIN: C3 = [0.96, 0.86, 0.84]; // measured shadow/lit ratio on skin heads
const SH_CLOTH: C3 = [0.64, 0.66, 0.74]; // torsos: lit side -> far side ~0.65
const SH_FELT: C3 = [0.62, 0.62, 0.7];

export type Build = "adult" | "stout" | "kid";
export type Outfit = {
  jacket: string; pants: string; boots: string; hat?: string | null; belt?: string | null; buttons?: string; rifle?: boolean;
  sash?: string; dsash?: string; sword?: boolean; moustache?: string; skin?: string; head?: number; cap?: string; hair?: string; dress?: string;
  build?: Build;
};
type P2 = [number, number];

const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const mul = (c: string, m: C3) => {
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number, k: number) => Math.min(255, Math.round(v * k)).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255, m[0])}${ch((n >> 8) & 255, m[1])}${ch(n & 255, m[2])}`;
};
export const shade = (c: string, k: number) => mul(c, [k, k, k]);
export const mix = (a: string, b: string, t: number) => {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
};
/** deterministic per-character random in [0, 1) */
const rnd = (seed: number, k: number) => { const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const rotPts = (pts: P2[], a: number, cx: number, cy: number): P2[] =>
  pts.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)]);
const rotAbout = (q: P2, a: number, c: P2): P2 => rotPts([q], a, c[0], c[1])[0];
const lerp2 = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** smooth curve from a through (near) k to b, as a polyline */
const curve = (a: P2, k: P2, b: P2, n = 10): P2[] => {
  const c: P2 = [2 * k[0] - (a[0] + b[0]) / 2, 2 * k[1] - (a[1] + b[1]) / 2], out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push([s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]);
  }
  return out;
};

export const RIFLEMAN: Outfit = { jacket: "#357650", pants: "#3d4440", boots: INK, hat: "shako", belt: "#f1efe6", buttons: "#d9dde0", rifle: true };
export const OFFICER: Outfit = { ...RIFLEMAN, hat: "shako_tall", buttons: "#e8c45a", sash: "#c0353a", sword: true, moustache: "#4a3020", rifle: false, belt: null, build: "stout" };
export const KID: Outfit = { jacket: "#f08a2c", pants: "#3b5b9a", boots: "#f4f1ea", hat: "cap", cap: "#e2453c", build: "kid" };
export const PARENT: Outfit = { jacket: "#7b5ac9", pants: "#3b3f52", boots: "#5a3b2a", hat: "hair", hair: "#5a3b2a" };
export const SKINS = [SKIN, "#f5c9a0", "#ecd0b6", "#c99067"];

export const soldier = (v = 0, extra: Partial<Outfit> = {}): Outfit => {
  const o: Outfit = { ...RIFLEMAN, skin: SKINS[v % 4] };
  if (v % 4 === 1) o.moustache = "#4a3426";
  if (v % 4 === 3) o.moustache = "#2a201a";
  return { ...o, ...extra };
};

export const townsfolk = (v = 0): Outfit => {
  const coats = ["#3f6fb5", "#8c3b4a", "#5d7a3a", "#b5653f", "#2f5f6a", "#7b5ac9"];
  const o: Outfit = { jacket: coats[v % 6], pants: "#3b3f52", boots: "#4a3426", skin: SKINS[v % 4] };
  return v % 2 ? { ...o, hat: "bonnet", dress: ["#d9a441", "#c25a7a", "#5a8fc2"][v % 3] } : { ...o, hat: "tophat" };
};

export class Pen {
  g: CanvasRenderingContext2D;
  ol = 12;
  /** [angle, cx, cy] rotation about (cx, cy), optional post-translation [.., dx, dy] */
  rot: number[] | null = null;
  constructor(g: CanvasRenderingContext2D) { this.g = g; }
  P(x: number, y: number): P2 {
    if (!this.rot) return [x, y];
    const r = this.rot, a = r[0], cx = r[1], cy = r[2], dx = r.length > 3 ? r[3] : 0, dy = r.length > 4 ? r[4] : 0, c = Math.cos(a), s = Math.sin(a);
    return [cx + (x - cx) * c - (y - cy) * s + dx, cy + (x - cx) * s + (y - cy) * c + dy];
  }
  path(pts: P2[], close: boolean) {
    const g = this.g;
    g.beginPath();
    pts.forEach((p, i) => { const [x, y] = this.P(p[0], p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    if (close) g.closePath();
  }
  /** filled shape with an ink outline; fill=null draws the outline only */
  poly(pts: P2[], fill: string | null, ol?: number) {
    const g = this.g, w = ol ?? this.ol;
    this.path(pts, true);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (w) { g.lineWidth = w; g.strokeStyle = INK; g.lineJoin = "round"; g.stroke(); }
  }
  ell(cx: number, cy: number, rx: number, ry: number, fill: string | null, ol?: number, a0 = 0, a1 = 360, rot = 0) {
    this.poly(ellPts(cx, cy, rx, ry, a0, a1, rot), fill, ol);
  }
  /** thick round-capped limb with an ink rim (effects, rope) */
  line(pts: P2[], fill: string, w: number, ink = true) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    if (ink) { this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * this.ol * 0.9; g.stroke(); }
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  stroke(pts: P2[], w: number, fill = INK) {
    const g = this.g;
    g.lineCap = "round"; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
  }
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, fill = INK) {
    const pts: P2[] = [];
    for (let i = 0; i <= 24; i++) pts.push([cx + rx * Math.cos(rad(a0 + ((a1 - a0) * i) / 24)), cy + ry * Math.sin(rad(a0 + ((a1 - a0) * i) / 24))]);
    this.stroke(pts, w, fill);
  }
  dot(cx: number, cy: number, r: number, fill = INK) {
    const [x, y] = this.P(cx, cy);
    this.g.beginPath(); this.g.arc(x, y, r, 0, Math.PI * 2); this.g.fillStyle = fill; this.g.fill();
  }
  /** draw with a closed shape as clip */
  clip(pts: P2[], fn: () => void) { const g = this.g; g.save(); this.path(pts, true); g.clip(); fn(); g.restore(); }
  /** flat fill + soft crescent on the side away from the light (light = canvas angle the light comes FROM).
   *  Radial ramp centred `shift` R toward the light: flat out to ~0.6 R on the far side, full shadow by ~0.8 R. */
  shadedFill(pts: P2[], base: string, shadow: string, light: number, R: number, shift = 0.45, r0 = 1.05, r1 = 1.25) {
    const g = this.g, n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const [gx, gy] = this.P(cx + Math.cos(light) * shift * R, cy + Math.sin(light) * shift * R);
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, r1 * R);
    gr.addColorStop(0, base); gr.addColorStop(r0 / r1, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  /** broad gradient across a shape along the light: lit edge = base, far edge = shadow (torsos, coats) */
  gradFill(pts: P2[], base: string, shadow: string, light: number, flat = 0.22) {
    const g = this.g, dx = Math.cos(light), dy = Math.sin(light), n = pts.length;
    let cx = 0, cy = 0, lo = Infinity, hi = -Infinity;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; const d = x * dx + y * dy; lo = Math.min(lo, d); hi = Math.max(hi, d); }
    const dc = cx * dx + cy * dy;
    const [ax, ay] = this.P(cx + dx * (hi - dc), cy + dy * (hi - dc)), [bx, by] = this.P(cx + dx * (lo - dc), cy + dy * (lo - dc));
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, base); gr.addColorStop(flat, base); gr.addColorStop(1, shadow);
    this.path(pts, true); g.fillStyle = gr; g.fill();
  }
  /** thick-thin ink ring: w(θ) = w0 (1 + k cos(θ − thick)), θ from the contour centroid (canvas angles) */
  inkRing(pts: P2[], w0: number, thick: number, k = 0.45, col = INK) {
    const n = pts.length;
    let cx = 0, cy = 0;
    for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const out: P2[] = [], inn: P2[] = [];
    pts.forEach((q, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      let nx = b[1] - a[1], ny = a[0] - b[0]; // outward normal for clockwise-on-screen contours
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const h = 0.5 * w0 * (1 + k * Math.cos(Math.atan2(q[1] - cy, q[0] - cx) - thick));
      out.push([q[0] + nx * h, q[1] + ny * h]); inn.push([q[0] - nx * h, q[1] - ny * h]);
    });
    const g = this.g;
    const trace = (r: P2[]) => { r.forEach(([x0, y0], i) => { const [x, y] = this.P(x0, y0); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); };
    g.beginPath(); trace(out); trace(inn.reverse());
    g.fillStyle = col; g.fill("evenodd");
  }
  /** flat strap with a thin ink rim (cross belts, sash, rifle, handles) */
  band(pts: P2[], fill: string, w: number, rim: number, cap: CanvasLineCap = "butt") {
    const g = this.g; g.lineCap = cap; g.lineJoin = "round";
    this.path(pts, false); g.strokeStyle = INK; g.lineWidth = w + 2 * rim; g.stroke();
    this.path(pts, false); g.strokeStyle = fill; g.lineWidth = w; g.stroke();
    g.lineCap = "round";
  }
}

const ellPts = (cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = 360, rot = 0, n = 48): P2[] => {
  const r = rad(rot), pts: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const a = rad(a0 + ((a1 - a0) * i) / n), x = rx * Math.cos(a), y = ry * Math.sin(a);
    pts.push([cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]);
  }
  return pts;
};

const rrect = (x0: number, y0: number, x1: number, y1: number, r: number, n = 8): P2[] => {
  const pts: P2[] = [];
  for (const [cx, cy, a] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]])
    for (let i = 0; i <= n; i++) pts.push([cx + r * Math.cos(rad(a + (90 * i) / n)), cy + r * Math.sin(rad(a + (90 * i) / n))]);
  return pts;
};

/** tapered stroke, thick end at a: brows, moustache halves */
const taper = (p: Pen, a: P2, b: P2, wa: number, wb: number, col = INK) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  p.poly([[a[0] + nx * wa / 2, a[1] + ny * wa / 2], [b[0] + nx * wb / 2, b[1] + ny * wb / 2],
    [b[0] - nx * wb / 2, b[1] - ny * wb / 2], [a[0] - nx * wa / 2, a[1] - ny * wa / 2]], col, 0);
  p.dot(a[0], a[1], wa / 2, col); p.dot(b[0], b[1], wb / 2, col);
};

// ---------------- contours ----------------
export type Blob = { a: number; b: number; nTop: number; nBot: number; egg: number; asym: number; rot: number; noise: number; seed: number };

/** superellipse "bean": separate crown / jaw exponents, egg taper (neg = narrower chin), one-side bulge, soft noise.
 *  Points run right -> down -> left -> up (clockwise on screen). */
export const blobPts = (cx: number, cy: number, B: Blob, n = 72): P2[] => {
  const ph = [rnd(B.seed, 11), rnd(B.seed, 12), rnd(B.seed, 13)].map((v) => v * Math.PI * 2);
  const pts: P2[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = 2 / (s < 0 ? B.nTop : B.nBot);
    let X = Math.sign(c) * Math.abs(c) ** e;
    const Y = Math.sign(s) * Math.abs(s) ** e;
    X *= (1 + B.egg * Y) * (1 + B.asym * Math.sign(X));
    const r = 1 + B.noise * (Math.cos(2 * t + ph[0]) + 0.7 * Math.cos(3 * t + ph[1]) + 0.5 * Math.cos(4 * t + ph[2]));
    const x = B.a * X * r, y = B.b * Y * r;
    pts.push([cx + x * Math.cos(B.rot) - y * Math.sin(B.rot), cy + x * Math.sin(B.rot) + y * Math.cos(B.rot)]);
  }
  return pts;
};

/** measured head: H/W 0.94, slightly pointed crown (1.75), fuller jaw (2.3), chin taper -0.12, 8 % bulge to the facing side */
export const headBlob = (seed: number, a = 118, facing = 0): Blob => ({
  a, b: a * (0.94 + 0.08 * (rnd(seed, 1) - 0.5)),
  nTop: 1.75 + 0.3 * (rnd(seed, 2) - 0.5), nBot: 2.3 + 0.3 * (rnd(seed, 3) - 0.5),
  egg: -0.12 + 0.06 * (rnd(seed, 4) - 0.5),
  asym: (0.06 + 0.04 * rnd(seed, 5)) * (facing || (rnd(seed, 6) < 0.5 ? -1 : 1)),
  rot: rad(8 * (rnd(seed, 7) - 0.5)), noise: 0.008, seed,
});

/** thickest outline direction: away from the light, pulled toward the ground (64 deg measured for upper-left light) */
export const thickAngle = (light: number) => Math.atan2(-Math.sin(light) + 0.8, -Math.cos(light));
const DEF_LIGHT = rad(-120);

// ---------------- faces ----------------
export type Expr = "neutral" | "stern" | "grin" | "laugh" | "whistle" | "nervous" | "shock" | "relief" | "relief_open" | "dazed"
  | "pained" | "smile" | "smile_closed" | "lick";
type EyeK = "dot" | "small" | "lid" | "slit" | "happy" | "dash" | "squeeze" | "shock" | "shockHalf" | "spiral";
type MouthK = "dash" | "frown" | "smirk" | "smile" | "smileWide" | "grin" | "laugh" | "o" | "O" | "wave" | "teeth" | "lick";
/** eyes [back, front], brows [inner, outer] offsets in u (+ = down), mouth kind */
const FACE: Record<Expr, { eye: [EyeK, EyeK]; brow: [number, number]; mouth: MouthK }> = {
  neutral: { eye: ["lid", "lid"], brow: [0, -1], mouth: "dash" },
  stern: { eye: ["lid", "lid"], brow: [3, -2], mouth: "frown" },
  grin: { eye: ["happy", "happy"], brow: [-3, -3], mouth: "grin" },
  laugh: { eye: ["squeeze", "squeeze"], brow: [-4, -4], mouth: "laugh" },
  whistle: { eye: ["dash", "dash"], brow: [-2, -4], mouth: "o" },
  nervous: { eye: ["small", "small"], brow: [-3, 2], mouth: "wave" },
  shock: { eye: ["shock", "shock"], brow: [-7, -6], mouth: "O" },
  relief: { eye: ["happy", "happy"], brow: [-2, 1], mouth: "smileWide" },
  relief_open: { eye: ["happy", "happy"], brow: [-2, 1], mouth: "grin" },
  dazed: { eye: ["spiral", "spiral"], brow: [-3, 2], mouth: "wave" },
  pained: { eye: ["squeeze", "lid"], brow: [-3, 2], mouth: "teeth" },
  smile: { eye: ["dot", "dot"], brow: [0, -1], mouth: "smirk" },
  smile_closed: { eye: ["happy", "happy"], brow: [0, -1], mouth: "smile" },
  lick: { eye: ["dot", "dot"], brow: [0, -1], mouth: "lick" },
};
const halfLid = (k: EyeK): EyeK => (k === "dot" || k === "small" ? "lid" : k === "lid" ? "slit" : k === "shock" ? "shockHalf" : k);
const eyeKind = (k: EyeK, lid: number): EyeK =>
  lid >= 1 && k !== "happy" && k !== "squeeze" && k !== "spiral" ? "dash" : lid > 0 ? halfLid(k) : k;
const lidOf = (b: boolean | number | undefined) => (b === true ? 1 : Number(b) || 0);

const eye = (p: Pen, kind: EyeK, x: number, ey: number, u: number, side: number, look: number, skin: string) => {
  const lx = x + look * 3 * u, lw = 3.8 * u;
  switch (kind) {
    case "dot": p.ell(lx, ey, 3.8 * u, 5.5 * u, INK, 0); break;
    case "small": p.ell(lx, ey, 3 * u, 4.4 * u, INK, 0); break;
    case "lid": p.ell(lx, ey - u, 7 * u, 6 * u, INK, 0, 0, 180); p.stroke([[x - 9 * u, ey - u], [x + 9 * u, ey - u]], lw); break;
    case "slit": p.ell(lx, ey, 7 * u, 2.6 * u, INK, 0, 0, 180); p.stroke([[x - 9 * u, ey], [x + 9 * u, ey]], lw); break;
    case "happy": p.arc(x, ey + 3 * u, 8 * u, 6 * u, 200, 340, lw); break;
    case "dash": p.stroke([[x - 8.5 * u, ey], [x + 8.5 * u, ey]], lw); break;
    case "squeeze": p.stroke([[x + 6 * u * side, ey - 5 * u], [x - 6 * u * side, ey], [x + 6 * u * side, ey + 5 * u]], lw); break;
    case "shock": case "shockHalf":
      p.ell(x, ey, 11 * u, 11 * u, WHITE, 2.6 * u); p.dot(lx - side * 1.5 * u, ey + 1.5 * u, 3 * u);
      if (kind === "shockHalf") { p.ell(x, ey, 11 * u, 11 * u, skin, 0, 180, 360); p.stroke([[x - 11 * u, ey], [x + 11 * u, ey]], 2.6 * u); }
      break;
    default: {
      const s: P2[] = [];
      for (let t = 1; t < 15; t++) s.push([x + Math.cos(t * 0.9) * t * 0.55 * u, ey + Math.sin(t * 0.9) * t * 0.55 * u]);
      p.stroke(s, 2.4 * u);
    }
  }
};

/** open "D" mouth with a white teeth band (+ tongue) */
const dmouth = (p: Pen, mx: number, y: number, rx: number, ry: number, u: number, tongue = false) => {
  p.ell(mx, y, rx, ry, MOUTH, 0, 0, 180);
  p.clip([[mx - rx, y], [mx + rx, y], [mx + rx, y + 3 * u], [mx - rx, y + 3 * u]], () => p.ell(mx, y, rx, ry, WHITE, 0, 0, 180));
  if (tongue) p.ell(mx + 2 * u, y + 0.62 * ry, 0.4 * rx, 0.28 * ry, TONGUE, 0);
  p.ell(mx, y, rx, ry, null, 3 * u, 0, 180);
};

const mouth = (p: Pen, kind: MouthK, mx: number, my: number, u: number, k = 1) => {
  const mw = 4 * u;
  switch (kind) {
    case "dash": p.stroke([[mx - 5.5 * u * k, my], [mx + 5.5 * u * k, my - 0.8 * u]], mw); break;
    case "frown": p.arc(mx, my + 3 * u, 6.5 * u * k, 3.5 * u, 200, 340, mw); break;
    case "smirk": p.arc(mx + u, my - 3 * u, 7 * u * k, 4 * u, 10, 150, mw); break;
    case "smile": p.arc(mx, my - 3 * u, 8 * u * k, 4.5 * u, 20, 160, mw); break;
    case "smileWide": p.arc(mx, my - 4 * u, 11 * u * k, 6 * u, 15, 165, mw); break;
    case "grin": dmouth(p, mx, my - u, 12 * u * k, 8 * u, u); break;
    case "laugh": dmouth(p, mx, my, 16 * u * k, 11 * u, u, true); break;
    case "o": p.ell(mx + 4 * u, my, 3.5 * u, 4 * u, MOUTH, 2.8 * u); break;
    case "O": p.ell(mx, my + 2 * u, 9 * u * k, 11 * u, MOUTH, 3.2 * u); break;
    case "wave": { const s: P2[] = []; for (let i = 0; i <= 12; i++) s.push([mx - 9 * u * k + i * 1.5 * u * k, my + 1.5 * u * Math.sin(i * 1.3)]); p.stroke(s, 3 * u); break; }
    case "teeth":
      p.poly([[mx - 12 * u * k, my - 4 * u], [mx + 12 * u * k, my - 4 * u], [mx + 11 * u * k, my + 4 * u], [mx - 11 * u * k, my + 4 * u]], WHITE, 3 * u);
      for (const j of [-1, 0, 1]) p.stroke([[mx + j * 6 * u * k, my - 4 * u], [mx + j * 6 * u * k, my + 4 * u]], 1.5 * u);
      break;
    case "lick": p.arc(mx, my - 3 * u, 8 * u * k, 4.5 * u, 20, 160, mw); p.ell(mx + 6 * u * k, my + 3 * u, 3.6 * u, 4.6 * u, TONGUE, 2.4 * u); break;
  }
};

/** face v2 (front / 3-4). u = 1 % of the head path width W. Eyes 26u apart on the centre line, brows 20u up, mouth 20u
 *  down, everything slid toward the facing side. No blush, no catchlights. */
const faceFront = (p: Pen, cx: number, cy: number, W: number, expr: Expr, facing: number, look: number, lid: number, brim: boolean,
  skin: string, moustache?: string, stout = false) => {
  const u = W / 100, F = FACE[expr], fx = cx + 7 * u * facing;
  const ex = (F.eye[0] === "shock" ? 12 : 13) * u, ey = cy;
  for (const side of [-1, 1]) {
    const x = fx + side * ex;
    const kind = eyeKind(F.eye[(facing ? side === facing : side > 0) ? 1 : 0], lid);
    eye(p, kind, x, ey, u, side, look, skin);
    const [dI, dO] = F.brow, by = ey - (brim ? 17 : 20) * u;
    if (kind === "shock" || kind === "shockHalf") p.arc(x, by - 6 * u, 9 * u, 3 * u, 200, 340, 4 * u);
    else taper(p, [x - side * 8.5 * u, by + dI * u], [x + side * 8.5 * u, by + dO * u], 5 * u, 2.5 * u);
  }
  const mx = cx + 8 * u * facing, my = cy + 20 * u;
  mouth(p, F.mouth, mx, my, u);
  if (moustache) for (const s of [-1, 1])
    taper(p, [mx + s * 1.5 * u, cy + 12.5 * u], [mx + s * (stout ? 19 : 15) * u, cy + (stout ? 10.5 : 15) * u], stout ? 5.5 * u : 4.5 * u, 1.6 * u, moustache);
  if (expr === "nervous") p.ell(cx + 40 * u * (facing || 1), cy - 22 * u, 3 * u, 5 * u, "#9fd4ff", 2 * u);
};

/** profile face (facing screen-right): one eye, brow, nose tick, mouth near the front edge; no skin bump nose, no ear */
const faceSide = (p: Pen, hx: number, hy: number, W: number, expr: Expr, lid: number, brim: boolean, skin: string, moustache?: string, stout = false) => {
  const u = W / 100, F = FACE[expr], ex = hx + 27 * u, ey = hy;
  const kind = eyeKind(F.eye[1], lid);
  eye(p, kind, ex, ey, u, 1, 0.6, skin);
  const by = ey - (brim ? 17 : 20) * u, [dI, dO] = F.brow;
  if (kind === "shock" || kind === "shockHalf") p.arc(ex, by - 6 * u, 9 * u, 3 * u, 200, 340, 4 * u);
  else taper(p, [ex + 8 * u, by + dI * u], [ex - 7 * u, by - u + dO * u], 5 * u, 2.5 * u);
  p.stroke([[hx + 44 * u, hy + 4 * u], [hx + 47.5 * u, hy + 9 * u], [hx + 43 * u, hy + 10 * u]], 3 * u);
  mouth(p, F.mouth, hx + 33 * u, hy + 21 * u, u, 0.62);
  if (moustache) taper(p, [hx + 41 * u, hy + 13.5 * u], [hx + 25 * u, hy + (stout ? 11.5 : 16) * u], stout ? 5.5 * u : 4.5 * u, 1.6 * u, moustache);
  if (expr === "nervous") p.ell(hx - 30 * u, hy - 24 * u, 3 * u, 5 * u, "#9fd4ff", 2 * u);
};

// ---------------- hats ----------------
const BONNET = "#e9cf8f", BONNET_BRIM = "#d6b46a";
/** parts of a hat that sit behind the head (bonnet) */
const hatBehind = (p: Pen, o: Outfit, H: Blob, cx: number, hc: number, light: number, thick: number, ow: number, side: boolean) => {
  if (o.hat !== "bonnet") return;
  const bb = blobPts(cx - (side ? 12 : 0) * (H.a / 50), hc - 0.07 * 2 * H.b, { ...H, a: H.a * 1.17, b: H.b * 1.13, asym: 0, egg: 0.04, seed: H.seed + 3 });
  p.shadedFill(bb, BONNET, mul(BONNET, SH_CLOTH), light, H.a * 1.17);
  p.inkRing(bb, ow * 0.85, thick);
};

const hatOn = (p: Pen, o: Outfit, hp: P2[], H: Blob, cx: number, hc: number, light: number, seed: number, facing: number, side: boolean) => {
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, crown = hc - H.b, ow = 0.85 * 5 * u;
  const a = H.rot + rad(4 * (rnd(seed, 20) - 0.5)); // tilt with the head, +-2 deg extra
  const R = (pts: P2[]) => rotPts(pts, a, cx, hc);
  const sag = (yb: number, wb: number): P2[] => {
    const base: P2[] = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; base.push([cx + wb * (2 * t - 1), yb + 3 * u * (1 - (2 * t - 1) ** 2)]); }
    return base;
  };
  if (o.hat === "shako" || o.hat === "shako_tall") {
    const tall = o.hat === "shako_tall", yb = crown + 0.25 * HH, ht = (tall ? 0.66 : 0.56) * HH, wb = 46 * u, wt = 52 * u;
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.shadedFill(body, "#3a3d47", "#24262d", light, wt, 0.4);
    if (tall) p.clip(body, () => p.band(R([[cx - wt - 5 * u, yb - ht + 0.07 * HH], [cx + wt + 5 * u, yb - ht + 0.07 * HH]]), "#e8c45a", 0.06 * HH, 1.5 * u));
    p.poly(body, null, ow);
    const deg = (a * 180) / Math.PI;
    if (side) {
      p.poly(R([[cx + 36 * u, yb - 1 * u], [cx + 60 * u, yb + 8 * u], [cx + 34 * u, yb + 6 * u]]), "#16171b", 2.5 * u);
      const [tx, ty] = R([[cx + 24 * u, yb - ht - 6 * u]])[0];
      p.ell(tx, ty, 7 * u, 7 * u, "#2b7a4b", 2.5 * u);
    } else {
      const [px, py] = R([[cx + 3 * u * facing, yb + 3 * u]])[0];
      p.ell(px, py, 34 * u, 0.045 * HH, "#16171b", 2.5 * u, 0, 180, deg); // peak
      const [bx, by] = R([[cx, yb - 0.45 * ht]])[0];
      p.ell(bx, by, 7 * u, 6 * u, tall ? "#e8c45a" : "#c9ccd2", 2 * u, 0, 360, deg); // badge plate
      p.arc(bx, by, 3.5 * u, 2.8 * u, 200, 500, 1.6 * u);
      const [tx, ty] = R([[cx, yb - ht - 6 * u]])[0];
      p.ell(tx, ty, 7 * u, 7 * u, "#2b7a4b", 2.5 * u); // green tuft
    }
  } else if (o.hat === "peci") {
    // songkok: a brimless black truncated cone hugging the crown, flat top; the hairline
    // gold thread at its base is the quiet signature (Nani's peci in this production)
    const yb = crown + 0.36 * HH, ht = 0.46 * HH, wb = 45 * u, wt = 39 * u, col = "#1c1410";
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.shadedFill(body, col, mul(col, SH_FELT), light, wt, 0.3);
    p.clip(body, () => p.band(R([[cx - wb - 5 * u, yb - 0.09 * HH], [cx + wb + 5 * u, yb - 0.09 * HH]]), "#c9a24e", 0.028 * HH, 1.1 * u));
    p.poly(body, null, ow);
    const [tx, ty] = R([[cx, yb - ht]])[0];
    p.ell(tx, ty, wt, 0.05 * HH, shade(col, 1.3), 1.6 * u, 0, 360, (a * 180) / Math.PI);
  } else if (o.hat === "cap" || o.hat === "hair") {
    const cut = crown + (o.hat === "cap" ? 0.3 : 0.42) * HH;
    const keep = (x: number, y: number) => y < cut || (side && o.hat === "hair" && x < cx - 6 * u && y < hc + 0.42 * H.b);
    // start the arc at the first kept point after a dropped one, so the kept run is contiguous and the cut closes it
    const n = hp.length, startIdx = Math.max(0, hp.findIndex(([x, y], i) => keep(x, y) && !keep(hp[(i + n - 1) % n][0], hp[(i + n - 1) % n][1])));
    const arc = [...hp.slice(startIdx), ...hp.slice(0, startIdx)].filter(([x, y]) => keep(x, y))
      .map(([x, y]) => [cx + (x - cx) * 1.03, hc + (y - hc) * 1.03] as P2);
    if (arc.length < 3) return;
    if (o.hat === "hair") { // scalloped lower edge
      const [x0, y0] = arc[arc.length - 1], [x1, y1] = arc[0];
      for (let i = 1; i < 6; i++) arc.push([x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6 + (i % 2 ? 4 * u : 0)]);
    }
    const col = o.hat === "cap" ? o.cap! : o.hair!;
    p.shadedFill(arc, col, mul(col, SH_FELT), light, H.a, 0.35);
    p.poly(arc, null, ow);
    if (o.hat === "hair") {
      const s = side ? -1 : facing || 1;
      p.stroke([[cx + s * 10 * u, cut - 30 * u], [cx + s * 2 * u, cut - 12 * u]], 1.2 * u);
    }
    if (o.hat === "cap") {
      const deg = (a * 180) / Math.PI;
      if (side) p.poly(R([[cx + 40 * u, cut - 2 * u], [cx + 74 * u, cut + 4 * u], [cx + 40 * u, cut + 6 * u]]), shade(col, 0.8), ow);
      else {
        const s = facing || (rnd(seed, 21) < 0.5 ? -1 : 1), [px, py] = R([[cx + s * 4 * u, cut + 1.5 * u]])[0];
        p.ell(px, py, 32 * u, 0.06 * HH, shade(col, 0.8), ow, 0, 180, deg);
      }
    }
  } else if (o.hat === "tophat") {
    const yb = crown + 0.22 * HH, ht = 0.8 * HH, wb = 0.31 * W, wt = 0.33 * W, col = "#2e2a36";
    const body = R([...sag(yb, wb).reverse(), [cx - wt, yb - ht], [cx + wt, yb - ht]]);
    p.shadedFill(body, col, mul(col, SH_FELT), light, wt, 0.4);
    p.clip(body, () => p.band(R([[cx - wt - 4 * u, yb - 0.13 * HH], [cx + wt + 4 * u, yb - 0.13 * HH]]), shade(o.jacket, 0.9), 0.14 * HH, 0.8 * u));
    p.poly(body, null, ow);
    const [bx, by] = R([[cx, yb + 1 * u]])[0];
    p.ell(bx, by, 0.45 * W, 0.05 * HH, "#1d1b22", ow, 0, 360, (a * 180) / Math.PI);
  } else if (o.hat === "bonnet") {
    const [bx, by] = R([[cx + (side ? 6 * u : 0), crown + 0.16 * HH]])[0];
    p.arc(bx, by, 0.5 * W, 0.2 * HH, 200, 340, 7 * u, BONNET_BRIM);
    p.arc(bx, by, 0.5 * W + 3.5 * u, 0.2 * HH + 3.5 * u, 200, 340, 1.2 * u);
    const cy = hc + H.b * 0.98;
    p.stroke([[cx - 14 * u, cy - 4 * u], [cx, cy + 2 * u], [cx + 14 * u, cy - 4 * u]], 2 * u, BONNET_BRIM);
  }
};

// ---------------- bodies ----------------
export type Arms = [P2[], P2[]];
/** held prop; for the hammer the number is the strike 0 (raised) .. 1 (struck) */
export type Prop = null | "icecream" | "shako" | ["hammer", number];

const BUILD: Record<Build, { a: number; torso: number; legs: number; tw: number }> = {
  adult: { a: 118, torso: 1.1, legs: 1.4, tw: 0.8 },
  stout: { a: 118, torso: 1.15, legs: 1.32, tw: 0.92 },
  kid: { a: 112, torso: 0.85, legs: 1.0, tw: 0.72 },
};

export type FrontOpts = {
  phase?: number; expr?: Expr; mode?: "march" | "stroll" | "stand" | "sit" | "fall"; look?: number; blink?: boolean | number; lift?: number;
  prop?: Prop; tilt?: number; headTilt?: number; wave?: number;
  /** canvas angle the key light comes FROM (painted crescent + thick outline side) */
  light?: number; facing?: -1 | 0 | 1; seed?: number;
};

const footStroke = (p: Pen, a: P2, b: P2, w: number, col: string) => {
  if (col !== INK) p.stroke([a, b], w + 3, INK);
  p.stroke([a, b], w, col);
};

export const bodyFront = (p: Pen, o: Outfit, opts: FrontOpts) => {
  const { phase = 0, expr = "neutral", mode = "march", look = 0, blink = false, lift = 60, prop = null, tilt = 0, headTilt = 0, wave,
    light = DEF_LIGHT, facing = 0, seed = 1 } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H = headBlob(seed, Bd.a, facing), W = 2 * H.a, HH = 2 * H.b, u = W / 100;
  const tall = (1 + Bd.torso + Bd.legs) * HH, sole = 975;
  // body bob 5 % (march) / 3 % (stroll) of the height, lowest at contact (phase 0 and 0.5)
  const bob = mode === "march" ? 0.025 * tall * Math.cos(2 * two * phase) : mode === "stroll" ? 0.015 * tall * Math.cos(2 * two * phase) : 0;
  const torsoBot = mode === "sit" ? sole - 0.2 * HH : sole - Bd.legs * HH + bob;
  const chin = torsoBot - Bd.torso * HH, hc = chin - H.b, crown = hc - H.b, hipY = torsoBot - 0.12 * HH;
  const thick = thickAngle(light), ow = 5 * u;
  const legCol = mix(o.pants, INK, 0.55), armCol = mix(o.jacket, INK, 0.5), footCol = o.boots;
  const legW = 5.8 * u, footW = 7.5 * u;
  // ---- legs + feet (not rotated) ----
  p.rot = null;
  if (mode === "sit") {
    for (const side of [-1, 1]) {
      const h: P2 = [300 + side * 15 * u, hipY], k: P2 = [300 + side * 36 * u, hipY + 0.2 * HH], f: P2 = [300 + side * 44 * u, sole - 8 * u];
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, [f[0] - side * 2 * u, f[1]], [f[0] + side * 12 * u, f[1] - 5 * u], footW, footCol);
    }
  } else if (mode === "fall") {
    const legs: [P2, P2, P2][] = [
      [[300 - 15 * u, hipY], [300 - 46 * u, hipY + 0.5 * HH], [300 - 70 * u, hipY + 0.72 * HH]],
      [[300 + 15 * u, hipY], [300 + 50 * u, hipY + 0.45 * HH], [300 + 76 * u, hipY + 0.22 * HH]],
    ];
    legs.forEach(([h, k, f], i) => {
      p.stroke(curve(h, k, f), legW, legCol);
      footStroke(p, f, [f[0] + (i ? 14 : -14) * u, f[1] + (i ? -6 : 4) * u], footW, footCol);
    });
  } else if (o.dress) {
    for (const side of [-1, 1]) {
      const fx = 300 + side * 12 * u, fy = sole - 4 * u;
      p.stroke([[fx, sole - 0.4 * HH], [fx + side * u, fy]], legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 12 * u, fy + u], footW, footCol);
    }
  } else {
    const L = mode === "march" ? lift * 1.25 : mode === "stroll" ? lift * 0.55 : 0;
    for (const [side, ph] of [[-1, 0], [1, 0.5]] as const) {
      const up = Math.max(0, Math.sin(two * (phase + ph))) * L;
      const hx = 300 + side * 15 * u, fx = 300 + side * 22 * u, fy = sole - 4 * u - up;
      const k: P2 = [(hx + fx) / 2 + side * (1.5 * u + up * 0.16), (hipY + fy) / 2 - up * 0.08];
      p.stroke(curve([hx, hipY], k, [fx, fy]), legW, legCol);
      footStroke(p, [fx - side * 3 * u, fy], [fx + side * 13 * u, fy + 0.5 * u], footW, footCol);
    }
  }
  // ---- upper body: rotates about the hips (tilt + a small weight-shift sway on every step) ----
  const sway = mode === "march" ? 1.6 * Math.sin(two * phase) : mode === "stroll" ? 1.0 * Math.sin(two * phase) : 0;
  const A = tilt + sway;
  p.rot = A ? [rad(A), 300, hipY] : null;
  const dress = !!o.dress && mode !== "sit" && mode !== "fall";
  const T: Blob = { a: ((Bd.tw / 2) * W) / 1.06, b: 0.5 * (torsoBot - (chin - 0.25 * HH)), nTop: 2.2, nBot: 2.6, egg: o.build === "stout" ? 0.17 : 0.12,
    asym: 0.04 * facing, rot: 0, noise: 0.006, seed: seed + 7 };
  const tcx = 300 + 3 * u * facing, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const sh = (side: number): P2 => [tcx + side * 0.85 * T.a, chin + 0.12 * HH];
  const hang = (side: number, fwd: number): [P2, P2, P2] => {
    const S = sh(side), ex = tcx + side * (1.12 * T.a + 4 * u);
    const hx = ex + side * 3 * u - side * 6 * u * Math.max(0, fwd) + side * 4 * u * Math.max(0, -fwd);
    return [S, [ex, S[1] + 0.48 * HH], [hx, chin + 1.04 * HH - Math.abs(fwd) * 9 * u]];
  };
  const sw = mode === "march" || mode === "stroll" ? Math.sin(two * phase) : 0;
  // rifle at the order: butt by the right hip, held by the hanging right hand, muzzle past the crown
  const R0: P2 = [300 + 47 * u, torsoBot + 0.12 * HH], R1: P2 = [300 + 64 * u, crown - 0.32 * HH];
  const rifle = !!o.rifle && (mode === "march" || mode === "stand" || mode === "stroll");
  type Arm = { pts: [P2, P2, P2]; front: boolean };
  const arms: Arm[] = [];
  if (mode === "sit") for (const side of [-1, 1]) arms.push({ pts: [sh(side), [tcx + side * (1.1 * T.a + 6 * u), sh(side)[1] + 0.4 * HH], [tcx + side * (1.2 * T.a + 10 * u), torsoBot + 0.04 * HH]], front: false });
  else if (mode === "fall") for (const side of [-1, 1]) arms.push({ pts: [sh(side), [tcx + side * (1.15 * T.a + 12 * u), sh(side)[1] - 0.25 * HH], [tcx + side * (1.3 * T.a + 24 * u), sh(side)[1] - 0.68 * HH]], front: false });
  else {
    arms.push({ pts: prop === "shako" ? hang(-1, 0) : hang(-1, -sw), front: false });
    if (rifle) {
      const G = lerp2(R0, R1, 0.1);
      arms.push({ pts: [sh(1), [tcx + 1.12 * T.a + 5 * u, sh(1)[1] + 0.45 * HH], G], front: false });
    } else if (wave !== undefined) {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.1 * T.a + 10 * u + 3 * u * wave, S[1] - 0.22 * HH], [tcx + 1.18 * T.a + 16 * u + 12 * u * wave, S[1] - 0.6 * HH]], front: false });
    } else if (prop === "icecream") {
      const S = sh(1);
      arms.push({ pts: [S, [tcx + 1.05 * T.a + 4 * u, S[1] + 0.45 * HH], [tcx + 0.5 * T.a, S[1] + 0.4 * HH]], front: true });
    } else if (Array.isArray(prop)) {
      const S = sh(1), k = clamp(prop[1], 0, 1);
      const E = lerp2([tcx + 1.1 * T.a + 10 * u, S[1] - 0.15 * HH], [tcx + 1.2 * T.a + 10 * u, S[1] + 0.3 * HH], k);
      const Hd = lerp2([tcx + 1.15 * T.a + 14 * u, S[1] - 0.55 * HH], [tcx + 1.45 * T.a + 22 * u, S[1] + 0.35 * HH], k);
      arms.push({ pts: [S, E, Hd], front: true });
    } else arms.push({ pts: hang(1, sw), front: false });
  }
  const drawArm = (a: Arm) => { p.stroke(curve(a.pts[0], a.pts[1], a.pts[2]), 5.2 * u, armCol); p.dot(a.pts[2][0], a.pts[2][1], 5.5 * u); };
  // behind the body: rifle, sword, arms
  if (rifle) {
    p.band([R0, R1], "#7a4b2a", 5 * u, 1.5 * u, "round");
    p.band([lerp2(R0, R1, 0.6), R1], "#8d949c", 2.4 * u, 1.2 * u, "round");
  }
  if (o.sword && mode !== "sit") {
    const s0: P2 = [tcx - 0.75 * T.a, torsoBot - 0.2 * HH];
    p.band([s0, [s0[0] - Math.sin(rad(25)) * 0.8 * HH, s0[1] + Math.cos(rad(25)) * 0.8 * HH]], "#c9ccd2", 3 * u, 1.2 * u, "round");
  }
  for (const a of arms) if (!a.front) drawArm(a);
  // torso / dress: shaded fill -> clothing clipped to it -> thick-thin ink ring
  if (dress) {
    const D: Blob = { a: 0.5 * W * 0.98, b: 0.5 * ((sole - 0.35 * HH) - (chin - 0.2 * HH)), nTop: 2.0, nBot: 3.0, egg: 0.35, asym: 0.03 * facing, rot: 0, noise: 0.006, seed: seed + 9 };
    const dp = blobPts(300, sole - 0.35 * HH - D.b, D);
    p.gradFill(dp, o.dress!, mul(o.dress!, SH_CLOTH), light);
    p.inkRing(dp, ow, thick);
    const Sw: Blob = { a: 0.37 * W, b: 0.3 * HH, nTop: 2.2, nBot: 2.4, egg: 0.1, asym: 0, rot: 0, noise: 0.006, seed: seed + 8 };
    const sp = blobPts(300, chin + 0.12 * HH, Sw);
    p.gradFill(sp, o.jacket, mul(o.jacket, SH_CLOTH), light);
    p.inkRing(sp, ow * 0.9, thick);
  } else {
    p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
    p.clip(tp, () => {
      if (o.belt) {
        for (const s of [-1, 1]) p.band([[tcx - s * 0.75 * T.a, chin - 0.05 * HH], [tcx + s * 0.8 * T.a, torsoBot - 0.1 * HH]], o.belt!, 5.5 * u, 1.8 * u);
        const xc = tcx + 0.025 * T.a, yc = chin - 0.05 * HH + (torsoBot - 0.1 * HH - (chin - 0.05 * HH)) * (0.75 / 1.55);
        p.poly([[xc - 3.5 * u, yc - 3.5 * u], [xc + 3.5 * u, yc - 3.5 * u], [xc + 3.5 * u, yc + 3.5 * u], [xc - 3.5 * u, yc + 3.5 * u]], "#d9dde0", 1.5 * u);
      }
      if (o.sash) p.band([[tcx - 1.3 * T.a, torsoBot - 0.32 * HH], [tcx + 1.3 * T.a, torsoBot - 0.32 * HH]], o.sash, 0.13 * HH, 1.8 * u);
      for (let i = 0; i < 4; i++) {
        const y = chin + 0.12 * HH + i * 0.2 * HH;
        if (o.sash && Math.abs(y - (torsoBot - 0.32 * HH)) < 0.08 * HH) continue;
        p.dot(tcx + 2 * u * facing, y, 2.2 * u + 0.8 * u, INK); p.dot(tcx + 2 * u * facing, y, 2.2 * u, o.buttons ?? shade(o.jacket, 0.7));
      }
      // diagonal chest sash (selendang), drawn OVER the buttons: shoulder -> opposite hip
      if (o.dsash) p.band([[tcx - 1.02 * T.a, chin + 0.14 * HH], [tcx + 0.98 * T.a, torsoBot - 0.10 * HH]], o.dsash, 0.15 * HH, 1.8 * u);
    });
    if (o.sash) { const s = facing || 1; p.poly([[tcx + s * 0.55 * T.a, torsoBot - 0.3 * HH], [tcx + s * 0.75 * T.a, torsoBot + 0.05 * HH], [tcx + s * 0.45 * T.a, torsoBot + 0.02 * HH]], o.sash, 1.6 * u); }
    p.inkRing(tp, ow, thick);
  }
  // in front of the body: hands holding props
  for (const a of arms) if (a.front) {
    drawArm(a);
    const [hx, hy] = a.pts[2];
    if (prop === "icecream") {
      p.poly([[hx - 8 * u, hy - 12 * u], [hx + 8 * u, hy - 12 * u], [hx, hy + 7 * u]], "#e0a35a", 1.8 * u);
      p.ell(hx, hy - 19 * u, 11 * u, 10 * u, "#f7c6d9", 2.2 * u);
      p.dot(hx, hy, 5.5 * u);
    } else if (Array.isArray(prop)) {
      const ang = rad(-70 + 105 * clamp(prop[1], 0, 1));
      const Rh = (pts: P2[]) => rotPts(pts, ang, hx, hy);
      p.band(Rh([[hx, hy + 12 * u], [hx, hy - 44 * u]]), "#8a5a34", 5 * u, 1.5 * u, "round");
      p.poly(Rh([[hx - 12 * u, hy - 58 * u], [hx + 20 * u, hy - 58 * u], [hx + 20 * u, hy - 42 * u], [hx - 12 * u, hy - 42 * u]]), "#7d848c", 2.2 * u);
      p.dot(hx, hy, 5.5 * u);
    }
  }
  if (prop === "shako") { // carried by the left hand
    const [hx, hy] = arms[0].pts[2];
    p.poly([[hx - 14 * u, hy + 3 * u], [hx + 14 * u, hy + 3 * u], [hx + 16 * u, hy + 30 * u], [hx - 16 * u, hy + 30 * u]], "#3a3d47", 2.2 * u);
    p.ell(hx, hy + 31 * u, 3.5 * u, 3.5 * u, "#2b7a4b", 1.5 * u);
    p.dot(hx, hy, 5.5 * u);
  }
  // ---- head: rotates with the body, plus its own tilt about the chin ----
  const Ah = A + headTilt, [cpx, cpy] = rotAbout([300, chin], rad(A), [300, hipY]);
  p.rot = Ah ? [rad(Ah), 300, chin, cpx - 300, cpy - chin] : null;
  hatBehind(p, o, H, 300, hc, light, thick, ow, false);
  const hp = blobPts(300, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, 300, hc, light, seed, facing, false);
  const brim = !!o.hat && o.hat !== "hair" && o.hat !== "bonnet" && o.hat !== "cap" && o.hat !== "peci";
  faceFront(p, 300, hc, W, expr, facing, look, lid, brim, skin, o.moustache, o.build === "stout");
  p.rot = null;
};

export type SideOpts = {
  phase?: number; expr?: Expr; mode?: "march" | "stand" | "swing" | "push"; blink?: boolean | number; stomp?: number; pose?: number;
  /** step length as a multiple of 0.8 m (370 units): matches 1.6 m/s at 2 steps/s; scale by the view's foreshortening */
  stride?: number; light?: number; seed?: number;
  /** push mode: where the hands land at pose 1, in final canvas units (e.g. the swing kid's back) */
  hand?: [number, number];
};

/** two-bone leg, knee bending forward (+x) */
const ik = (hip: P2, ank: P2, l1: number, l2: number): P2 => {
  const dx = ank[0] - hip[0], dy = ank[1] - hip[1], d = clamp(Math.hypot(dx, dy), 1, l1 + l2 - 0.01);
  const A = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), k = Math.atan2(dy, dx) - A;
  return [hip[0] + l1 * Math.cos(k), hip[1] + l1 * Math.sin(k)];
};

/** hip height of the seated kid in `swing` mode (design units); swingKid seats the torso bottom on the plank */
const SWING_HIP = 733;

/** side view facing screen-right; march footfalls land at phase 0 (near foot) and 0.5 (far foot), like the front view.
 *  The stance foot is planted: it slides back at exactly the walking speed while the hip rises and falls over it. */
export const bodySide = (p: Pen, o: Outfit, opts: SideOpts) => {
  const { phase = 0, expr = "neutral", mode = "march", blink = false, stomp = 1, pose = 0, stride = 1, light = DEF_LIGHT, seed = 1 } = opts;
  const Bd = BUILD[o.build ?? "adult"], skin = o.skin ?? SKIN, two = Math.PI * 2, lid = lidOf(blink);
  const H: Blob = { ...headBlob(seed, Bd.a, 1), asym: 0.12, rot: rad(3 + 3 * (rnd(seed, 7) - 0.5)) };
  const W = 2 * H.a, HH = 2 * H.b, u = W / 100, sole = 975, ankY = sole - 4 * u;
  const thick = thickAngle(light), ow = 5 * u;
  const legLen = (Bd.legs + 0.12) * HH - 4 * u, l1 = legLen / 2, l2 = legLen / 2;
  const nearCol = mix(o.pants, INK, 0.55), farCol = mix(o.pants, INK, 0.75), footCol = o.boots;
  type LegS = { ank: P2; pitch: number; near: boolean };
  const legs: LegS[] = [];
  let hipY = ankY - legLen * 0.995, lean = 0, nearFwd = 0;
  if (mode === "march") {
    const S = 370 * stride, liftH = Math.max(22, 40 + 70 * (stomp - 1));
    const st = (ph: number) => {
      const c = (((phase + ph) % 1) + 1) % 1;
      if (c < 0.5) { const s = c / 0.5; return { x: S / 2 - S * s, h: 0, stance: true, s }; }
      const s = (c - 0.5) / 0.5; // swing: cycloid in world space, so the foot leaves and lands at zero ground speed
      return { x: -S / 2 + S * s - (S / Math.PI) * Math.sin(2 * Math.PI * s), h: liftH * Math.sin(Math.PI * s), stance: false, s };
    };
    const nL = st(0), fL = st(0.5), stance = nL.stance ? nL : fL;
    const Leff = legLen * (1 - 0.035 * Math.sin(Math.PI * stance.s));
    hipY = ankY - Math.sqrt(Math.max(1, Leff * Leff - stance.x * stance.x));
    for (const [L, near] of [[fL, false], [nL, true]] as const)
      legs.push({ ank: [300 + L.x, ankY - L.h], pitch: L.stance ? 0 : rad(35 * Math.sin(Math.PI * L.s) * (1 - 1.6 * L.s)), near });
    lean = 4 + 3 * Math.cos(2 * two * phase); // 7 deg at contact, 1 deg at passing
    nearFwd = nL.x / (S / 2);
  } else if (mode === "push") {
    hipY = ankY - 0.87 * legLen;
    legs.push({ ank: [300 - 0.5 * legLen, ankY], pitch: rad(-8), near: false }, { ank: [300 + 0.32 * legLen, ankY], pitch: 0, near: true });
    lean = 14 * pose;
  } else if (mode === "swing") {
    hipY = SWING_HIP;
    const a = rad(60 * pose);
    for (const [dx, near] of [[-6, false], [0, true]] as const) {
      const knee: P2 = [300 + l1 * 0.98 + dx * u, hipY + 6 * u];
      legs.push({ ank: [knee[0] + l2 * Math.sin(a), knee[1] + l2 * Math.cos(a)], pitch: -a * 0.5, near });
    }
  } else {
    legs.push({ ank: [300 - 4 * u, ankY], pitch: 0, near: false }, { ank: [300 + 4 * u, ankY], pitch: 0, near: true });
  }
  const torsoBot = hipY + 0.12 * HH, chin = torsoBot - Bd.torso * HH, hc = chin - H.b, crown = hc - H.b, hip: P2 = [300, hipY];
  p.rot = null;
  for (const L of legs) {
    const knee = mode === "swing" ? ([300 + l1 * 0.98 + (L.near ? 0 : -6 * u), hipY + 6 * u] as P2) : ik(hip, L.ank, l1, l2);
    const hp0: P2 = [300 + (L.near ? 0 : -5 * u), hipY];
    p.stroke([hp0, knee, L.ank], 5.8 * u, L.near ? nearCol : farCol);
    const c = Math.cos(L.pitch), s = Math.sin(L.pitch);
    footStroke(p, [L.ank[0] - 3 * u * c, L.ank[1] - 3 * u * s], [L.ank[0] + 13 * u * c, L.ank[1] + 13 * u * s + 0.5 * u],
      7.5 * u, L.near ? footCol : footCol === INK ? INK : shade(footCol, 0.82));
  }
  // ---- upper body leans about the hip ----
  p.rot = lean ? [rad(lean), 300, hipY] : null;
  const T: Blob = { a: (o.build === "stout" ? 0.36 : 0.31) * W, b: 0.5 * (torsoBot - (chin - 0.25 * HH)), nTop: 2.2, nBot: 2.5, egg: 0.1, asym: 0.06,
    rot: 0, noise: 0.006, seed: seed + 7 };
  const tcx = 300 + 2 * u, tcy = torsoBot - T.b, tp = blobPts(tcx, tcy, T);
  const armCol = mix(o.jacket, INK, 0.5), farArm = mix(o.jacket, INK, 0.68);
  const S: P2 = [tcx + 0.05 * T.a, chin + 0.14 * HH], aLen = 0.95 * HH;
  const swingArm = (ang: number): [P2, P2, P2] => {
    const e: P2 = [S[0] + Math.sin(ang) * aLen * 0.5, S[1] + Math.cos(ang) * aLen * 0.5], a2 = ang + rad(16) * Math.sign(ang || 1);
    return [S, e, [e[0] + Math.sin(a2) * aLen * 0.5, e[1] + Math.cos(a2) * aLen * 0.5]];
  };
  const rifle = !!o.rifle && (mode === "march" || mode === "stand");
  const B0: P2 = [tcx + 0.72 * T.a, chin + 0.58 * HH], B1: P2 = [tcx - 0.95 * T.a - 22 * u, crown - 0.4 * HH];
  let near: [P2, P2, P2], far: [P2, P2, P2] | null;
  if (mode === "swing") { near = [S, [S[0] + 12 * u, S[1] - 0.16 * HH], [300 + 6 * u, chin - 0.3 * HH]]; far = [S, [S[0] + 8 * u, S[1] - 0.18 * HH], [300 + 2 * u, chin - 0.36 * HH]]; }
  else if (mode === "push") {
    const reach = 0.55 * HH + 0.45 * HH * pose;
    let hN: P2 = [S[0] + reach, S[1] + 0.06 * HH];
    if (opts.hand) {
      // target is in final canvas units; the arm is drawn inside the lean rotation, so undo it
      const th = -rad(lean), dx = opts.hand[0] - 300, dy = opts.hand[1] - hipY;
      const tg: P2 = [300 + dx * Math.cos(th) - dy * Math.sin(th), hipY + dx * Math.sin(th) + dy * Math.cos(th)];
      hN = [hN[0] + (tg[0] - hN[0]) * pose, hN[1] + (tg[1] - hN[1]) * pose];
    }
    near = [S, [(S[0] + hN[0]) / 2, (S[1] + hN[1]) / 2 + 0.06 * HH], hN];
    far = [S, [(S[0] + hN[0]) / 2 - 4 * u, (S[1] + hN[1]) / 2 - 0.02 * HH], [hN[0] - 6 * u, hN[1] - 0.08 * HH]];
  } else if (rifle) { near = [S, [S[0] - 4 * u, S[1] + 0.42 * HH], B0]; far = mode === "march" ? swingArm(rad(30) * nearFwd) : swingArm(0); }
  else { near = swingArm(rad(-30) * nearFwd); far = mode === "march" ? swingArm(rad(30) * nearFwd) : null; }
  if (far) { p.stroke(curve(far[0], far[1], far[2]), 5.2 * u, farArm); p.dot(far[2][0], far[2][1], 5.5 * u); }
  p.gradFill(tp, o.jacket, mul(o.jacket, SH_CLOTH), light);
  p.clip(tp, () => {
    if (o.belt) p.band([[tcx - 0.65 * T.a, chin - 0.05 * HH], [tcx + 0.75 * T.a, torsoBot - 0.1 * HH]], o.belt!, 5.5 * u, 1.8 * u);
    if (o.sash) p.band([[tcx - 1.3 * T.a, torsoBot - 0.32 * HH], [tcx + 1.3 * T.a, torsoBot - 0.32 * HH]], o.sash, 0.13 * HH, 1.8 * u);
    if (!o.dress) for (let i = 0; i < 3; i++) { const y = chin + 0.16 * HH + i * 0.24 * HH; p.dot(tcx + 0.8 * T.a, y, 3 * u, INK); p.dot(tcx + 0.8 * T.a, y, 2.2 * u, o.buttons ?? shade(o.jacket, 0.7)); }
    if (o.dsash) p.band([[tcx - 0.95 * T.a, chin + 0.16 * HH], [tcx + 0.9 * T.a, torsoBot - 0.12 * HH]], o.dsash, 0.15 * HH, 1.8 * u);
  });
  p.inkRing(tp, ow, thick);
  if (rifle) {
    p.band([B0, B1], "#7a4b2a", 5 * u, 1.5 * u, "round");
    p.band([lerp2(B0, B1, 0.6), B1], "#8d949c", 2.4 * u, 1.2 * u, "round");
  }
  p.stroke(curve(near[0], near[1], near[2]), 5.2 * u, armCol); p.dot(near[2][0], near[2][1], 5.5 * u);
  // ---- head ----
  const hx = 300 + 4 * u;
  hatBehind(p, o, H, hx, hc, light, thick, ow, true);
  const hp = blobPts(hx, hc, H);
  p.shadedFill(hp, skin, mul(skin, SH_SKIN), light, H.a);
  p.inkRing(hp, ow, thick);
  hatOn(p, o, hp, H, hx, hc, light, seed, 1, true);
  const brim = !!o.hat && o.hat !== "hair" && o.hat !== "bonnet" && o.hat !== "cap" && o.hat !== "peci";
  faceSide(p, hx, hc, W, expr, lid, brim, skin, o.moustache, o.build === "stout");
  p.rot = null;
};

/** rope + seat + seated kid on a 700 x 2300 canvas; the pivot is design (350, 20); kid drawn at 0.92 scale */
export const swingKid = (p: Pen, o: Outfit, kick: number, expr: Expr, light = DEF_LIGHT, blink: number = 0) => {
  const rope = 1830, k = 1.1, HH = 2 * headBlob(5, BUILD[o.build ?? "adult"].a, 1).b;
  // two ropes from the pivot to the ends of a wide plank, the kid framed between them: a single rope behind the kid
  // ended at the cap and read as a hanging. Far rope behind the kid, near rope drawn over (clear of the face).
  const seat = rope + 18, x0 = 150, x1 = 550;
  p.line([[350, 20], [x0 + 16, seat + 4]], "#a07a4c", 10);
  p.poly(rrect(x0, seat, x1, seat + 36, 10), "#b5653f", 9);
  const g = p.g;
  g.save();
  g.translate(350 - 300 * k, rope + 18 - (SWING_HIP + 0.12 * HH) * k);
  g.scale(k, k);
  bodySide(new Pen(g), o, { expr, mode: "swing", pose: kick, light, seed: 5, blink });
  g.restore();
  p.line([[350, 20], [x1 - 16, seat + 4]], "#a07a4c", 10);
};

// ---------------- effects ----------------
export const fxNote = (p: Pen, kind: number, col = "#1f2a44") => {
  p.ell(70, 200, 46, 34, col, 8, 0, 360, -20);
  p.stroke([[110, 190], [110, 40]], 14);
  if (kind === 0) p.poly([[110, 40], [170, 70], [170, 110], [110, 82]], col, 8);
  else {
    p.ell(150, 170, 40, 30, col, 8, 0, 360, -20);
    p.stroke([[186, 160], [186, 20]], 14);
    p.poly([[110, 40], [186, 20], [186, 50], [110, 70]], col, 8);
  }
};

/** spark / impact star on a 500 x 500 canvas; t in 0..1 */
export const fxBurst = (p: Pen, t: number, col = "#fff3b0", rays = 10, r0 = 40, r1 = 230) => {
  const c = 250, e = 1 - (1 - t) ** 3;
  for (let i = 0; i < rays; i++) {
    const a = rad((i * 360) / rays + 7 * (i % 2)), ra = r0 + (r1 - r0) * e * (0.75 + 0.25 * (i % 2));
    p.poly([[c + r0 * 0.5 * Math.cos(a + 0.18), c + r0 * 0.5 * Math.sin(a + 0.18)], [c + ra * Math.cos(a), c + ra * Math.sin(a)],
      [c + r0 * 0.5 * Math.cos(a - 0.18), c + r0 * 0.5 * Math.sin(a - 0.18)]], col, Math.max(3, 8 * (1 - t)));
  }
  if (t < 0.5) p.ell(c, c, r0 * (1.4 - t), r0 * (1.4 - t), WHITE, 8);
};

/** water splash crown on an 800 x 800 canvas; t in 0..1 */
export const fxSplash = (p: Pen, t: number) => {
  const c = 400, size = 800, rise = Math.sin(Math.min(1, t * 1.3) * Math.PI);
  const blue = "#bfe8ff", deep = "#6cc0f0";
  if (rise > 0.02) {
    const pts: P2[] = [];
    for (let i = 0; i < 19; i++) {
      const h = (i % 2 ? 260 : 130) * rise * (0.7 + 0.3 * Math.sin(i * 1.7));
      pts.push([c - 330 + (660 * i) / 18, size - 120 - h]);
    }
    p.poly([...pts, [c + 330, size - 90], [c - 330, size - 90]], blue, 10);
    p.ell(c, size - 100, 360, 46, deep, 10);
  }
  for (let i = 0; i < 8; i++) {
    const a = rad(200 + i * 18), d = 120 + 380 * t, y = size - 160 + d * Math.sin(a) + 520 * t * t, r = 26 * (1 - t) + 6;
    if (t > 0.08 && y < size - 40) p.ell(c + d * Math.cos(a), y, r, r * 1.25, blue, 7);
  }
};

/** dust puff on a 300 x 300 canvas; t in 0..1 */
export const fxPuff = (p: Pen, t: number) => {
  for (let i = 0; i < 5; i++) {
    const a = rad(160 + i * 55), d = 40 + 70 * t, r = (34 + 20 * (i % 2)) * (1 - 0.6 * t);
    p.ell(150 + d * Math.cos(a), 180 + d * 0.45 * Math.sin(a), r, r * 0.8, `rgba(238,225,205,${(1 - t).toFixed(3)})`, 0);
  }
};

/** circling stars on a 420 x 210 canvas */
export const fxStars = (p: Pen, t: number) => {
  for (let i = 0; i < 4; i++) {
    const a = t * Math.PI * 2 + (i * Math.PI) / 2, x = 210 + 150 * Math.cos(a), y = 110 + 40 * Math.sin(a), pts: P2[] = [];
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 14 : 34, b = rad(k * 36 - 90); pts.push([x + r * Math.cos(b), y + r * Math.sin(b)]); }
    p.poly(pts, "#ffd84a", 6);
  }
};

/** three jittering strain ticks on a 300 x 300 canvas */
export const fxCreak = (p: Pen, t: number) => {
  const j = 6 * Math.sin(t * 40);
  for (const a of [-30, 0, 30]) {
    const b = rad(a - 90);
    p.stroke([[150 + 70 * Math.cos(b) + j, 230 + 70 * Math.sin(b)], [150 + 100 * Math.cos(b) + 10 + j, 230 + 100 * Math.sin(b)],
      [150 + 130 * Math.cos(b) + j, 230 + 130 * Math.sin(b)]], 10);
  }
};

/** flat water ring (drawn top-down) on a 600 x 600 canvas; t in 0..1 */
export const fxRing = (p: Pen, t: number) => {
  // thin light water rings (white crest, pale blue trailing rings), thinning as they spread
  const g = p.g;
  for (let k = 0; k < 3; k++) {
    const u = t - k * 0.22;
    if (u <= 0 || u >= 1) continue;
    g.beginPath(); g.ellipse(300, 300, 60 + 230 * u, 60 + 230 * u, 0, 0, Math.PI * 2);
    g.strokeStyle = k === 0 ? "#f6fcff" : "#cfe8fa"; g.lineWidth = 9 * (1 - u) + 3; g.stroke();
  }
};

/** text-free sign on a 700 x 520 canvas: "no marching in step on the bridge". A bridge (deck + arch + piers), four
 *  identical pairs of marching legs in the same stride (in step), a bold red X over all of it. */
export const fxSign = (p: Pen) => {
  const g = p.g, RED = "#d42f2f";
  p.poly(rrect(14, 14, 686, 506, 40), "#f6ecd2", 0);
  p.poly(rrect(14, 14, 686, 506, 40), null, 14);
  // bridge: deck, stone arch underneath, two piers
  p.poly(rrect(70, 352, 630, 384, 8), "#8a5a3a", 9);
  g.beginPath(); g.moveTo(112, 470); g.quadraticCurveTo(350, 300, 588, 470);
  g.strokeStyle = INK; g.lineWidth = 16; g.lineCap = "round"; g.stroke();
  for (const x of [88, 612]) p.poly(rrect(x - 16, 384, x + 16, 470, 4), "#8a5a3a", 9);
  // four identical soldiers' legs mid-stride: same leg forward on every one = in step
  for (const x of [150, 278, 406, 534]) {
    p.poly(rrect(x - 30, 150, x + 30, 214, 14), "#357650", 9);                  // coat hem
    p.stroke([[x - 8, 210], [x + 34, 262], [x + 46, 338]], 15, INK);           // front leg
    p.stroke([[x + 6, 210], [x - 12, 274], [x - 36, 336]], 15, INK);           // back leg
    p.poly(rrect(x + 30, 330, x + 74, 350, 9), INK, 0);                          // boots point forward
    p.poly(rrect(x - 52, 328, x - 8, 348, 9), INK, 0);
  }
  // big red X
  for (const [a, b] of [[[96, 70], [604, 452]], [[604, 70], [96, 452]]] as [[number, number], [number, number]][]) {
    p.stroke([a, b], 58, "#ffffff");
    p.stroke([a, b], 42, RED);
  }
};

/** flat dust ring (drawn top-down) on a 600 x 600 canvas; t in 0..1 — soil ripples from a sinking base */
export const fxSoilRing = (p: Pen, t: number) => {
  const g = p.g;
  for (let k = 0; k < 3; k++) {
    const u = t - k * 0.22;
    if (u <= 0 || u >= 1) continue;
    g.beginPath(); g.ellipse(300, 300, 172 + 118 * u, 172 + 118 * u, 0, 0, Math.PI * 2);
    g.strokeStyle = k === 0 ? "#e8d3ac" : "#c8a06b"; g.lineWidth = 10 * (1 - u) + 3; g.stroke();
  }
};

/** diagram label chip on a 512 x 256 canvas: the protractor's verdict. Numbers are diagram labels, not subtitles. */
export const fxDegLabel = (p: Pen) => {
  p.poly(rrect(10, 10, 502, 246, 40), "#f6ecd2", 10);
  const g = p.g;
  g.font = "700 148px Georgia, 'Times New Roman', serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = INK; g.fillText("5,5°", 256, 140);
};

// ---------------- explanation panels (Pisa part 2): a cut through the ground under the tower ----------------
// Parchment diagram chips (1000 x 620) in the kit's ink style: sky band, the tower silhouette on the surface,
// the shallow slab, soft clay over a firmer layer. Each variant animates exactly one claim of the narration.
const secGround = (p: Pen, night: number) => {
  p.poly(rrect(10, 10, 990, 610, 36), "#f6ecd2", 12);
  p.clip(rrect(34, 34, 966, 586, 24), () => {
    p.poly([[34, 34], [966, 34], [966, 218], [34, 218]], "#bfe0f2", 0); // sky
    if (night > 0) { const g = p.g; g.globalAlpha = night * 0.62; g.fillStyle = "#22355e"; g.fillRect(34, 34, 932, 184); g.globalAlpha = 1; }
    p.poly([[34, 218], [966, 218], [966, 252], [34, 252]], "#7fae56", 0); // grass
    p.poly([[34, 252], [966, 252], [966, 330], [34, 330]], "#a9835e", 0); // topsoil
    p.poly([[34, 330], [966, 330], [966, 486], [34, 486]], "#b08a5e", 0); // soft clay
    p.poly([[34, 486], [966, 486], [966, 586], [34, 586]], "#7d6248", 0); // firm layer
    for (const y of [372, 418, 458]) { const pts: P2[] = []; for (let x = 40; x <= 960; x += 46) pts.push([x, y + 7 * Math.sin(x / 61 + y)]); p.stroke(pts, 5, "rgba(120,90,58,0.55)"); }
    for (let x = 90; x < 960; x += 88) p.stroke([[x, 512], [x + 34, 560]], 5, "rgba(52,38,26,0.4)");
    p.poly([[398, 224], [602, 224], [602, 258], [398, 258]], "#cfc4ae", 8); // the shallow slab, embedded
  });
  p.poly(rrect(34, 34, 966, 586, 24), null, 6);
};
/** the tower silhouette on the section, leaning tiltDeg (panel degrees — diagrams exaggerate, the label tells the truth) */
const secTower = (p: Pen, tiltDeg: number, dy = 0) => {
  p.rot = [(tiltDeg * Math.PI) / 180, 500, 218, 0, dy];
  p.poly([[438, 218], [562, 218], [553, 66], [447, 66]], "#efe9da", 11);
  for (let k = 1; k <= 5; k++) { const y = 218 - k * 25, w = 62 - k * 1.8; p.stroke([[500 - w, y], [500 + w, y]], 6, "rgba(120,110,95,0.65)"); }
  p.poly([[462, 66], [538, 66], [532, 44], [468, 44]], "#efe9da", 9);
  p.poly([[456, 44], [544, 44], [500, 36]], "#b8684a", 9);
  p.poly([[430, 218], [570, 218], [563, 204], [437, 204]], "#e2d8c2", 8);
  p.rot = null;
};

/** S15: cement injected under the slab spreads (spread 0..1) — and the tower answers by shifting a notch (shift) */
export const fxSectionCement = (p: Pen, spread: number, shift: number) => {
  secGround(p, 0);
  if (spread > 0) {
    p.ell(500, 292, 30 + 165 * spread, 10 + 30 * spread, "#c9c1ae", 7);
    p.ell(432, 282, 16 + 44 * spread, 8 + 16 * spread, "#c9c1ae", 6);
    p.ell(568, 282, 16 + 44 * spread, 8 + 16 * spread, "#c9c1ae", 6);
    for (let i = 0; i < 5; i++) { const x = 420 + i * 40; p.stroke([[x, 284], [x + 18, 300]], 4, "rgba(110,102,88,0.6)"); }
  }
  secTower(p, 9 + shift * 4);
  p.line([[408, 128], [436, 236]], "#5a5148", 13); // injection pipes, surface to slab corners
  p.line([[592, 128], [564, 236]], "#5a5148", 13);
  p.poly([[392, 104], [424, 104], [420, 132], [396, 132]], "#8a7a5f", 7);
  p.poly([[576, 104], [608, 104], [604, 132], [580, 132]], "#8a7a5f", 7);
  if (shift > 0.03) { // motion ticks at the top as it lurches
    p.arc(600 + shift * 10, 62, 26, 34, -50, 40, 8, "#c9373a");
    p.arc(628 + shift * 18, 58, 30, 40, -50, 40, 8, "#c9373a");
  }
};

/** S16: the ground freezes overnight — ice creeps through the clay (ice), night falls (night), the clock races
 *  (clock = minute-hand angle, rad), and by morning the tower has moved again (shift) */
export const fxSectionFreeze = (p: Pen, ice: number, shift: number, clock: number, night: number) => {
  secGround(p, night);
  if (ice > 0) {
    const half = 448 * ice;
    p.clip([[500 - half, 330], [500 + half, 330], [500 + half, 404], [500 - half, 404]], () => {
      p.poly([[34, 330], [966, 330], [966, 404], [34, 404]], "#cfe8fa", 0);
      for (const y of [352, 382]) { const pts: P2[] = []; for (let x = 40; x <= 960; x += 46) pts.push([x, y + 6 * Math.sin(x / 53 + y)]); p.stroke(pts, 5, "rgba(90,140,190,0.6)"); }
    });
    for (let i = 0; i < 7; i++) {
      const x = 500 + (i - 3) * 58 * Math.max(0.25, ice), y = 344 + (i % 3) * 22;
      p.stroke([[x - 9, y], [x + 9, y]], 4, "#ffffff"); p.stroke([[x, y - 9], [x, y + 9]], 4, "#ffffff");
    }
  }
  secTower(p, 9 + shift * 4);
  p.line([[330, 150], [330, 330]], "#5a5148", 12); // freeze pipes
  p.line([[670, 150], [670, 330]], "#5a5148", 12);
  p.ell(330, 138, 20, 12, "#8a7a5f", 6); p.ell(670, 138, 20, 12, "#8a7a5f", 6);
  if (night > 0.25) {
    const g = p.g; g.globalAlpha = Math.min(1, (night - 0.25) / 0.5);
    p.ell(862, 96, 34, 34, "#f4eedd", 7);
    p.ell(848, 84, 7, 7, "#d8cfb4", 0); p.ell(874, 108, 5, 5, "#d8cfb4", 0);
    g.globalAlpha = 1;
  }
  // the clock in the panel's top-left corner, hands racing through the night
  p.ell(112, 104, 56, 56, "#fdfaf0", 9);
  for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; p.stroke([[112 + 44 * Math.sin(a), 104 - 44 * Math.cos(a)], [112 + 50 * Math.sin(a), 104 - 50 * Math.cos(a)]], 4); }
  const ma = clock, ha = clock * 0.5 + 2.2;
  p.stroke([[112, 104], [112 + 40 * Math.sin(ma), 104 - 40 * Math.cos(ma)]], 7);
  p.stroke([[112, 104], [112 + 26 * Math.sin(ha), 104 - 26 * Math.cos(ha)]], 9);
  p.dot(112, 104, 6);
};

/** S19: the quake arrives — the wave runs big on the left, the soft clay under the tower eats it, and what
 *  reaches the far side is a ripple. The tower sways on top and stays. phase cycles 0..1. */
export const fxSectionQuake = (p: Pen, phase: number) => {
  secGround(p, 0);
  const env = (x: number) => (x < 430 ? 1 : Math.exp(-(x - 430) / 170) * 0.94 + 0.06);
  const wave = (baseY: number, amp: number, col: string, w: number) => {
    const pts: P2[] = [];
    for (let x = 40; x <= 960; x += 20) pts.push([x, baseY + amp * env(x) * Math.sin(2 * Math.PI * (x / 170 - phase))]);
    p.stroke(pts, w, col);
  };
  wave(368, 40, "#3a6ea8", 8);
  wave(472, 30, "#5a84ad", 6);
  wave(238, 13, "#4a7a3a", 5);
  const house = (x: number, amp: number) => {
    const dy = amp * Math.sin(2 * Math.PI * phase + x);
    p.poly([[x, 218], [x + 74, 218], [x + 74, 156 + dy], [x, 156 + dy]], "#e8d9b8", 7);
    p.poly([[x - 8, 156 + dy], [x + 82, 156 + dy], [x + 37, 118 + dy]], "#b8684a", 7);
  };
  house(96, 5); house(196, 5); house(742, 1.6); house(842, 1.6);
  secTower(p, 11 + 1.6 * Math.sin(2 * Math.PI * phase));
};

/** the sinking, as a section (S20): the tower slides one notch down into the soft clay, the displaced soil
 *  mounds up against its base, ripple rings spread across the surface, and an ink arrow sinks beside it.
 *  sink 0..1 (the notch), ripple = seconds since the sentence began (rings cycle ~1.4 s). */
export const fxSectionSink = (p: Pen, sink: number, ripple: number) => {
  secGround(p, 0);
  secTower(p, 9.5, sink * 30);
  if (sink > 0.02) { // displaced earth piling against the base
    const g = p.g; g.globalAlpha = Math.min(1, sink * 1.6);
    p.ell(408, 244, 40 + 62 * sink, 8 + 20 * sink, "#a9835e", 6);
    p.ell(592, 244, 40 + 62 * sink, 8 + 20 * sink, "#a9835e", 6);
    g.globalAlpha = 1;
  }
  for (let i = 0; i < 3; i++) { // ripple rings spreading on the surface
    const ph = (ripple / 1.4 + i / 3) % 1;
    const g = p.g; g.globalAlpha = (1 - ph) * 0.8;
    p.ell(500, 250, 90 + ph * 310, (90 + ph * 310) * 0.26, null, 6);
    g.globalAlpha = 1;
  }
  if (sink > 0.03) { // the sinking arrow, drawing down beside the tower
    const y1 = 64 + sink * 92;
    p.line([[648, 58], [648, y1]], INK, 9);
    p.poly([[648, y1 + 26], [632, y1], [664, y1]], INK, 0);
  }
};

/** part 3, S21–S23: the mattress analogy as ONE proof picture — the citizen on the foam (left) and the tower
 *  (right) sharing the same tilt: both lean by `tilt`, both get a dashed plumb from the head/top, and both
 *  amber arcs sweep open together (arc 0..1) so the eye reads "same angle" before the words finish. */
export const fxMattressCompare = (p: Pen, dip: number, arc: number) => {
  p.poly(rrect(10, 10, 990, 610, 36), "#f6ecd2", 12);
  p.stroke([[500, 40], [500, 580]], 5, "rgba(36,23,38,0.35)");
  const AMB = "#e8862e";
  const tilt = 2 + 6.5 * dip, a = rad(tilt);
  // ---- left: the citizen on the mattress, the foam sagging unevenly under him ----
  const topL = (x: number) => 415 + dip * 52 * ((x - 80) / 340);
  p.poly([[80, topL(80)], [420, topL(420)], [420, 492], [80, 492]], "#7fb0d9", 10);
  const spr: P2[] = [];
  for (let i = 0; i <= 12; i++) { const x = 100 + i * 25; spr.push([x, topL(x) + 34 + (i % 2 ? -9 : 9)]); }
  p.stroke(spr, 5, "rgba(40,70,110,0.55)");
  p.stroke([[40, 492], [470, 492]], 7);
  const px = 250, py = topL(250);
  p.rot = [a, px, py];
  p.line([[px, py - 128], [px - 24, py]], "#3b3f52", 36);
  p.line([[px, py - 128], [px + 26, py]], "#3b3f52", 36);
  p.line([[px, py - 128], [px, py - 218]], "#3f6fb5", 68);
  p.line([[px, py - 202], [px - 50, py - 136]], "#3f6fb5", 28);
  p.line([[px, py - 202], [px + 52, py - 140]], "#3f6fb5", 28);
  p.ell(px, py - 268, 56, 64, SKIN, 12);
  p.dot(px - 17, py - 272, 6); p.dot(px + 17, py - 272, 6);
  p.stroke([[px - 15, py - 244], [px + 15, py - 244]], 7);
  p.rot = null;
  const hx = px + Math.sin(a) * 268, hy = py - Math.cos(a) * 268;
  for (let y = hy; y < py - 8; y += 30) p.stroke([[hx, y], [hx, Math.min(y + 17, py)]], 11, AMB);
  if (arc > 0) p.arc(px, py, 170, 170, -90, -90 + tilt * arc, 16, AMB);
  // ---- right: the tower, same tilt, same plumb, same arc ----
  const bx = 750, by = 492;
  p.stroke([[530, 492], [960, 492]], 7);
  p.rot = [a, bx, by];
  p.poly([[662, by], [838, by], [824, 150], [676, 150]], "#efe9da", 13);
  for (let k = 1; k <= 5; k++) { const y = by - k * 57, w = 84 - k * 4; p.stroke([[bx - w, y], [bx + w, y]], 8, "rgba(120,110,95,0.65)"); }
  p.poly([[668, 150], [832, 150], [822, 110], [678, 110]], "#efe9da", 11);
  p.poly([[660, 110], [840, 110], [bx, 82]], "#b8684a", 11);
  p.rot = null;
  const tx = bx + Math.sin(a) * (by - 110), ty = by - Math.cos(a) * (by - 110);
  for (let y = ty; y < by - 8; y += 30) p.stroke([[tx, y], [tx, Math.min(y + 17, by)]], 11, AMB);
  if (arc > 0) p.arc(bx, by, 220, 220, -90, -90 + tilt * arc, 16, AMB);
  // the equals sign between them: one angle, two victims
  p.stroke([[468, 288], [532, 288]], 16, AMB);
  p.stroke([[468, 328], [532, 328]], 16, AMB);
};

/** part 3, S24–S25: the soil extraction as a section — drill pipes slant in one after another from the high
 *  side (left; a fast accumulation montage, not 41 pipes), the soil grains thin out and ride up the pipes
 *  (suck), the spoil heap grows, and the tower's base climbs back notch by notch (rise, quarter steps). */
export const fxSectionExtract = (p: Pen, pipes: number, suck: number, rise: number) => {
  secGround(p, 0);
  const n = Math.floor(pipes * 12.999);
  for (let i = 0; i < n; i++) {
    const sx = 92 + i * 23, ex = sx + 108, ey = 452 + (i % 3) * 26;
    p.line([[sx, 150], [ex, ey]], "#5a5148", 13);
    p.poly([[ex, ey + 16], [ex - 11, ey - 4], [ex + 11, ey - 4]], "#3d362e", 5);
  }
  if (suck > 0) {
    for (let i = 0; i < 46; i++) {
      if ((i * 37) % 100 < suck * 78) continue; // the grains that are already gone
      p.dot(350 + ((i * 137) % 560), 356 + ((i * 89) % 190), 5, "rgba(90,64,38,0.75)");
    }
    for (let j = 0; j < 10; j++) { // grains riding up the pipes
      const u = (suck * 2.2 + j / 10) % 1, i = j % Math.max(1, n);
      const sx = 92 + i * 23, ex = sx + 108, ey = 452 + (i % 3) * 26;
      p.dot(ex + (sx - ex) * u, ey + (150 - ey) * u, 6, "#8a6a4e");
    }
    const g = p.g; g.globalAlpha = Math.min(1, suck * 1.4);
    p.ell(150, 232, 34 + 66 * suck, 10 + 20 * suck, "#a9835e", 6);
    p.ell(238, 238, 22 + 40 * suck, 7 + 13 * suck, "#a9835e", 5);
    g.globalAlpha = 1;
  }
  secTower(p, 12 - rise * 4.5, -rise * 20);
  for (let k = 1; k <= 3; k++) if (rise >= k / 3 - 0.01) { // a chevron per notch the base has climbed
    const y = 268 - k * 30;
    p.stroke([[632, y + 12], [652, y], [672, y + 12]], 8, "#e8862e");
  }
};

/** part 3, S26: the 44 cm, measured — top detail: the ghost of where the top stood vs where it stands now,
 *  a measuring line drawing itself between the two markers ("44 cm"); below, the base angle wedge shrinking
 *  as its number crossfades 5,5° -> 3,97° (shrink 0..1). Diagram labels only. */
export const fxMeasure44 = (p: Pen, draw: number, shrink: number) => {
  p.poly(rrect(10, 10, 990, 610, 36), "#f6ecd2", 12);
  const AMB = "#e8862e", g = p.g;
  // two mini towers, whole enough to read as towers: the ghost (outline) where the top stood, the solid one now
  p.poly([[676, 310], [764, 310], [756, 168], [684, 168]], null, 7);
  for (let k = 1; k <= 4; k++) { const y = 310 - k * 28, w = 44 - k * 2; p.stroke([[720 - w, y], [720 + w, y]], 4, "rgba(36,23,38,0.45)"); }
  p.poly([[672, 168], [768, 168], [720, 140]], null, 7);
  p.poly([[516, 310], [604, 310], [596, 168], [524, 168]], "#efe9da", 9);
  for (let k = 1; k <= 4; k++) { const y = 310 - k * 28, w = 44 - k * 2; p.stroke([[560 - w, y], [560 + w, y]], 5, "rgba(120,110,95,0.6)"); }
  p.poly([[512, 168], [608, 168], [560, 140]], "#b8684a", 8);
  for (let y = 96; y < 316; y += 24) p.stroke([[720, y], [720, Math.min(y + 13, 316)]], 6, "rgba(36,23,38,0.55)");
  p.stroke([[560, 92], [560, 316]], 7, AMB);
  if (draw > 0) {
    const x1 = 560 + 160 * draw;
    p.stroke([[560, 108], [x1, 108]], 9, AMB);
    if (draw > 0.85) { p.poly([[560, 108], [578, 98], [578, 118]], AMB, 0); p.poly([[720, 108], [702, 98], [702, 118]], AMB, 0); }
  }
  p.poly(rrect(505, 28, 735, 84, 16), INK, 0);
  g.font = "700 44px Georgia, 'Times New Roman', serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = "#ffffff"; g.fillText("44 cm", 620, 58);
  // the base angle below, on the panel's right half (the left bottom corner is where the foreground rig
  // crosses the panel in shot 13 — stills QA): vertical reference, tower axis, the amber wedge between them
  p.stroke([[90, 545], [910, 545]], 7);
  for (let y = 360; y < 545; y += 24) p.stroke([[620, y], [620, Math.min(y + 13, 545)]], 6, "rgba(36,23,38,0.55)");
  const angD = 13 - 3.6 * shrink, ang = rad(angD);
  const ax = 620 + Math.sin(ang) * 200, ay = 545 - Math.cos(ang) * 200;
  p.line([[620, 545], [ax, ay]], INK, 13);
  g.globalAlpha = 0.35;
  p.poly([[620, 545], [620, 410], [620 + Math.sin(ang) * 135, 545 - Math.cos(ang) * 135]], AMB, 0);
  g.globalAlpha = 1;
  p.arc(620, 545, 135, 135, -90, -90 + angD, 13, AMB);
  g.font = "700 68px Georgia, 'Times New Roman', serif"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillStyle = INK;
  if (shrink < 0.5) { g.globalAlpha = 1 - shrink * 2; g.fillText("5,5°", 752, 420); }
  else { g.globalAlpha = (shrink - 0.5) * 2; g.fillText("3,97°", 752, 420); }
  g.globalAlpha = 1;
};

/** part 3, S27: the 200-year timeline on a 1000 x 360 chip — the bar draws itself forward, year ticks land
 *  one after another, the marker rides to the end, and the verdict chip fades in: "200 tahun". */
export const fxTimeline200 = (p: Pen, prog: number) => {
  p.poly(rrect(10, 10, 990, 350, 36), "#f6ecd2", 12);
  const AMB = "#e8862e", g = p.g;
  p.stroke([[70, 215], [930, 215]], 8, "rgba(36,23,38,0.4)");
  if (prog > 0) p.stroke([[70, 215], [70 + 860 * prog, 215]], 11, AMB);
  for (let i = 0; i <= 10; i++) {
    if (prog < i / 10 - 0.001) continue;
    const x = 70 + i * 86, tall = i % 5 === 0 ? 30 : 19;
    p.stroke([[x, 215 - tall], [x, 215 + tall]], 7);
  }
  p.ell(70 + 860 * prog, 215, 17, 17, AMB, 6);
  if (prog > 0.66) {
    g.globalAlpha = Math.min(1, (prog - 0.66) / 0.18);
    p.poly(rrect(350, 42, 650, 118, 18), INK, 0);
    g.font = "700 52px Georgia, 'Times New Roman', serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "#ffffff"; g.fillText("200 tahun", 500, 82);
    g.globalAlpha = 1;
  }
};

/** soft cartoon cloud on a 600 x 300 canvas */
export const fxCloud = (p: Pen, seed: number) => {
  const blobs: [number, number, number][] = [[150, 190, 80], [250, 150, 105], [360, 160, 95], [450, 195, 70], [300, 210, 90]];
  for (const [x, y, r] of blobs) p.ell(x + ((seed * 37) % 20) - 10, y, r, r * 0.8, "#ffffff", 0);
  p.ell(300, 235, 230, 40, "#ffffff", 0);
};

/** cast shadow on a 128 x 256 canvas: dark soft contact pool at the feet (y 205) and a softer tail that runs up the
 *  canvas = away from the sun, fading with distance; multiply colour (sRGB-encoded linear ratio), white = no change */
export const fxShadow = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 256);
  g.save(); g.filter = "blur(9px)";
  const lg = g.createLinearGradient(0, 205, 0, 22);
  lg.addColorStop(0, mix(col, WHITE, 0.08)); lg.addColorStop(0.55, mix(col, WHITE, 0.3)); lg.addColorStop(1, mix(col, WHITE, 0.85));
  g.fillStyle = lg;
  g.beginPath(); g.moveTo(40, 205); g.bezierCurveTo(36, 120, 46, 50, 64, 30); g.bezierCurveTo(82, 50, 92, 120, 88, 205); g.closePath(); g.fill();
  g.fillStyle = col; g.beginPath(); g.ellipse(64, 205, 30, 17, 0, 0, Math.PI * 2); g.fill();
  g.restore();
};

/** tight contact shadow right under the feet on a 128 x 128 canvas: dark core, short fall-off (multiply colour) */
export const fxContact = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.32, 0.02], [0.5, 0.22], [0.66, 0.58], [0.82, 0.88], [1, 1]] as const) gr.addColorStop(r, mix(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

/** floating wooden plank, side-on, on a 320 x 110 canvas */
export const fxPlank = (p: Pen) => {
  p.poly(rrect(14, 30, 306, 78, 10), "#a8744a", 9);
  p.line([[40, 46], [150, 44], [270, 50]], "#7d5234", 4);
  p.line([[60, 62], [200, 64], [284, 60]], "#7d5234", 4);
  p.dot(36, 54, 5, INK); p.dot(284, 54, 5, INK);
};

/** floating marching drum (no text) on a 260 x 240 canvas: white shell, red hoops, ink zig-zag cord */
export const fxDrum = (p: Pen) => {
  p.poly(rrect(40, 70, 220, 190, 16), "#f1ece0", 9);
  p.poly(rrect(32, 58, 228, 86, 12), "#c9373a", 8);
  p.poly(rrect(32, 176, 228, 204, 12), "#c9373a", 8);
  p.line([[52, 88], [82, 172], [112, 88], [142, 172], [172, 88], [202, 172]], INK, 6);
  p.ell(130, 58, 98, 18, "#f7f3ea", 8);
};

/** soft ground contact blob on a 128 x 128 canvas, multiply colour (sRGB-encoded linear ratio) in the centre */
export const fxBlob = (p: Pen, col: string) => {
  const g = p.g;
  g.fillStyle = WHITE; g.fillRect(0, 0, 128, 128);
  // soft contact shadow: flat core, then a long smooth (roughly gaussian) fall-off to white = no change
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, k] of [[0, 0], [0.5, 0.04], [0.64, 0.18], [0.76, 0.42], [0.87, 0.72], [0.95, 0.92], [1, 1]] as const) gr.addColorStop(r, mix(col, WHITE, k));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
};

// ---------------- explanation panels (Langit Sore): diagrams drawn in the sky ----------------
// Same parchment-chip language as the Pisa sections (1000 x 620 unless noted), but the interior is a
// pale sky window instead of a ground cut: the physics happens IN the air, above the watchers' heads.
const j01 = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const skyChip = (p: Pen, w: number, h: number, tint = "#dceefb") => {
  p.poly(rrect(10, 10, w - 10, h - 10, 36), "#f6ecd2", 12);
  p.clip(rrect(34, 34, w - 34, h - 34, 24), () => {
    p.poly([[34, 34], [w - 34, 34], [w - 34, h - 34], [34, h - 34]], tint, 0);
  });
  p.poly(rrect(34, 34, w - 34, h - 34, 24), null, 6);
};
/** stroke the first k (0..1 by arc length) of a polyline */
const drawPartial = (p: Pen, pts: P2[], k: number, w: number, col: string) => {
  if (k <= 0) return;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1], target = total * Math.min(1, k), out: P2[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (cum[i] <= target) { out.push(pts[i]); continue; }
    const u = (target - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u]);
    break;
  }
  if (out.length > 1) p.stroke(out, w, col);
};
const wordChip = (p: Pen, x: number, y: number, text: string, col: string, size = 44) => {
  const g = p.g;
  g.font = `700 ${size}px Georgia, 'Times New Roman', serif`;
  const w = g.measureText(text).width + 44;
  p.poly(rrect(x - w / 2, y - size * 0.78, x + w / 2, y + size * 0.78, 18), "#f6ecd2", 7);
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = col;
  g.fillText(text, x, y + size * 0.06);
};
const eyeGlyph = (p: Pen, cx: number, cy: number, s: number, iris = "#3a6ea8") => {
  p.ell(cx, cy, 64 * s, 38 * s, "#fdfaf0", 8);
  p.ell(cx, cy, 20 * s, 20 * s, iris, 6);
  p.dot(cx, cy, 8 * s, INK);
};
const molecule = (p: Pen, x: number, y: number, r: number, a: number) => {
  if (a <= 0) return;
  const g = p.g; g.globalAlpha = Math.min(1, a);
  p.ell(x, y, r, r, "#fdfaf0", 5);
  p.dot(x, y, r * 0.34, "#7fa8c9");
  g.globalAlpha = 1;
};

/** S7: the wave comparison — blue short and dense, red long and lazy, drawing side by side (1000 x 520) */
export const fxWaves = (p: Pen, prog: number) => {
  skyChip(p, 1000, 520, "#dceefb");
  const wave = (y: number, lam: number, amp: number, col: string, k: number) => {
    const pts: P2[] = [];
    for (let x = 190; x <= 950; x += 8) pts.push([x, y + amp * Math.sin(((x - 190) / lam) * Math.PI * 2)]);
    drawPartial(p, pts, k, 13, col);
  };
  wave(178, 92, 44, "#2f6fd0", Math.min(1, prog * 1.2));
  wave(368, 310, 40, "#d63a2e", Math.max(0, Math.min(1, (prog - 0.12) / 0.88)));
  if (prog > 0.03) { wordChip(p, 108, 178, "BIRU", "#2f6fd0", 42); wordChip(p, 108, 368, "MERAH", "#d63a2e", 42); }
};

/** S8-S9: the air window — molecules fade in (dots), then a blue ray bounces off them in every
 *  direction (bounce 0..1 by arc length; side sprays bloom at each vertex it has reached) */
export const fxAirField = (p: Pen, dots: number, bounce: number) => {
  skyChip(p, 1000, 620, "#dceefb");
  const mols: P2[] = [];
  for (let i = 0; i < 44; i++) {
    const x = 120 + j01(i, 3) * 800, y = 90 + j01(i, 7) * 440;
    mols.push([x, y]);
    molecule(p, x, y, 13 + j01(i, 11) * 7, dots * 1.5 - j01(i, 5) * 0.5);
  }
  if (bounce > 0) {
    const path: P2[] = [[36, 320], [248, 208], [428, 372], [606, 176], [756, 342], [928, 226]];
    // side sprays at the vertices already hit: light escaping in every direction
    const cum = [0];
    for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    const total = cum[cum.length - 1];
    for (let v = 1; v < path.length - 1; v++) {
      if (cum[v] / total > bounce) continue;
      const [vx, vy] = path[v];
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * Math.PI * 2 + v * 1.3, r1 = 30 + j01(v * 7 + s, 2) * 26;
        p.stroke([[vx, vy], [vx + Math.cos(a) * r1, vy + Math.sin(a) * r1]], 6, "rgba(47,111,208,0.55)");
      }
    }
    drawPartial(p, path, bounce, 14, "#2f6fd0");
    p.dot(path[0][0], path[0][1], 10, "#2f6fd0");
  }
};

/** S11: the verdict of the air window — blue scatters wildly, red sails almost straight (1000 x 620) */
export const fxCompareBR = (p: Pen, prog: number) => {
  skyChip(p, 1000, 620, "#dceefb");
  const g = p.g;
  g.save(); g.setLineDash([10, 12]); p.stroke([[60, 310], [940, 310]], 4, "rgba(36,23,38,0.4)"); g.restore();
  const wild: P2[] = [[70, 170], [215, 84], [330, 218], [470, 96], [600, 224], [735, 110], [905, 168]];
  drawPartial(p, wild, Math.min(1, prog * 1.55), 13, "#2f6fd0");
  const calm: P2[] = [];
  for (let x = 70; x <= 905; x += 12) calm.push([x, 452 + 9 * Math.sin(((x - 70) / 835) * Math.PI * 2.2)]);
  drawPartial(p, calm, Math.max(0, Math.min(1, (prog - 0.3) / 0.7)), 13, "#d63a2e");
  if (prog > 0.03) { wordChip(p, 150, 66, "BIRU", "#2f6fd0", 40); wordChip(p, 150, 540, "MERAH", "#d63a2e", 40); }
};

/** S10: the name of the thing, on a parchment plaque (900 x 230) */
export const fxRayleighPlaque = (p: Pen, prog: number) => {
  p.poly(rrect(10, 10, 890, 220, 40), "#f6ecd2", 11);
  const g = p.g;
  g.save();
  g.translate(450, 118); g.scale(0.92 + 0.08 * prog, 0.92 + 0.08 * prog); g.translate(-450, -118);
  g.font = "700 64px Georgia, 'Times New Roman', serif";
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = INK;
  g.fillText("HAMBURAN RAYLEIGH", 450, 112);
  g.restore();
  if (prog > 0.15) drawPartial(p, [[150, 178], [750, 178]], (prog - 0.15) / 0.85, 8, "#e8862e");
  if (prog > 0.75) { // two small sparkles settle at the corners
    for (const [x, y] of [[66, 52], [834, 52]] as const) {
      p.stroke([[x - 16, y], [x + 16, y]], 6, "#e8862e"); p.stroke([[x, y - 16], [x, y + 16]], 6, "#e8862e");
    }
  }
};

/** S13 (part 2): the noon path — sun overhead, one short thick arrow down to the eye (1000 x 620) */
export const fxPathArrow = (p: Pen, prog: number) => {
  skyChip(p, 1000, 620, "#dceefb");
  for (let i = 0; i < 12; i++) molecule(p, 130 + j01(i, 13) * 740, 130 + j01(i, 17) * 330, 12, 0.85);
  p.ell(500, 108, 54, 54, "#ffd968", 9);
  for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4 + 0.2; p.stroke([[500 + 66 * Math.cos(a), 108 + 66 * Math.sin(a)], [500 + 84 * Math.cos(a), 108 + 84 * Math.sin(a)]], 7, "#e8a83c"); }
  if (prog > 0) {
    const y1 = 168 + (408 - 168) * Math.min(1, prog);
    p.line([[500, 168], [500, y1]], "#f2b33d", 30);
    if (prog > 0.82) p.poly([[462, 396], [538, 396], [500, 452]], "#f2b33d", 9);
  }
  eyeGlyph(p, 500, 516, 1);
  if (prog > 0.85) for (let i = 0; i < 6; i++) p.dot(428 + i * 30, 470 + (i % 2) * 16, 7, "#2f6fd0");
};

/** S17 (part 2): the evening path — a long arc through the molecule field; blue dies on the way,
 *  orange arrives; the "10-40x" chip lands mid-panel (1000 x 620) */
export const fxLongArc = (p: Pen, arc: number, chip: number) => {
  skyChip(p, 1000, 620, "#f7dfc2");
  p.ell(104, 452, 46, 46, "#ffb35e", 9);
  for (let i = 0; i < 30; i++) molecule(p, 170 + j01(i, 19) * 660, 90 + j01(i, 23) * 400, 11, 0.8);
  const pts: P2[] = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40, x = 150 + u * 690;
    pts.push([x, 452 - Math.sin(u * Math.PI) * 235 - u * 40]);
  }
  // drawn in colour chunks: sky blue at the start, dying through pale to orange at the eye
  const chunks = 22;
  for (let c = 0; c < chunks; c++) {
    const u0 = c / chunks, u1 = (c + 1) / chunks;
    if (u0 >= arc) break;
    const seg: P2[] = [];
    for (let i = 0; i <= 4; i++) { const u = u0 + (u1 - u0) * (i / 4); seg.push(pts[Math.round(u * 40)]); }
    const col = u0 < 0.33 ? "#7fa8d9" : u0 < 0.62 ? "#d9b48a" : "#f07f2e";
    drawPartial(p, seg, Math.min(1, (arc - u0) / (u1 - u0)), 13, col);
  }
  eyeGlyph(p, 884, 428, 1, "#b85c1e");
  if (chip > 0.05) { const s = 0.9 + 0.1 * chip; p.g.save(); p.g.translate(500, 128); p.g.scale(s, s); p.g.translate(-500, -128); wordChip(p, 500, 128, "10–40×", INK, 62); p.g.restore(); }
};

/** S19 (part 2): the filter strip — the spectrum enters, the air bounces blue back, red/orange pass (1000 x 620) */
export const fxFilterStrip = (p: Pen, prog: number) => {
  skyChip(p, 1000, 620, "#f7dfc2");
  const bands: [string, number][] = [["#d63a2e", 196], ["#f07f2e", 258], ["#f7c948", 320], ["#57b25e", 382], ["#2f6fd0", 444]];
  // the air band
  p.poly([[428, 60], [572, 60], [572, 560], [428, 560]], "rgba(255,250,238,0.75)", 7);
  for (let i = 0; i < 16; i++) molecule(p, 452 + j01(i, 29) * 96, 92 + j01(i, 31) * 436, 10, 0.9);
  const enter = Math.min(1, prog * 1.7), thru = Math.max(0, Math.min(1, (prog - 0.3) / 0.7));
  for (const [col, y] of bands) {
    drawPartial(p, [[52, y], [428, y]], enter, 15, col);
    const pass = col === "#d63a2e" || col === "#f07f2e" || col === "#f7c948";
    if (thru > 0) {
      if (pass) drawPartial(p, [[572, y], [836, 320 + (y - 320) * 0.25]], thru, 15, col);
      else { // bounced back out of the air band
        drawPartial(p, [[428, y], [318, y + (col === "#57b25e" ? -64 : 64)], [196, y + (col === "#57b25e" ? -30 : 30)]], thru, 12, col);
      }
    }
  }
  eyeGlyph(p, 892, 320, 1, "#b85c1e");
};

/** S21 (part 3): the colour bar — yellow, then orange, then deep red light up in sequence (1000 x 360) */
export const fxColourBar = (p: Pen, prog: number) => {
  skyChip(p, 1000, 360, "#f2c9a8");
  const segs: [string, string][] = [["#f7c948", "KUNING"], ["#f07f2e", "ORANYE"], ["#d63a2e", "MERAH"]];
  segs.forEach(([col, label], i) => {
    const x0 = 70 + i * 292, on = Math.max(0, Math.min(1, prog * 3 - i));
    const g = p.g; g.globalAlpha = 0.25 + 0.75 * on;
    p.poly(rrect(x0, 84, x0 + 252, 208, 30), col, 10);
    g.globalAlpha = 1;
    if (on > 0.5) wordChip(p, x0 + 126, 282, label, INK, 40);
  });
};

// ---------------- explanation + prop cards (Mpemba: the freezing kitchen) ----------------
/** the INTI panel, cold side (1000 x 620): a see-through ice tray whose water is STILL LIQUID —
 *  its surface tilts and sloshes while the blue molecules inside drift SLOWLY, barely stirring.
 *  `phase` is seconds; cast.ts quantizes the pool key so the drift animates at ~15 steps/s.
 *  The warm twin (part 3) reuses the same system with fast-spinning orange-red dots. */
export const fxMoleculesCold = (p: Pen, phase: number) => {
  skyChip(p, 1000, 620, "#d9edfb");
  const g = p.g;
  // the tray, seen through its glass front: outer wall, cube dividers, water body
  const X0 = 130, X1 = 870, Y0 = 150, Y1 = 500;
  p.poly(rrect(X0, Y0, X1, Y1, 26), "rgba(190,225,250,0.5)", 10);
  const tilt = Math.sin(phase * 1.7) * 16, wave = Math.sin(phase * 2.6) * 6;
  const surfY = (x: number) => 218 + ((x - X0) / (X1 - X0) - 0.5) * tilt + Math.sin((x - X0) / 90 + phase * 2.2) * wave * 0.4;
  const pts: P2[] = [];
  for (let x = X0 + 14; x <= X1 - 14; x += 14) pts.push([x, surfY(x)]);
  p.poly([...pts, [X1 - 14, Y1 - 14], [X0 + 14, Y1 - 14]], "rgba(84,158,224,0.55)", 0);
  p.stroke(pts, 9, "#bfe2fb");
  for (const dx of [0.25, 0.5, 0.75]) { // cube dividers under the surface
    const x = X0 + (X1 - X0) * dx;
    p.stroke([[x, surfY(x) + 8], [x, Y1 - 14]], 7, "rgba(70,120,170,0.5)");
  }
  // blue molecules: SLOW drift on tiny orbits — the visual opposite of the warm side's spin
  for (let i = 0; i < 26; i++) {
    const bx = X0 + 60 + j01(i, 21) * (X1 - X0 - 120), by = 268 + j01(i, 33) * 190;
    const sp = 0.22 + j01(i, 45) * 0.3, rr = 5 + j01(i, 51) * 9;
    const x = bx + Math.cos(phase * sp + i * 1.7) * rr, y = by + Math.sin(phase * sp * 0.8 + i * 2.3) * rr * 0.6;
    if (y < surfY(x) + 16) continue;
    p.ell(x, y, 15 + j01(i, 61) * 6, 15 + j01(i, 61) * 6, "#fdfaf0", 5);
    p.dot(x, y, 5.5, "#2f6fd0");
  }
  // two lazy bubbles rising through the still-liquid water
  for (const [bx, sp, ph] of [[330, 0.05, 0], [640, 0.038, 0.5]] as const) {
    const u = (phase * sp + ph) % 1, y = (Y1 - 40) - u * 190;
    p.ell(bx + Math.sin(phase * 1.3 + ph * 9) * 5, y, 7, 7, "rgba(230,246,255,0.85)", 3);
  }
  void g;
};

/** a held/carried ice tray, front view (560 x 340): rim, cube dividers, and a water surface
 *  that tilts with `slosh` (-1..1). kind picks the colour story: warm orange-red / cold blue. */
export const fxTrayCard = (p: Pen, kind: "warm" | "cold" | "frozen", slosh: number) => {
  const rim = kind === "cold" ? "#2f6fb5" : "#d8542e";
  const water = kind === "warm" ? "#f58a3c" : kind === "cold" ? "#4aa3e8" : "#dceefb";
  p.poly(rrect(30, 90, 530, 260, 22), "#eef3f6", 12);
  p.poly(rrect(52, 112, 508, 238, 14), "#dde7ee", 6);
  const tilt = slosh * (kind === "frozen" ? 2 : 26);
  const pts: P2[] = [];
  for (let x = 66; x <= 494; x += 12) pts.push([x, 158 + ((x - 66) / 428 - 0.5) * tilt + (kind === "frozen" ? 0 : Math.sin(x / 46 + slosh * 5) * 4)]);
  p.poly([...pts, [494, 226], [66, 226]], water, 0);
  p.stroke(pts, 7, "#ffffff");
  if (kind === "frozen") { // frost sparkles on the solid surface — it does NOT slosh
    for (let i = 0; i < 7; i++) {
      const sx = 100 + j01(i, 91) * 360, sy = 176 + j01(i, 97) * 34;
      p.ell(sx, sy, 5, 5, "rgba(255,255,255,0.95)", 0);
      p.dot(sx, sy, 2, "#9fd0f5");
    }
  }
  for (const dx of [0.25, 0.5, 0.75]) {
    const x = 52 + 456 * dx;
    p.stroke([[x, 120], [x, 232]], 8, rim);
  }
  p.poly(rrect(30, 90, 530, 260, 22), null, 12);
  p.poly(rrect(18, 74, 542, 104, 14), rim, 8);
};

/** a pouring stream (300 x 300): a thin arcing jet from top-left into a ripple at the bottom;
 *  `wob` wobbles the arc so the stream feels alive across quantized keys */
export const fxPour = (p: Pen, wob: number) => {
  const pts: P2[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    pts.push([52 + 96 * u + Math.sin(u * 5 + wob) * 3, 26 + 196 * u * u + 30 * u]);
  }
  p.line(pts, "#bfe2fb", 13);
  p.ell(196, 252, 52 + 8 * Math.sin(wob * 1.7), 13, "rgba(140,200,245,0.8)", 5);
  p.ell(196, 252, 26, 7, "rgba(230,246,255,0.9)", 4);
  for (let i = 0; i < 4; i++) {
    const a = 2.4 + i * 0.5, d = 26 + 8 * Math.sin(wob * 2 + i);
    p.dot(196 + Math.cos(a) * d, 238 + Math.sin(a) * d * 0.4, 5, "#bfe2fb");
  }
};

/** fxPour mirrored: the stream arcs from top-RIGHT down to the ripple (jug/kettle on the right) */
export const fxPourM = (p: Pen, wob: number) => {
  const pts: P2[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    pts.push([248 - 96 * u + Math.sin(u * 5 + wob) * 3, 26 + 196 * u * u + 30 * u]);
  }
  p.line(pts, "#bfe2fb", 13);
  p.ell(104, 252, 52 + 8 * Math.sin(wob * 1.7), 13, "rgba(140,200,245,0.8)", 5);
  p.ell(104, 252, 26, 7, "rgba(230,246,255,0.9)", 4);
  for (let i = 0; i < 4; i++) {
    const a = 2.4 + i * 0.5, d = 26 + 8 * Math.sin(wob * 2 + i);
    p.dot(104 - Math.cos(a) * d, 238 + Math.sin(a) * d * 0.4, 5, "#bfe2fb");
  }
};

/** the WARM side of the INTI system + the ghost (x-ray) view into the closed freezer:
 *  Bagas's warm tray cross-section while nobody watches it. Orange molecules orbit FAST
 *  (speed dies as `iceK` -> 1), evaporation wisps (E1) rise with strength `wispK`, and the
 *  E2 ice line creeps across the surface until the whole top is pale and still. */
export const fxGhostWarm = (p: Pen, phase: number, iceK: number, wispK: number) => {
  skyChip(p, 1000, 620, "#dcebf7");
  const X0 = 130, X1 = 870, Y0 = 170, Y1 = 500;
  // E1 wisps rising off the warm water (drawn first, behind the tray's top rim)
  if (wispK > 0.03) {
    for (let i = 0; i < 3; i++) {
      const bx = 300 + i * 190, sw = Math.sin(phase * 1.6 + i * 2.2) * 16;
      const pts: P2[] = [];
      for (let s = 0; s <= 8; s++) {
        const u = s / 8;
        pts.push([bx + Math.sin(u * 5 + phase * 2 + i) * 12 + sw * u, Y0 - 4 - u * 96]);
      }
      p.line(pts, `rgba(255,255,255,${0.75 * wispK})`, 8);
      p.ell(bx + sw, Y0 - 108, 20, 13, `rgba(255,255,255,${0.4 * wispK})`, 0);
    }
  }
  p.poly(rrect(X0, Y0, X1, Y1, 26), "rgba(190,225,250,0.5)", 10);
  const surfY = (x: number) => 238 + Math.sin((x - X0) / 110 + phase * 1.4) * 3 * (1 - iceK);
  const pts: P2[] = [];
  for (let x = X0 + 14; x <= X1 - 14; x += 14) pts.push([x, surfY(x)]);
  p.poly([...pts, [X1 - 14, Y1 - 14], [X0 + 14, Y1 - 14]], "rgba(245,138,60,0.7)", 0);
  p.stroke(pts, 9, "#ffd9a8");
  for (const dx of [0.25, 0.5, 0.75]) {
    const x = X0 + (X1 - X0) * dx;
    p.stroke([[x, surfY(x) + 8], [x, Y1 - 14]], 7, "rgba(170,110,60,0.5)");
  }
  // warm molecules: FAST orbits that die away as the ice takes over
  const spMul = (1 - iceK) * (1 - iceK);
  for (let i = 0; i < 22; i++) {
    const bx = X0 + 60 + j01(i, 23) * (X1 - X0 - 120), by = 288 + j01(i, 37) * 180;
    const sp = (2.2 + j01(i, 47) * 1.8) * spMul, rr = (9 + j01(i, 53) * 15) * (1 - iceK * 0.45);
    const x = bx + Math.cos(phase * sp + i * 1.9) * rr, y = by + Math.sin(phase * sp * 0.85 + i * 2.6) * rr * 0.62;
    if (y < surfY(x) + 16) continue;
    p.ell(x, y, 15 + j01(i, 67) * 6, 15 + j01(i, 67) * 6, "#fdfaf0", 5);
    p.dot(x, y, 5.5, iceK > 0.6 ? "#7fb2dd" : "#e8541e");
  }
  // E2: the ice line — a jagged pale frost front spreading over the surface and,
  // as iceK -> 1, deepening until the whole body reads as solid ice
  if (iceK > 0.01) {
    const fw = (X1 - X0 - 28) * iceK;
    const depth = 30 + iceK * 85;
    const jag: P2[] = [[X0 + 14, surfY(X0 + 14) - 4]];
    for (let x = X0 + 14; x <= X0 + 14 + fw; x += 26) jag.push([x, surfY(x) - 4 + depth + (j01(x, 71) - 0.5) * 14]);
    jag.push([X0 + 14 + fw, surfY(X0 + 14 + fw) - 4]);
    p.poly(jag, "rgba(233,246,253,0.97)", 0);
    p.stroke([[X0 + 14, surfY(X0 + 14) - 4], [X0 + 14 + fw, surfY(X0 + 14 + fw) - 4]], 8, "#ffffff");
    if (iceK > 0.8) { // frozen through: wash the whole body pale, molecules ghosting beneath
      p.poly(rrect(X0 + 14, 246, X1 - 14, Y1 - 14, 12), `rgba(216,238,252,${(iceK - 0.8) * 2.4})`, 0);
    }
    for (let i = 0; i < 9; i++) { // frost sparkles inside the frozen zone (filled, so the ink pass keeps them bright)
      const sx = X0 + 40 + j01(i, 83) * Math.max(10, fw - 60), sy = surfY(sx) + 14 + j01(i, 89) * (depth - 16);
      p.ell(sx, sy, 5, 5, "rgba(255,255,255,0.95)", 0);
      p.dot(sx, sy, 2, "#9fd0f5");
    }
  }
};

/** the INTI panel, cold side, part 3 (1000 x 620): the SAME see-through tray as fxMoleculesCold,
 *  but the blue molecules now hang almost MOTIONLESS ("diam membisu" — S23) while a thermometer
 *  mounted in the panel plunges past zero (`temp`, degrees C) and the water STILL does not freeze:
 *  the surface keeps its gentle liquid slosh and there is no ice anywhere (S24, supercooling). */
export const fxSupercool = (p: Pen, phase: number, temp: number) => {
  skyChip(p, 1000, 620, "#d9edfb");
  const g = p.g;
  // the tray, seen through its glass front — narrowed to make room for the thermometer
  const X0 = 110, X1 = 790, Y0 = 150, Y1 = 500;
  p.poly(rrect(X0, Y0, X1, Y1, 26), "rgba(190,225,250,0.5)", 10);
  const tilt = Math.sin(phase * 1.4) * 10, wave = Math.sin(phase * 2.1) * 4;
  const surfY = (x: number) => 218 + ((x - X0) / (X1 - X0) - 0.5) * tilt + Math.sin((x - X0) / 90 + phase * 1.8) * wave * 0.4;
  const pts: P2[] = [];
  for (let x = X0 + 14; x <= X1 - 14; x += 14) pts.push([x, surfY(x)]);
  p.poly([...pts, [X1 - 14, Y1 - 14], [X0 + 14, Y1 - 14]], "rgba(84,158,224,0.55)", 0);
  p.stroke(pts, 9, "#bfe2fb");
  for (const dx of [0.25, 0.5, 0.75]) {
    const x = X0 + (X1 - X0) * dx;
    p.stroke([[x, surfY(x) + 8], [x, Y1 - 14]], 7, "rgba(70,120,170,0.5)");
  }
  // blue molecules: the drift of fxMoleculesCold slowed to a bare tremble — they refuse to start
  for (let i = 0; i < 24; i++) {
    const bx = X0 + 55 + j01(i, 21) * (X1 - X0 - 110), by = 268 + j01(i, 33) * 190;
    const sp = (0.22 + j01(i, 45) * 0.3) * 0.3, rr = (5 + j01(i, 51) * 9) * 0.5;
    const x = bx + Math.cos(phase * sp + i * 1.7) * rr, y = by + Math.sin(phase * sp * 0.8 + i * 2.3) * rr * 0.6;
    if (y < surfY(x) + 16) continue;
    p.ell(x, y, 15 + j01(i, 61) * 6, 15 + j01(i, 61) * 6, "#fdfaf0", 5);
    p.dot(x, y, 5.5, "#2f6fd0");
  }
  // the thermometer: glass tube, scale +4 / 0 / -4, red zero line; the mercury falls past zero
  // while the water beside it stays liquid. levelY maps +4 -> 180, 0 -> 300, -4 -> 420.
  const levelY = 300 - temp * 30;
  p.poly(rrect(845, 105, 915, 522, 30), "rgba(253,250,240,0.92)", 8);
  for (const [ty, lab, zero] of [[180, "+4", false], [300, "0", true], [420, "-4", false]] as const) {
    p.line([[852, ty], [zero ? 908 : 884, ty]], zero ? "#d63a2e" : "rgba(36,23,38,0.55)", zero ? 9 : 6);
    g.font = "700 34px Georgia, 'Times New Roman', serif";
    g.textAlign = "left"; g.textBaseline = "middle";
    g.fillStyle = zero ? "#d63a2e" : "rgba(36,23,38,0.7)";
    g.fillText(lab, 922, ty + 2);
  }
  p.poly(rrect(868, levelY, 892, 466, 9), "#d63a2e", 0);
  p.ell(880, 478, 27, 27, "#fdfaf0", 6);
  p.dot(880, 478, 17, "#d63a2e");
};

/** the E3 diagram label (1000 x 300): a parchment banner naming the effect — "EFEK MPEMBA"
 *  revealed left-to-right as `drawK` goes 0 -> 1, with a gold rule underlining it and the two
 *  molecule colours (warm orange / cold blue) as end dots. A diagram label, not a subtitle. */
export const fxMpembaLabel = (p: Pen, drawK: number) => {
  const g = p.g;
  p.poly(rrect(16, 58, 984, 242, 30), "#f6ecd2", 10);
  p.ell(66, 150, 15, 15, "#fdfaf0", 5);
  p.dot(66, 150, 8, "#e8541e");
  p.ell(934, 150, 15, 15, "#fdfaf0", 5);
  p.dot(934, 150, 8, "#2f6fd0");
  g.save();
  g.beginPath(); g.rect(40, 58, Math.max(0, drawK) * 920, 184); g.clip();
  g.font = "700 104px Georgia, 'Times New Roman', serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = INK; g.fillText("EFEK MPEMBA", 500, 156);
  g.restore();
  if (drawK > 0.02) p.line([[290, 212], [290 + drawK * 420, 212]], "#c9a227", 7);
};

/** an open book, front view (300 x 300): brown cover, two cream pages, print squiggles */
export const fxBook = (p: Pen) => {
  p.poly(rrect(28, 66, 272, 244, 16), "#7a4a26", 8);
  p.poly([[44, 84], [146, 72], [146, 226], [44, 238]], "#f7ecd2", 4);
  p.poly([[254, 84], [152, 72], [152, 226], [254, 238]], "#f7ecd2", 4);
  p.line([[149, 72], [149, 226]], "rgba(122,74,38,0.65)", 5);
  for (let r = 0; r < 5; r++) {
    const y = 104 + r * 24;
    p.line([[58, y], [132, y - 3]], "rgba(90,70,50,0.55)", 4);
    p.line([[166, y - 3], [240, y]], "rgba(90,70,50,0.55)", 4);
  }
};
