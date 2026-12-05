// "Nani Wartabone — Gorontalo Merdeka Lebih Dulu", Bagian 1: the flat-characters-in-a-3D-toon-world
// kit, six Gorontalo-1942 sets (world.ts/sets.ts) posed per frame from the story timeline
// (story.ts). Post chain identical to Mpemba: InkPass -> lens blur -> bloom + NEUTRAL tone
// mapping + colour grade, MSAA 4. Shot lookup is BY ID everywhere (kit bug fix).
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, Img, continueRender, delayRender, getInputProps, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { World, loadKit } from "./nani/world";
import { InkPass, noInkFallback } from "./nani/ink";
import { LensBlur, GrainEffect } from "./nani/lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./nani/grade";
import { Kit } from "./nani/build";
import { TOTAL, shotById, layersAt, dofAt, insertAt, Insert } from "./nani/story";

export const NANI_FRAMES = TOTAL;

type PostToggles = { ink: boolean; lens: boolean; pre: boolean; bloom: boolean; grade: boolean; grain: boolean };
const toggles = (): PostToggles => ({ ink: true, lens: true, pre: true, bloom: true, grade: true, grain: false, ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}) });

const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

const useKit = () => {
  const [kit, setKit] = useState<Kit | null>(null);
  const [handle] = useState(() => delayRender("bridge kit"));
  useEffect(() => { loadKit().then((k) => { setKit(k); continueRender(handle); }); }, [handle]);
  return kit;
};

const Inner: React.FC<{ id: number; kit: Kit }> = ({ id, kit }) => {
  const f = useCurrentFrame();
  const { camera, scene } = useThree();
  const world = useMemo(() => new World(kit), [kit]);
  const target = useMemo(() => new THREE.Vector3(), []);
  const on = useMemo(toggles, []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
    grain: new GrainEffect({ amount: 0.025, cellPx: 1.5 }),
  }), [camera, scene]);
  useEffect(() => () => { if (typeof fx.ink.dispose === "function") fx.ink.dispose(); }, [fx]);
  const post = useMemo(() => (
    <EffectComposer multisampling={4}>
      {on.ink ? <primitive object={fx.ink} dispose={null} /> : null}
      {on.lens && on.pre ? <primitive object={fx.lens.pre} dispose={null} /> : null}
      {on.lens ? <primitive object={fx.lens.main} dispose={null} /> : null}
      {on.bloom ? <primitive object={fx.bloom} dispose={null} /> : null}
      <primitive object={fx.tone} dispose={null} />
      {on.grade ? <primitive object={fx.grade} dispose={null} /> : null}
      {on.grain ? <primitive object={fx.grain} dispose={null} /> : null}
    </EffectComposer>
  ), [fx, on]);
  const cam = camera as THREE.PerspectiveCamera;
  target.copy(world.update(id, f, cam, scene));
  noInkFallback(world.root);
  const d = dofAt(f);
  cam.getWorldDirection(fwd);
  if (d.focus) fpt.set(...d.focus(f)); else fpt.copy(target);
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd));
  fx.lens.cInf = d.cInf;
  gradeFor(fx.grade, shotById(id).light);
  fx.grain.seed = f;
  return (
    <>
      <primitive object={world.root} dispose={null} />
      {post}
    </>
  );
};

const dprOverride = () => (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
const ShotView: React.FC<{ id: number; kit: Kit; alpha: number }> = ({ id, kit, alpha }) => (
  <AbsoluteFill style={{ opacity: alpha }}>
    <ThreeCanvas width={1080} height={1920} {...(dprOverride() ? { dpr: dprOverride() } : {})} shadows gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 40, near: 0.2, far: 1500 }}>
      <Inner id={id} kit={kit} />
    </ThreeCanvas>
  </AbsoluteFill>
);

// ---- Supporting inserts (Falken 5 Des 18:37 + 18:39): GeoMapping-style animated maps
// drawn as SVG (flat satellite base, region glow, camera zoom per beat, atlas labels) and
// one full-frame photorealistic AI image with a slow push-in. Hard cuts in/out. ----
const cl01 = (v: number) => Math.max(0, Math.min(1, v));
const smo = (v: number) => { const u = cl01(v); return u * u * u * (u * (u * 6 - 15) + 10); };
const lerpN = (a: number, b: number, u: number) => a + (b - a) * u;

const SULAWESI = "M120,760 L300,690 L470,620 L640,540 L780,430 L905,330 L960,370 L880,470 L800,560 L845,700 L920,1010 L855,1175 L745,905 L690,900 L655,1260 L545,1445 L465,1100 L425,905 L345,1185 L255,1025 L275,815 L150,845 Z";
const MapA: React.FC<{ u: number; f: number }> = ({ u, f }) => {
  const e = smo((u - 0.04) / 0.46);                    // camera zoom-in over the first half
  const s = 1 + 0.3 * e;
  const fx = lerpN(540, 650, e), fy = lerpN(950, 465, e);
  const arrow = cl01((u - 0.34) / 0.34);               // messenger arrow sweeps Manado -> Gorontalo
  const gOn = cl01((u - 0.62) / 0.2);                  // Gorontalo ignites orange
  const pulse = 1 + 0.18 * Math.sin(f * 0.35);
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920">
      <defs>
        <linearGradient id="seaA" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22425e" /><stop offset="1" stopColor="#122636" />
        </linearGradient>
        <radialGradient id="glowR"><stop offset="0" stopColor="#ff6a3c" stopOpacity="0.95" /><stop offset="1" stopColor="#ff6a3c" stopOpacity="0" /></radialGradient>
        <radialGradient id="glowO"><stop offset="0" stopColor="#ffa02e" stopOpacity="0.95" /><stop offset="1" stopColor="#ffa02e" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="1080" height="1920" fill="url(#seaA)" />
      <g transform={`translate(540 960) scale(${s}) translate(${-fx} ${-fy})`}>
        {Array.from({ length: 9 }, (_, i) => <line key={"v" + i} x1={i * 135} y1="0" x2={i * 135} y2="1920" stroke="#ffffff" strokeOpacity="0.05" strokeWidth="2" />)}
        {Array.from({ length: 15 }, (_, i) => <line key={"h" + i} x1="0" y1={i * 135} x2="1080" y2={i * 135} stroke="#ffffff" strokeOpacity="0.05" strokeWidth="2" />)}
        <path d={SULAWESI} fill="#66713f" />
        <ellipse cx="430" cy="800" rx="180" ry="90" fill="#4c5c33" opacity="0.5" />
        <ellipse cx="760" cy="620" rx="150" ry="80" fill="#7a7d46" opacity="0.45" />
        <ellipse cx="560" cy="1150" rx="130" ry="150" fill="#55663a" opacity="0.5" />
        <ellipse cx="330" cy="1000" rx="90" ry="120" fill="#767a45" opacity="0.4" />
        <path d={SULAWESI} fill="none" stroke="#ffd98a" strokeOpacity="0.35" strokeWidth="3" />
        <path d="M862,362 Q640,295 428,556" fill="none" stroke="#ffb340" strokeWidth="11" strokeLinecap="round"
          pathLength={100} strokeDasharray={100} strokeDashoffset={100 * (1 - arrow)} opacity={arrow > 0 ? 1 : 0} />
        {arrow > 0.85 ? <polygon points="428,556 396,540 414,578" fill="#ffb340" /> : null}
        <circle cx="905" cy="330" r={64 * pulse} fill="url(#glowR)" />
        <circle cx="905" cy="330" r="15" fill="#ff5a3c" stroke="#ffe9d8" strokeWidth="4" />
        <circle cx="395" cy="600" r={86 * pulse} fill="url(#glowO)" opacity={gOn} />
        <circle cx="395" cy="600" r="16" fill="#ff9d2e" stroke="#fff3da" strokeWidth="4" opacity={gOn} />
        <g fontFamily="Georgia, 'Times New Roman', serif">
          <text x="878" y="252" textAnchor="end" fontSize="42" fontWeight="bold" fill="#f4e8d4" letterSpacing="2">MANADO</text>
          <text x="878" y="292" textAnchor="end" fontSize="27" fill="#ffb59d">pusat kekuasaan Belanda</text>
          <g opacity={gOn}>
            <text x="395" y="712" textAnchor="middle" fontSize="46" fontWeight="bold" fill="#ffe9c4" letterSpacing="2">GORONTALO</text>
            <text x="395" y="752" textAnchor="middle" fontSize="27" fill="#ffd9a0">utusan Suwawa menghadap ke sini</text>
          </g>
        </g>
      </g>
      <rect x="0" y="0" width="1080" height="118" fill="#0d1b28" opacity="0.88" />
      <text x="540" y="76" textAnchor="middle" fontFamily="Georgia, serif" fontSize="42" letterSpacing="6" fill="#e8dcc0">SULAWESI · JANUARI 1942</text>
      <rect x="0" y="1802" width="1080" height="118" fill="#0d1b28" opacity="0.88" />
      <text x="540" y="1878" textAnchor="middle" fontFamily="Georgia, serif" fontSize="32" letterSpacing="3" fill="#b9c8d4">peta animasi pendukung</text>
    </svg>
  );
};

const ROUTE = "M770,1290 Q640,900 480,640 Q380,520 300,430";
const DOTS: [number, number][] = [[770, 1290], [712, 1085], [655, 905], [560, 720], [470, 585], [300, 430]];
const MapB: React.FC<{ u: number }> = ({ u }) => {
  const draw = cl01((u - 0.08) / 0.6);
  const chip = cl01((u - 0.55) / 0.25);
  const s = 1.14 - 0.14 * smo(u);                       // gentle zoom-OUT opens the region
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920">
      <defs>
        <linearGradient id="seaB" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22425e" /><stop offset="1" stopColor="#2c5878" />
        </linearGradient>
      </defs>
      <rect width="1080" height="1920" fill="#5d7040" />
      <g transform={`translate(540 960) scale(${s}) translate(-540 -880)`}>
        <ellipse cx="820" cy="1150" rx="260" ry="170" fill="#4c5c33" opacity="0.45" />
        <ellipse cx="250" cy="900" rx="200" ry="260" fill="#687a45" opacity="0.4" />
        <ellipse cx="880" cy="560" rx="170" ry="130" fill="#55663a" opacity="0.4" />
        <path d="M0,318 Q300,238 560,300 T1080,262 V0 H0 Z" fill="url(#seaB)" />
        <path d="M0,318 Q300,238 560,300 T1080,262" fill="none" stroke="#ffd98a" strokeOpacity="0.4" strokeWidth="3" />
        <path d="M742,1305 Q700,1050 760,830 Q800,640 620,470 Q480,340 330,330" fill="none" stroke="#7fb2d9" strokeWidth="13" strokeLinecap="round" opacity="0.75" />
        <path d={ROUTE} fill="none" stroke="#3a2c14" strokeWidth="15" strokeLinecap="round" opacity="0.35" pathLength={100} strokeDasharray={100} strokeDashoffset={100 * (1 - draw)} />
        <path d={ROUTE} fill="none" stroke="#ffb340" strokeWidth="9" strokeLinecap="round" strokeDasharray="2.5 3.5" pathLength={100} strokeDashoffset={100 * (1 - draw)} />
        {DOTS.map(([x, y], i) => (draw >= i / (DOTS.length - 1) - 0.02 ? <circle key={i} cx={x} cy={y} r={i === 0 || i === DOTS.length - 1 ? 17 : 11} fill={i === DOTS.length - 1 ? "#ff9d2e" : "#ffd98a"} stroke="#2a1c10" strokeWidth="3" /> : null))}
      </g>
      <g fontFamily="Georgia, 'Times New Roman', serif">
        <text x="300" y="392" textAnchor="middle" fontSize="44" fontWeight="bold" fill="#ffe9c4" letterSpacing="1">KOTA GORONTALO</text>
        <text x="770" y="1396" textAnchor="middle" fontSize="46" fontWeight="bold" fill="#f4e8d4" letterSpacing="2">SUWAWA</text>
        <text x="66" y="156" fontSize="34" letterSpacing="3" fill="#dcebf5">LAUT SULAWESI</text>
      </g>
      <g opacity={chip} transform={`translate(540 1660) scale(${0.85 + 0.15 * chip})`}>
        <rect x="-300" y="-52" width="600" height="104" rx="14" fill="#c9a24e" stroke="#2a1c10" strokeWidth="4" />
        <text x="0" y="20" textAnchor="middle" fontFamily="Georgia, serif" fontSize="54" fontWeight="bold" letterSpacing="4" fill="#2a1c10">23 JANUARI 1942</text>
      </g>
      <rect x="0" y="0" width="1080" height="118" fill="#0d1b28" opacity="0.88" />
      <text x="540" y="76" textAnchor="middle" fontFamily="Georgia, serif" fontSize="42" letterSpacing="6" fill="#e8dcc0">RUTE ARAK-ARAKAN</text>
    </svg>
  );
};

const InsertView: React.FC<{ ins: Insert; f: number }> = ({ ins, f }) => {
  const u = cl01((f - ins.a) / (ins.b - ins.a));
  if (ins.kind === "real") {
    const s = 1.03 + 0.09 * smo(u);                     // slow push-in on the still (Ken Burns, eased)
    return (
      <AbsoluteFill style={{ background: "#0a0705", overflow: "hidden" }}>
        <Img src={staticFile("nani/insert-kalio.jpg")} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${s})` }} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: "#122636" }}>
      {ins.kind === "mapA" ? <MapA u={u} f={f} /> : <MapB u={u} />}
    </AbsoluteFill>
  );
};

export const NaniShort: React.FC = () => {
  const f = useCurrentFrame();
  const kit = useKit();
  const ins = insertAt(f);
  if (ins) return <InsertView ins={ins} f={f} />;
  if (!kit) return null;
  return (
    <AbsoluteFill style={{ background: "#2a1c10" }}>
      {layersAt(f).map((l, i) => <ShotView key={i} id={l.id} kit={kit} alpha={l.alpha} />)}
    </AbsoluteFill>
  );
};
