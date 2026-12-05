// The Bagian-2 cast — design LOCKED at Bagian 1 v2 (Falken 5 Des 2026, DESAIN-NANI.md):
// Nani Wartabone wears the black peci with gold thread, clean white shirt, RED diagonal
// chest sash and gold buttons, drawn 6% larger (NANI_SCALE) and raked by a warm hero key
// light (sets.ts heroSpots); the colour probe tracks his red sash. Kusno (green), Suwawa
// farmers, copra porters, Dutch officials (kit riflemen) and the twelve committee members
// stay plain so the contrast works.
// v2 CHOREOGRAPHY RULE: every relocation is ORIGIN -> DESTINATION -> ACTION tied to the
// sentence being spoken; a character the narration does not move STAYS PUT with micro-life
// only (blinks, gaze, expression swaps on sentence boundaries). Nobody paces.
// Ambient life (Qfact): kitchen smoke over Suwawa.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, fxShadow, fxContact, fxPuff, fxBlob,
  Outfit, Expr, FrontOpts, SideOpts, townsfolk, soldier,
} from "./toon";
import { FPS, SHOTS, shotById, smooth, clamp01 } from "./story";
import { floorY } from "./build";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool (kit, unchanged) ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216;
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
const ROOTS = new Set<THREE.Object3D>();

export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;

const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// blinks / expression swaps land on SENTENCE boundaries — BAGIAN 2 LOCAL times
// (local = master take-2 time - 26.4333): S9 0.01, S10 3.57, S11 6.67, S12 9.43,
// S13 12.31, S14 16.27, S15 20.07, S16 23.23.
const LEAD = 2 / FPS;
const LID = [0.5, 1, 1, 0.5];
const SWAPS: Record<number, number[]> = {
  7: [0.01], 8: [3.57], 9: [6.67], 10: [9.43], 11: [12.31], 12: [16.27], 13: [20.07], 14: [23.23],
};
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13));
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};

const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h;
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

export type Stage = { places: Place[]; fx: FxPlace[] };
type Leg = { t0: number; t1: number; x0: number; z0: number; x1: number; z1: number };
type StopPose = { expr: Expr; look: number; wave?: number };
const travelAt = (legs: Leg[], t: number) => {
  let x = legs[0].x0, z = legs[0].z0, cum = 0;
  for (const L of legs) {
    const len = Math.hypot(L.x1 - L.x0, L.z1 - L.z0);
    if (t < L.t0) break;
    if (t <= L.t1) {
      const u = smooth((t - L.t0) / Math.max(0.01, L.t1 - L.t0));
      return { x: L.x0 + (L.x1 - L.x0) * u, z: L.z0 + (L.z1 - L.z0) * u, moving: true, dx: (L.x1 - L.x0) / (len || 1), dz: (L.z1 - L.z0) / (len || 1), dist: cum + len * u };
    }
    x = L.x1; z = L.z1; cum += len;
  }
  return { x, z, moving: false, dx: 0, dz: 0, dist: cum };
};
const walker = (out: Stage, cam: CamInfo, id: number, who: Who, i: number, scale: number, legs: Leg[], t: number,
  walkExpr: Expr, stopFor: (t: number) => StopPose) => {
  const tr = travelAt(legs, t), y = floorY(tr.x, tr.z), blink = lidAt(t, i, SWAPS[id] ?? []);
  if (tr.moving) {
    const view = viewOf(cam, tr.x, tr.z, tr.dx, tr.dz);
    const phase = (tr.dist / (1.35 * scale)) % 1;
    out.places.push(person(cam, who, tr.x, y, tr.z, view,
      { mode: "stroll", phase, expr: walkExpr, blink, look: 0 },
      { mode: "march", phase, expr: walkExpr, blink, stomp: 0.55, stride: 0.8 * view.fs }, scale));
  } else {
    const sp = stopFor(t);
    out.places.push(person(cam, who, tr.x, y, tr.z, { side: false, mirror: false },
      { mode: "stand", expr: sp.expr, blink, look: sp.look, ...(sp.wave !== undefined ? { wave: sp.wave } : {}) }, {}, scale));
  }
  blob(out, tr.x, y, tr.z, scale);
  return tr;
};
const stander = (out: Stage, cam: CamInfo, id: number, who: Who, i: number, x: number, y: number, z: number, expr: Expr, look = 0, scale = 1, wave?: number) => {
  out.places.push(person(cam, who, x, y, z, { side: false, mirror: false },
    { mode: "stand", expr, blink: lidAt(performance0(), i, SWAPS[id] ?? []), look, ...(wave !== undefined ? { wave } : {}) }, {}, scale));
  blob(out, x, y > -0.1 ? y : 0, z, scale);
};
// (stander needs the current time; kept simple via a module clock)
let NOW_T = 0;
const performance0 = () => NOW_T;

// ---------------- people ----------------
const NANI: Who = { i: 700, o: { jacket: "#f2ecdd", pants: "#2e3440", boots: "#4a3426", hat: "peci", dsash: "#c8102e", buttons: "#c9a24e", hair: "#241a12", skin: "#eec39a" }, okey: "nani" };
const NANI_SCALE = 1.06; // drawn larger than every villager: instant hero read (DESAIN-NANI.md)
const KUSNO: Who = { i: 720, o: { jacket: "#2f7a3e", pants: "#37404f", boots: "#3a2c1c", hat: "hair", hair: "#241a12", skin: "#e8b98a" }, okey: "kusno" };
const farmer = (v: number): Who => ({ i: 740 + v * 7, o: { ...townsfolk(v + 2), hat: "cap", cap: "#8a6a34" }, okey: "farmer" + v });
const porter = (v: number): Who => ({ i: 800 + v * 7, o: townsfolk(v + 4), okey: "porter" + v });
const patrol = (v: number): Who => ({ i: 860 + v * 7, o: soldier(v), okey: "patrol" + v });
const member = (v: number): Who => ({ i: 920 + v * 7, o: townsfolk(v + 1), okey: "member" + v });

const smoke = (out: Stage, x: number, y: number, z: number, t: number) => {
  for (let i = 0; i < 3; i++) {
    const cyc = (t * 0.32 + i / 3) % 1;
    out.fx.push({ key: `smoke${q(cyc, 12)}-${i}`, cw: 300, ch: 300, draw: (p) => fxPuff(p, cyc),
      x: x + Math.sin(t * 0.9 + i * 2.1) * 0.14 + cyc * 0.5, y: y + cyc * 1.1, z, w: 0.55, h: 0.55, soft: true });
  }
};
const sackFx = (out: Stage, x: number, y: number, z: number) => {
  out.fx.push({ key: "sack", cw: 200, ch: 200, draw: (p) => fxBlob(p, "#c8a878"), x, y, z, w: 0.62, h: 0.62, soft: false });
};


// ================= BAGIAN 2 staging (S9-S16, LOCAL time) =================
import { Pen as PenT } from "./toon";

// ---- custom FX draws for Bagian 2 ----
// stacked hands on the committee table (Bid 7): hand n appears as `steps` grows 0..9 —
// one claim, one process completed on screen (hands arrive one by one and PILE UP).
const HAND_SKINS = ["#eec39a", "#e8b98a", "#d9a06b", "#c98d54", "#e2af7d"];
const HAND_SLEEVES = ["#b03024", "#2f7a3e", "#31517d", "#8a6a34", "#5d4a7a", "#7a4a30", "#2e6f6a", "#96502a", "#4a5d23"];
const fxHands = (p: PenT, steps: number) => {
  const cx = 200, cy = 168;
  for (let i = 0; i < steps; i++) {
    const ang = ((-90 + i * 47 + (i % 3) * 13) * Math.PI) / 180; // direction the hand reaches FROM
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const px = cx + dx * 34, py = cy + dy * 26 - i * 7; // palm centre, piling upward
    const skin = HAND_SKINS[i % HAND_SKINS.length], sleeve = HAND_SLEEVES[i % HAND_SLEEVES.length];
    // sleeve wedge + white cuff behind the palm
    const bx = cx + dx * 108, by = cy + dy * 82 - i * 7;
    p.poly([[bx - dy * 30, by + dx * 30], [bx + dy * 30, by - dx * 30], [px + dx * 26 - dy * 17, py + dy * 26 + dx * 17], [px + dx * 26 + dy * 17, py + dy * 26 - dx * 17]], sleeve, 5);
    p.poly([[px + dx * 30 - dy * 15, py + dy * 30 + dx * 15], [px + dx * 30 + dy * 15, py + dy * 30 - dx * 15], [px + dx * 14 - dy * 13, py + dy * 14 + dx * 13], [px + dx * 14 + dy * 13, py + dy * 14 - dx * 13]], "#f2ead8", 4);
    // palm
    p.ell(px, py, 27, 20, skin, 5);
    // four fingers fanned toward the centre + thumb
    for (let fg = 0; fg < 4; fg++) {
      const fa = ang + Math.PI + (fg - 1.5) * 0.30;
      p.ell(px + Math.cos(fa) * 25, py + Math.sin(fa) * 19, 6.5, 11, skin, 4);
    }
    const ta = ang + Math.PI + 0.95;
    p.ell(px + Math.cos(ta) * 22, py + Math.sin(ta) * 15, 6, 10, skin, 4);
  }
};
// cartoon flame tongue (Bid 10/11): layered teardrops with a phase wobble + rising embers.
const fxFlame = (p: PenT, ph: number) => {
  const layers: [number, string][] = [[1, "#e8641e"], [0.74, "#f59a2e"], [0.48, "#ffd94a"], [0.24, "#fff3c4"]];
  for (const [s, col] of layers) {
    const wob = Math.sin(ph * Math.PI * 2 + s * 5.0) * 9 * s;
    const tipX = 120 + wob, tipY = 292 - 252 * s, baseY = 294, hw = 44 * s;
    const prof = (u: number) => hw * Math.pow(Math.sin(Math.PI * (0.16 + 0.84 * u)), 1.15) * (1 - 0.82 * u * u);
    const pts: [number, number][] = [];
    for (let i = 0; i <= 6; i++) { const u = i / 6; pts.push([120 - prof(u) + (tipX - 120) * u * u, baseY + (tipY - baseY) * u]); }
    for (let i = 6; i >= 0; i--) { const u = i / 6; pts.push([120 + prof(u) + (tipX - 120) * u * u, baseY + (tipY - baseY) * u]); }
    p.poly(pts, col, 0);
  }
  for (let i = 0; i < 5; i++) {
    const u = (ph + i * 0.23) % 1;
    p.dot(120 + Math.sin(i * 12.9 + ph * 9) * 30 * u, 280 - u * 190, 5 - u * 2.5, "#ffca7a");
  }
};
// dark smoke puff (burning harbour): warm grey-brown, grows and thins as cyc rises.
const fxSmokeDark = (p: PenT, cyc: number) => {
  for (let i = 0; i < 5; i++) {
    const a = (150 + i * 58) * Math.PI / 180, d = 34 + 62 * cyc, r = (36 + 18 * (i % 2)) * (0.7 + 0.7 * cyc);
    p.ell(150 + d * Math.cos(a), 175 + d * 0.42 * Math.sin(a) - cyc * 26, r, r * 0.78, `rgba(72,60,52,${(0.62 - cyc * 0.3).toFixed(3)})`, 0);
  }
};
// a suitcase carried in hand (Bid 9).
const fxCase = (p: PenT) => {
  p.poly([[28, 52], [172, 52], [172, 138], [28, 138]], "#6a4a2e", 6);
  p.arc(100, 52, 26, 20, 180, 360, 7, "#4a3421");
  p.line([[64, 54], [64, 136]], "#4a3421", 6, false);
  p.line([[136, 54], [136, 136]], "#4a3421", 6, false);
  p.line([[30, 82], [170, 82]], "#7d5a38", 4, false);
};
const caseFx = (out: Stage, x: number, y: number, z: number) => {
  out.fx.push({ key: "case", cw: 200, ch: 160, draw: (p) => fxCase(p), x, y, z, w: 0.52, h: 0.42, soft: false });
};
// distant birds (ambient life, Falken 5 Des 18:55): two arcs flapping, drifting slowly.
const fxBird = (p: PenT, ph: number) => {
  const fl = Math.sin(ph * Math.PI * 2) * 11;
  p.line([[26, 74], [66, 52 + fl], [100, 64]], "rgba(43,38,32,0.85)", 7, false);
  p.line([[100, 64], [134, 52 - fl], [174, 74]], "rgba(43,38,32,0.85)", 7, false);
};
const birdsFx = (out: Stage, t: number, bx: number, by: number, bz: number) => {
  for (let i = 0; i < 3; i++) {
    const ph = q((t * 0.9 + i * 0.37) % 1, 8);
    const x = bx + ((t * 0.5 + i * 3.1) % 13) - 6.5;
    const y = by + Math.sin(t * 0.7 + i * 2.1) * 0.35 + i * 0.4;
    out.fx.push({ key: `bird${ph}-${i}`, cw: 200, ch: 120, draw: (p) => fxBird(p, ph), x, y, z: bz - i * 1.3, w: 0.85, h: 0.5, soft: false });
  }
};
const flameFx = (out: Stage, x: number, y: number, z: number, w: number, h: number, t: number, seed: number) => {
  const ph = q((t * 1.7 + seed) % 1, 10);
  out.fx.push({ key: `flame${ph}-${seed}`, cw: 240, ch: 300, draw: (p) => fxFlame(p, ph), x, y, z, w, h, soft: false });
};
const darkSmoke = (out: Stage, x: number, y: number, z: number, t: number, big = 1) => {
  for (let i = 0; i < 4; i++) {
    const cyc = (t * 0.20 + i / 4) % 1;
    out.fx.push({ key: `dsmoke${q(cyc, 12)}-${i}-${big}`, cw: 300, ch: 300, draw: (p) => fxSmokeDark(p, cyc),
      x: x + cyc * 1.5 * big, y: y + cyc * 3.1 * big, z, w: (0.9 + cyc * 1.9) * big, h: (0.9 + cyc * 1.9) * big, soft: true });
  }
};
// the harbour fire, shared by Bid 10 (it ignites) and Bid 11 (seen from the dome):
// warehouse bay + roof and the Kalio's deck, growth 0..1.
const harbourFire = (out: Stage, t: number, growth: number) => {
  const g = clamp01(growth);
  if (g <= 0) return;
  flameFx(out, 2.9, 1.35 + 1.5 * g, -5.75, 2.7 * (0.4 + 0.6 * g), 3.6 * (0.35 + 0.65 * g), t, 0.13);
  flameFx(out, 5.6, 5.3 + 1.1 * g, -8.0, 2.3 * (0.4 + 0.6 * g), 3.1 * (0.35 + 0.65 * g), t, 0.47);
  const g2 = clamp01(g * 1.25 - 0.25);
  if (g2 > 0) {
    flameFx(out, 8.6, 5.3 + 1.0 * g2, -8.3, 1.8 * (0.4 + 0.6 * g2), 2.5 * (0.35 + 0.65 * g2), t, 0.71);
    flameFx(out, 8.5, 1.8 + 1.2 * g2, -3.2, 2.1 * (0.4 + 0.6 * g2), 2.9 * (0.35 + 0.65 * g2), t, 0.29);
  }
  darkSmoke(out, 5.4, 7.6, -8.0, t, 1);
  darkSmoke(out, 8.3, 4.6, -3.2, t + 0.37, 0.85);
};

// Bid 7 (S9): the twelve lean in around Kusno's table; the hands stack up one by one in the
// middle — the vow made visible. Nani presides standing behind the table.
const shotTangan = (cam: CamInfo, t: number, out: Stage, id: number) => {
  for (let i = 0; i < 12; i++) {
    if (i === 6) continue; // the north seat: Nani stands there, behind the table
    const a = (i / 12) * Math.PI * 2, sx = Math.sin(a) * 1.9, sz = -1.2 + Math.cos(a) * 1.9;
    const who = i === 3 ? KUSNO : member(i);
    const wave = (i === 2 || i === 9) && t > 1.5 ? 0.5 : undefined;
    out.places.push(person(cam, who, sx, -0.55, sz, { side: false, mirror: false },
      { mode: "stand", expr: i === 3 ? "grin" : "stern", blink: lidAt(t, 920 + i * 7, SWAPS[id] ?? []), look: i % 3 - 1, ...(wave !== undefined ? { wave } : {}) }, {}, 0.96));
    blob(out, sx, 0, sz, 0.96);
  }
  stander(out, cam, id, NANI, 700, 0, 0, -2.62, "stern", 0, NANI_SCALE);
  const steps = t < 0.45 ? 0 : Math.min(9, Math.floor((t - 0.45) / 0.30) + 1);
  if (steps > 0) out.fx.push({ key: `hands${steps}`, cw: 400, ch: 300, draw: (p) => fxHands(p, steps), x: 0, y: 0.86, z: -1.2, w: 1.12, h: 0.84, soft: false });
};
// Bid 8 (S10): a young messenger RUNS in with the news; Nani rises and strides out.
const shotUtusan = (cam: CamInfo, t: number, out: Stage, id: number) => {
  walker(out, cam, id, farmer(5), 775, 0.92, [
    { t0: 3.57, t1: 4.70, x0: -0.6, z0: -12.5, x1: 2.6, z1: -3.2 },
    { t0: 4.70, t1: 5.90, x0: 2.6, z0: -3.2, x1: -1.15, z1: -1.45 },
  ], t, "nervous", () => ({ expr: "nervous", look: 1, wave: 0.7 }));
  walker(out, cam, id, NANI, 700, NANI_SCALE, [
    { t0: 6.00, t1: 6.63, x0: -1.35, z0: -2.15, x1: 0.7, z1: -0.3 },
  ], t, "stern", () => ({ expr: "stern", look: 1 }));
  walker(out, cam, id, KUSNO, 720, 1, [
    { t0: 6.12, t1: 6.63, x0: -0.15, z0: -1.95, x1: 1.25, z1: -0.75 },
  ], t, "stern", () => ({ expr: "stern", look: -1 }));
  walker(out, cam, id, farmer(0), 740, 0.94, [
    { t0: 3.7, t1: 5.2, x0: 5.2, z0: -2.0, x1: 6.4, z1: -2.5 },
    { t0: 5.5, t1: 6.6, x0: 6.4, z0: -2.5, x1: 5.4, z1: -3.1 },
  ], t, "neutral", () => ({ expr: "neutral", look: -1, wave: 0.5 }));
  smoke(out, -2.8, 4.6, -4.8, t);
};
// Bid 9 (S11): Dutch officials evacuate — every trip is ORIGIN -> DESTINATION -> ACTION
// (v2 rule, no pacing): two men shuttle suitcases office door -> lorry bed and back for
// more (the shuttle IS the evacuation the sentence describes); the third carries one
// crate office -> lorry, then STAYS at the bed stacking and strapping the load.
const shotPanik = (cam: CamInfo, t: number, out: Stage, id: number) => {
  const a = walker(out, cam, id, patrol(0), 860, 1, [
    { t0: 6.75, t1: 7.95, x0: 0.3, z0: -5.5, x1: 4.3, z1: -1.9 },
    { t0: 8.15, t1: 9.35, x0: 4.3, z0: -1.9, x1: 0.5, z1: -5.4 },
  ], t, "nervous", () => ({ expr: "nervous", look: 1 }));
  if (t < 8.0) caseFx(out, a.x + 0.3, 0.82, a.z + 0.26);
  const b = walker(out, cam, id, patrol(1), 867, 1, [
    { t0: 7.05, t1: 8.25, x0: 0.6, z0: -5.2, x1: 4.5, z1: -2.3 },
    { t0: 8.45, t1: 9.43, x0: 4.5, z0: -2.3, x1: 1.2, z1: -5.0 },
  ], t, "nervous", () => ({ expr: "nervous", look: -1 }));
  if (t < 8.3) caseFx(out, b.x + 0.3, 0.82, b.z + 0.26);
  const c = walker(out, cam, id, patrol(2), 874, 1, [
    { t0: 6.80, t1: 8.15, x0: 0.95, z0: -5.35, x1: 4.85, z1: -2.65 },
  ], t, "nervous", (tt) => tt < 8.15 ? { expr: "nervous", look: 1 } : { expr: "nervous", look: 1, wave: 0.45 });
  if (t < 8.2) caseFx(out, c.x + 0.3, 0.82, c.z + 0.26);
};
// Bid 10 (S12): the scorched-earth fire — flames take the warehouse and the Kalio while the
// porters watch from a distance, one backing away.
const shotBakar = (cam: CamInfo, t: number, out: Stage, id: number) => {
  harbourFire(out, t, (t - 9.5) / 1.7);
  stander(out, cam, id, porter(0), 800, -3.6, 0, -1.2, "nervous", 1);
  stander(out, cam, id, porter(1), 807, -4.5, 0, -2.3, "shock", 1);
  stander(out, cam, id, porter(2), 814, -2.7, 0, -2.9, "nervous", 1, 0.97, 0.5);
  walker(out, cam, id, farmer(1), 747, 0.95, [
    { t0: 9.60, t1: 11.40, x0: -1.8, z0: -3.4, x1: -4.7, z1: -0.5 },
  ], t, "nervous", () => ({ expr: "nervous", look: 1 }));
};
// Bid 11 (S13): from the grass dome — Nani watches the smoke rise ("Inilah saatnya"), then
// turns and strides down toward home. The fire burns on below, unattended.
const shotBukit = (cam: CamInfo, t: number, out: Stage, id: number) => {
  harbourFire(out, t, 1);
  birdsFx(out, t, 2.0, 7.6, -9.0);
  walker(out, cam, id, NANI, 700, NANI_SCALE, [
    { t0: 14.90, t1: 16.27, x0: -6.5, z0: 0.5, x1: -9.1, z1: -2.1 },
  ], t, "stern", () => ({ expr: "stern", look: 1 }));
  stander(out, cam, id, KUSNO, 720, -4.2, floorY(-4.2, -1.4), -1.4, "stern", -1, 0.98);
};
// Bid 12 (S14 + napas): dawn — the column marches out of Suwawa toward the town, Nani at its
// head; neighbours watch from their doors. The camera travels with them.
const shotArak = (cam: CamInfo, t: number, out: Stage, id: number) => {
  birdsFx(out, t, -4.0, 6.8, -7.0);
  const column: { who: Who; i: number; x: number; back: number; sc: number; expr: Expr }[] = [
    { who: NANI, i: 700, x: -5.35, back: 0, sc: NANI_SCALE, expr: "stern" },
    { who: KUSNO, i: 720, x: -5.75, back: 1.2, sc: 0.99, expr: "stern" },
    { who: member(0), i: 920, x: -5.1, back: 2.4, sc: 0.98, expr: "stern" },
    { who: member(1), i: 927, x: -5.65, back: 3.6, sc: 0.97, expr: "neutral" },
    { who: member(2), i: 934, x: -5.15, back: 4.8, sc: 0.98, expr: "neutral" },
    { who: farmer(0), i: 740, x: -5.6, back: 6.0, sc: 0.96, expr: "neutral" },
    { who: farmer(1), i: 747, x: -5.1, back: 7.2, sc: 0.96, expr: "neutral" },
    { who: member(3), i: 941, x: -5.55, back: 8.4, sc: 0.97, expr: "stern" },
    { who: farmer(2), i: 754, x: -5.2, back: 9.6, sc: 0.95, expr: "neutral" },
  ];
  for (const c of column) {
    const z0 = -5.6 - c.back;
    walker(out, cam, id, c.who, c.i, c.sc, [
      { t0: 16.27, t1: 20.07, x0: c.x, z0, x1: c.x, z1: z0 + 4.26 },
    ], t, c.expr, () => ({ expr: c.expr, look: 0 }));
  }
  stander(out, cam, id, farmer(4), 768, -3.9, 0, -7.9, "smile", 1, 0.95, 0.6);
  stander(out, cam, id, member(5), 955, -4.3, 0, 0.6, "smile", -1, 0.95, 0.5);
  smoke(out, -2.8, 4.6, -4.8, t);
};
// Bid 13 (S15): nine o'clock — youths at every door; the officials are walked out under escort.
const shotTangkap = (cam: CamInfo, t: number, out: Stage, id: number) => {
  walker(out, cam, id, patrol(0), 860, 1, [
    { t0: 20.35, t1: 22.95, x0: 0.1, z0: -5.5, x1: 0.5, z1: -1.1 },
  ], t, "nervous", () => ({ expr: "nervous", look: 0 }));
  walker(out, cam, id, patrol(1), 867, 1, [
    { t0: 20.35, t1: 22.95, x0: 0.95, z0: -5.8, x1: 1.35, z1: -1.5 },
  ], t, "stern", () => ({ expr: "stern", look: 0 }));
  walker(out, cam, id, patrol(2), 874, 1, [
    { t0: 20.35, t1: 22.95, x0: -0.75, z0: -5.9, x1: -0.4, z1: -1.6 },
  ], t, "nervous", () => ({ expr: "nervous", look: 0 }));
  walker(out, cam, id, member(0), 920, 1, [
    { t0: 20.35, t1: 22.95, x0: -1.35, z0: -5.5, x1: -0.95, z1: -1.2 },
  ], t, "stern", () => ({ expr: "stern", look: 1 }));
  walker(out, cam, id, member(1), 927, 1, [
    { t0: 20.35, t1: 22.95, x0: 1.65, z0: -5.6, x1: 1.95, z1: -1.3 },
  ], t, "stern", () => ({ expr: "stern", look: -1 }));
  walker(out, cam, id, member(2), 934, 1, [
    { t0: 20.07, t1: 21.70, x0: -8.6, z0: -3.9, x1: -1.2, z1: -5.2 },
  ], t, "stern", () => ({ expr: "stern", look: 1 }));
  walker(out, cam, id, member(3), 941, 1, [
    { t0: 20.50, t1: 22.20, x0: 1.0, z0: -5.3, x1: 8.8, z1: -4.4 },
  ], t, "stern", () => ({ expr: "stern", look: -1 }));
  stander(out, cam, id, NANI, 700, 3.4, 0, -0.6, "stern", -1, NANI_SCALE);
  stander(out, cam, id, KUSNO, 720, 4.35, 0, -1.15, "neutral", -1, 0.98);
};
// Bid 14 (S16): the town changes hands — townsfolk cross the street freely in both
// directions, a committee man comes out of the office grinning, neighbours chat and wave.
const shotBebas = (cam: CamInfo, t: number, out: Stage, id: number) => {
  walker(out, cam, id, farmer(0), 740, 1, [
    { t0: 23.23, t1: 26.40, x0: -6.2, z0: -1.5, x1: 3.4, z1: -1.9 },
  ], t, "smile", () => ({ expr: "smile", look: 1 }));
  walker(out, cam, id, farmer(1), 747, 1, [
    { t0: 23.23, t1: 26.40, x0: 4.6, z0: -2.7, x1: -5.2, z1: -2.3 },
  ], t, "neutral", () => ({ expr: "neutral", look: -1 }));
  walker(out, cam, id, porter(1), 807, 0.97, [
    { t0: 23.40, t1: 26.40, x0: -3.4, z0: -3.5, x1: 4.8, z1: -3.1 },
  ], t, "neutral", () => ({ expr: "neutral", look: 1 }));
  walker(out, cam, id, member(4), 948, 1, [
    { t0: 23.50, t1: 25.60, x0: 0.2, z0: -5.5, x1: 2.6, z1: -1.3 },
  ], t, "grin", () => ({ expr: "grin", look: -1, wave: 0.6 }));
  stander(out, cam, id, farmer(3), 761, -3.6, 0, -3.2, "smile", 1);
  stander(out, cam, id, member(5), 955, -2.65, 0, -3.45, "smile", -1, 0.98, t > 24.5 ? 0.4 : undefined);
};

export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  NOW_T = t;
  const s = shotById(id);
  LNAME = s.light;
  findSun(cam, SUN);
  switch (s.crowd) {
    case "tangan": shotTangan(cam, t, out, id); break;
    case "utusan": shotUtusan(cam, t, out, id); break;
    case "panik": shotPanik(cam, t, out, id); break;
    case "bakar": shotBakar(cam, t, out, id); break;
    case "bukit": shotBukit(cam, t, out, id); break;
    case "arak": shotArak(cam, t, out, id); break;
    case "tangkap": shotTangkap(cam, t, out, id); break;
    case "bebas": shotBebas(cam, t, out, id); break;
    default: break;
  }
  return out;
};
