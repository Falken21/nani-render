// Nani Wartabone Bagian 1 as one three.js scene: the six Gorontalo-1942 sets (sets.ts)
// toggled per shot, the Merah Putih / Dutch flags waving on their poles, the Gen roundel
// mounted UNLIT on the post-office fence so its colours stay exactly the source file's,
// and the cast. update(id, f, camera) poses everything for shot `id` at frame f.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { V, Kit } from "./build";
import { buildNaniSets, NANI, GEN_PLAQUE_POS, waveFlag } from "./sets";
import { LIGHTS, LOOK, SKY_PALETTES, LightPreset } from "./lights";
import { TONE, CHAR, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { FPS, SHOTS, shotById, camAt, ShotDef } from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_detailed", "tree_fat", "tree_cone", "plant_bushLarge", "plant_bushDetailed",
  "plant_bush", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass", "lily_large", "canoe"];
let kitP: Promise<Kit> | null = null;
let genLogoTex: THREE.Texture | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    const logoP = new THREE.TextureLoader().loadAsync(staticFile("nani/gen-logo.png"))
      .then((t) => { t.colorSpace = THREE.SRGBColorSpace; genLogoTex = t; return ["__genlogo", null] as const; })
      .catch(() => ["__genlogo", null] as const);
    kitP = Promise.all([...KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)), logoP])
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

// per-shot sky moods (BAGIAN 2): warm interior (rapat), day (suwawa), blue-grey colonial
// (kota), warm smoky afternoon (pelabuhan), golden dawn (arak fajar), bright freed morning.
const SHOT_SKY: Record<number, { c: string[]; e: number[]; fog: string }> = {
  7: { c: ["#3a2c20", "#33271e", "#2b211a", "#231b16", "#1a1410"], e: [0, 3, 8, 16, 40], fog: "#2e2118" },
  8: SKY_PALETTES.day,
  9: { c: ["#aebfc9", "#9db2c2", "#7e97ac", "#5f7d99", "#44607e"], e: [0, 3, 8, 16, 40], fog: "#a3b4c0" },
  10: { c: ["#ffcf96", "#f7ae78", "#e08a5e", "#b06a72", "#77648c"], e: [0, 4, 10, 20, 40], fog: "#eebd8d" },
  11: { c: ["#ffdcae", "#f8c184", "#e59a68", "#b87f8a", "#7d6a92"], e: [0, 4, 10, 20, 40], fog: "#f0c493" },
  12: { c: ["#ffd9a0", "#f9bd7e", "#e89a6a", "#b87f8a", "#7d6a92"], e: [0, 4, 10, 20, 40], fog: "#f2c491" },
  13: { c: ["#aebfc9", "#9db2c2", "#7e97ac", "#5f7d99", "#44607e"], e: [0, 3, 8, 16, 40], fog: "#a3b4c0" },
  14: SKY_PALETTES.day,
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#f3e2c2", 30, 420);
  private sunCache = new Map<number, THREE.Vector3>();
  private plaque: THREE.Mesh | null = null;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.hemi = new THREE.HemisphereLight("#ffe9c4", "#8a6a4a", 1.0);
    this.sun = new THREE.DirectionalLight("#ffe3b0", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);

    buildNaniSets(R, kit);

    if (genLogoTex) {
      const plaque = new THREE.Mesh(new THREE.CircleGeometry(0.52, 48),
        new THREE.MeshBasicMaterial({ map: genLogoTex, toneMapped: false, fog: false }));
      plaque.position.set(GEN_PLAQUE_POS.x, GEN_PLAQUE_POS.y, GEN_PLAQUE_POS.z);
      plaque.layers.set(NOINK);
      this.plaque = plaque;
      R.add(plaque);
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const ss = s as ShotDef & { sunAz?: number; sunEl?: number };
    const az = THREE.MathUtils.degToRad(ss.sunAz ?? L.az), el = THREE.MathUtils.degToRad(ss.sunEl ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = shotById(id), L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    const Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    this.sky.position.copy(cam.position);
    // per-shot sky + mood overrides
    const PA = SHOT_SKY[id] ?? SKY_PALETTES.day, su = this.skyMat.uniforms;
    for (let i = 0; i < 5; i++) {
      untone(PA.c[i], su["c" + i].value as THREE.Color);
      if (i > 0) (su.e.value as THREE.Vector4).setComponent(i - 1, THREE.MathUtils.degToRad(PA.e[i]));
    }
    this.fog.color.set(PA.fog);
    const grp = s.grp;
    this.fog.near = grp === 6 ? 18 : 40; this.fog.far = grp === 6 ? 160 : 420;
    scene.fog = this.fog; scene.background = null;
    if (grp === 3) { this.hemi.intensity = 0.5; this.sun.color.set("#dfe9f2"); this.sun.intensity = 2.0; }
    if (grp === 6) { this.hemi.intensity = 0.58; this.hemi.color.set("#ffb45e"); this.sun.intensity = 1.15; this.sun.color.set("#ffb45e"); }

    // ---- sets, flags, lamps ----
    const seenG = new Set<THREE.Object3D>();
    for (const k of Object.keys(NANI.groups)) {
      const gobj = NANI.groups[Number(k)];
      if (seenG.has(gobj)) continue; // groups[2] and groups[5] share one object — first key wins
      seenG.add(gobj);
      gobj.visible = Number(k) === grp;
    }
    if (this.plaque) this.plaque.visible = grp === 1;
    waveFlag(NANI.flagIndo, t, 1);
    waveFlag(NANI.flagDutch, t, 0.8);
    const night = false; // no night shot in Bagian 2; night-only props stay hidden
    for (const o of NANI.nightProps) o.visible = night;
    NANI.lampFlames.forEach((o, i) => {
      o.visible = grp === 6;
      const fl = 1 + Math.sin(t * 11 + i * 2.4) * 0.13 + Math.sin(t * 23 + i) * 0.06;
      o.scale.setScalar(fl);
    });
    // v2 hero key lights: warm rake on Nani's ground only, level per shot (0 elsewhere)
    for (const h of NANI.heroSpots) h.spot.intensity = h.levels[id] ?? 0;

    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg = stage(id, t, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let ai = 0;
    const used: Actor[] = [];
    for (const p of stg.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of stg.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e = this.fx(fi++);
      e.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e.use(!!p.soft);
      e.mesh.visible = true;
      e.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e.mesh.quaternion.copy(cam.quaternion); e.mesh.rotateZ(p.rot ?? 0); }
      e.mesh.scale.set(p.w, p.h, 1);
      fused.push(e);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e of fused) e.bind();
    return focus;
  }
}
