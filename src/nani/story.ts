// Timeline of "Nani Wartabone — Gorontalo Merdeka Lebih Dulu", BAGIAN 2 only (S9-S16,
// frames 0-791, 792 frames, 26.4000 s). LOCAL time: local = master take-2 time - 26.4333.
// Measured take-2 map (audio/PETA-SUARA.md, fuzzy alignment of words-take2.json):
//   S9  26.44-29.50 -> local 0.007-3.067    S13 38.74-42.30 -> local 12.307-15.867
//   S10 30.00-32.78 -> local 3.567-6.347    S14 42.70-45.64 -> local 16.267-19.207
//   S11 33.10-35.36 -> local 6.667-8.927    S15 46.50-49.30 -> local 20.067-22.867
//   S12 35.86-38.26 -> local 9.427-11.827   S16 49.66-52.26 -> local 23.227-25.827
//   (napas 1 measured 0.86 s between S14 end 45.64 and S15 onset 46.50; tail to 52.8333)
// Camera grammar (Setau standard): drift + push INSIDE every shot, HARD CUTS between
// subjects exactly on sentence onsets, expressions swap on sentence boundaries.
// NO floating explanation panels (Mpemba lesson): all meaning happens in-world.
export const FPS = 30;
export const TOTAL = 792; // 26.4000 s
export const D0 = 0;
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

export type Light = "day" | "golden";
export type Crowd = "tangan" | "utusan" | "panik" | "bakar" | "bukit" | "arak" | "tangkap" | "bebas";
export type ShotDef = {
  id: number; a: number; b: number; light: Light; crowd: Crowd; grp: number; tau: (t: number) => number;
  sunAz?: number; sunEl?: number; sun?: boolean;
};
const ID = (t: number) => t;
// grp = which set group (sets.ts NANI.groups key) the shot lives in:
// 6 = Kusno interior, 2 = Suwawa village, 3 = colonial town, 4 = harbour.
export const SHOTS: ShotDef[] = [
  { id: 7, a: 0, b: 107, light: "golden", crowd: "tangan", grp: 6, tau: ID, sunAz: 90, sunEl: 25 },
  { id: 8, a: 107, b: 200, light: "day", crowd: "utusan", grp: 2, tau: ID, sunAz: 115, sunEl: 42 },
  { id: 9, a: 200, b: 283, light: "day", crowd: "panik", grp: 3, tau: ID, sunAz: 130, sunEl: 40 },
  { id: 10, a: 283, b: 369, light: "golden", crowd: "bakar", grp: 4, tau: ID, sunAz: 105, sunEl: 30 },
  { id: 11, a: 369, b: 488, light: "golden", crowd: "bukit", grp: 4, tau: ID, sunAz: 100, sunEl: 28 },
  { id: 12, a: 488, b: 602, light: "golden", crowd: "arak", grp: 2, tau: ID, sunAz: 100, sunEl: 26 },
  { id: 13, a: 602, b: 697, light: "day", crowd: "tangkap", grp: 3, tau: ID, sunAz: 130, sunEl: 40 },
  { id: 14, a: 697, b: TOTAL, light: "day", crowd: "bebas", grp: 3, tau: ID, sunAz: 125, sunEl: 44 },
];
export const PART2_END = TOTAL;

// ---- SUPPORTING INSERTS (Falken 5 Des 18:37 GeoMapping maps + 18:39 realistic image) ----
// They REPLACE shots inside the existing 792 frames (no duration change), cut hard at
// phrase boundaries. Map A: S10's messenger shot becomes the Sulawesi map (Manado glows
// red, an arrow sweeps to Gorontalo). Real insert: S12's burning harbour becomes a
// full-frame photorealistic AI image (ship Kalio + copra warehouse). Map B: the first
// 2.40 s of S14 draw the Suwawa -> Kota Gorontalo route, then the procession shot plays.
export type InsertKind = "mapA" | "mapB" | "real";
export type Insert = { a: number; b: number; kind: InsertKind }; // [a, b) frames
export const INSERTS: Insert[] = [
  { a: 107, b: 200, kind: "mapA" },  // 93 frames = 3.10 s
  { a: 283, b: 369, kind: "real" },  // 86 frames = 2.87 s
  { a: 488, b: 560, kind: "mapB" },  // 72 frames = 2.40 s (maps total 5.50 s)
];
export const insertAt = (f: number): Insert | null => INSERTS.find((i) => f >= i.a && f < i.b) ?? null;

/** shot lookup BY ID (kit bug fix: never SHOTS[id-1] — ids are not array indices) */
export const shotById = (id: number): ShotDef => SHOTS.find((x) => x.id === id) ?? SHOTS[0];
export const layersAt = (f: number): { id: number; alpha: number; clip?: number }[] => {
  const s = SHOTS.find((x) => f >= x.a && f < x.b) ?? SHOTS[SHOTS.length - 1];
  return [{ id: s.id, alpha: 1 }];
};
export const shotAt = (f: number) => SHOTS.find((x) => f >= x.a && f < x.b) ?? SHOTS[SHOTS.length - 1];

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
const drifted = (s: (f: number) => Shot, amp = 0.18, per = 300, ph = 0) => (f: number): Shot => {
  const c = s(f), d = Math.sin(((f + ph) / per) * Math.PI * 2) * amp;
  return { ...c, pos: [c.pos[0] + d, c.pos[1] + Math.sin(((f + ph) / (per * 1.7)) * Math.PI * 2) * amp * 0.3, c.pos[2] + d * 0.35] as V3 };
};

// CAMERA RULES (Falken 5 Des 18:53, standing): angles VARY for real — front, side,
// back/over-shoulder, diagonal, light top-down, low angle — chosen per sentence; close-up
// on claim nouns + key reactions; zoom-in for growing emphasis, zoom-out to open context,
// always triggered by the spoken phrase; motion eased and fluid (glide key mixes +
// pushK), never stiff/linear. The key-mix system below eases every transition.
// Bid 7 (rapat interior, S9): HIGH DIAGONAL over the circle (context) -> glide to FRONT
// CLOSE on Nani presiding -> punch tightening through "merdeka sekarang" (~f92).
const K7a = (f: number) => dolly([3.8, 3.8, 3.4], [0.0, 0.7, -1.2], pushK(f, 0, 0.0012), { fov: 42 });
const K7b = (f: number) => dolly([0.95, 1.75, 1.3], [0.0, 1.32, -2.42], pushK(f, 40, 0.0016), { fov: 40 });
const K7c = (f: number) => dolly([0.5, 1.62, 0.1], [0.0, 1.42, -2.58], pushK(f, 78, 0.002, 0.014, 26), { fov: 35 });
// Bid 8 (Suwawa, S10) is fully replaced by Map A (frames 107-199); rig kept for reference.
const K8a = (f: number) => dolly([2.6, 2.3, 8.8], [-0.2, 1.15, -4.0], pushK(f, 107, 0.0011), { fov: 41 });
const K8b = (f: number) => dolly([2.2, 2.1, 7.4], [-0.5, 1.1, -3.0], pushK(f, 168, 0.0012), { fov: 41 });
// Bid 9 (kota, S11): LOW SIDE profile of the office door as carriers burst out -> glide to
// HIGH DIAGONAL FRONT over the lorry; tightening toward the truck bed (~f245 punch zone).
const K9a = (f: number) => dolly([-0.9, 1.35, 3.0], [3.0, 1.0, -3.3], pushK(f, 200, 0.001), { fov: 41 });
const K9b = (f: number) => dolly([0.4, 3.4, 4.4], [3.6, 0.9, -2.6], pushK(f, 240, 0.0012), { fov: 40 });
// Bid 10 (pelabuhan, S12) is fully replaced by the realistic insert (frames 283-368).
const K10a = (f: number) => dolly([-6.6, 2.5, 6.8], [1.2, 1.9, -6.0], pushK(f, 283, 0.0011), { fov: 44 });
const K10b = (f: number) => dolly([-5.4, 2.6, 6.2], [6.0, 1.9, -5.4], pushK(f, 330, 0.0011), { fov: 44 });
// Bid 11 (bukit, S13): the sentence's object first — a HARBOUR WIDE (the proven Bid-10
// framing family: warehouse + Kalio + fire) — then a pan-glide west to a SIDE-PROFILE
// CLOSE of Nani on the dome; the close-in carries the "Inilah saatnya" punch (~f428).
// (Portrait hfov is ~24 deg: Nani and the ship can never share one frame from the west —
// hence the two-beat structure instead of a forced wide.) He descends NW at f447+.
const K11a = (f: number) => dolly([-6.8, 3.4, 7.4], [1.4, 1.6, -5.8], pushK(f, 369, 0.0009), { fov: 44 });
const K11b = (f: number) => dolly([-11.4, 2.9, 3.4], [-6.45, 1.9, 0.3], pushK(f, 425, 0.0013, 0.013, 28), { fov: 38 });
// Bid 12 (jalan desa fajar, S14): frames 488-559 are Map B. The visible procession
// (560-601) rides a WIDE ELEVATED SIDE-TRACKING camera from the east verge — the whole
// column in frame, Nani's red sash at its head. (Two earlier close rigs failed QA: heads
// cut / canopy filled the frame — this wide side rig replaces them.)
const headZ = (f: number) => -5.6 + 4.26 * smooth((f - 488) / 114);
// The road is a narrow corridor (houses both sides) — no side rig survives it. FRONT
// TRACKING instead: the camera retreats ahead of the approaching column, Nani's face and
// red sash to camera, kampung houses + the fat tree as the north backdrop.
const K12a = (f: number): Shot => ({ pos: [-4.9, 2.1, headZ(f) + 6.8], look: [-5.35, 1.25, headZ(f) - 2.0], fov: 42 });
const K12b = (f: number): Shot => ({ pos: [-4.7, 2.5, headZ(f) + 6.2], look: [-5.35, 1.3, headZ(f) - 2.2], fov: 40 });
// Bid 13 (kota, S15): LOW STREET level as the prisoners are led in -> rise to HIGH
// DIAGONAL overview of the arrests -> glide down to a REACTION CLOSE on Nani + Kusno
// watching ("tanpa satu pun perlawanan", ~f665).
const K13a = (f: number) => dolly([-1.7, 1.05, 2.6], [4.4, 1.0, -1.3], pushK(f, 602, 0.001), { fov: 42 });
const K13b = (f: number) => dolly([0.2, 3.0, 3.2], [1.2, 0.95, -2.2], pushK(f, 638, 0.001), { fov: 40 });
const K13c = (f: number) => dolly([1.5, 1.8, 2.5], [3.55, 1.35, -0.68], pushK(f, 664, 0.0012), { fov: 37 });
// Bid 14 (kota, S16): FRONT-SIDE three-quarter on the freed men walking out, gentle push
// while "dibebaskan" lands, then a slow ZOOM-OUT (negative-rate pushK + fov widening)
// opening the whole yard for "Gorontalo telah merdeka!".
const K14a = (f: number) => dolly([-1.3, 2.2, 5.9], [1.1, 1.0, -1.45], pushK(f, 697, 0.001), { fov: 40 });
const K14b = (f: number) => dolly([-1.8, 2.8, 7.6], [1.5, 1.0, -1.5], pushK(f, 748, -0.0008), { fov: 44 });

const CAMS: Record<number, Key[]> = {
  7: [{ f: 0, s: drifted(K7a, 0.1, 310) }, { f: 40, dur: 30, s: K7b }, { f: 78, dur: 22, s: K7c }],
  8: [{ f: 107, s: drifted(K8a, 0.16, 300) }, { f: 168, dur: 26, s: K8b }],
  9: [{ f: 200, s: drifted(K9a, 0.12, 300) }, { f: 240, dur: 28, s: K9b }],
  10: [{ f: 283, s: drifted(K10a, 0.14, 320) }, { f: 330, dur: 26, s: K10b }],
  11: [{ f: 369, s: drifted(K11a, 0.11, 320) }, { f: 425, dur: 32, s: K11b }],
  12: [{ f: 488, s: K12a }, { f: 566, dur: 24, s: K12b }],
  13: [{ f: 602, s: drifted(K13a, 0.12, 300) }, { f: 638, dur: 26, s: K13b }, { f: 664, dur: 20, s: K13c }],
  14: [{ f: 697, s: drifted(K14a, 0.13, 300) }, { f: 748, dur: 30, s: K14b }],
};
export const camAt = (id: number, f: number): Cam => run(CAMS[shotById(id).id], f);
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[shotById(id).id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [{ f: 0, cInf: 0 }];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
