// The six Bagian-1 sets of Gorontalo 1942, built with the kit's Batch/boxGeo/lam/house/prop
// helpers. Geography is PERSISTENT (Qfact rule): the Suwawa set of Bid. 2 is the same set at
// night in Bid. 5; the post-office yard of Bid. 1 returns in Bagian 3. The Gen plaque is a
// fixed set piece on the yard fence, right of the flagpole, rendered UNLIT by world.ts.
import * as THREE from "three";
import { V, Batch, boxGeo, lam, house, prop, Kit } from "./build";
import { ctex } from "./paint";

export const GEN_PLAQUE_POS = { x: 2.7, y: 1.55, z: 0.62 };

export type NaniRefs = {
  groups: Record<number, THREE.Group>;
  flagIndo: THREE.Group | null;
  flagDutch: THREE.Group | null;
  nightProps: THREE.Object3D[];
  lampFlames: THREE.Object3D[];
};
export const NANI: NaniRefs = { groups: {}, flagIndo: null, flagDutch: null, nightProps: [], lampFlames: [] };

const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
};
const M = (key: string, color: string) => lam("nani" + key, () => ({ color }));

const flagTexIndo = () => ctex("naniFlagIndo", 256, 170, (g) => {
  g.fillStyle = "#d22630"; g.fillRect(0, 0, 256, 85);
  g.fillStyle = "#f7f3ea"; g.fillRect(0, 85, 256, 85);
  g.fillStyle = "rgba(0,0,0,0.08)"; for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 3, 170);
});
const flagTexDutch = () => ctex("naniFlagDutch", 256, 170, (g) => {
  g.fillStyle = "#ae1c28"; g.fillRect(0, 0, 256, 57);
  g.fillStyle = "#f7f3ea"; g.fillRect(0, 57, 256, 56);
  g.fillStyle = "#21468b"; g.fillRect(0, 113, 256, 57);
});
const makeFlag = (tex: THREE.Texture, poleH: number) => {
  const grp = new THREE.Group();
  const pole = mesh(grp, new THREE.CylinderGeometry(0.055, 0.07, poleH, 10), M("Pole", "#8a8f96"), 0, poleH / 2, 0);
  pole.castShadow = true;
  mesh(grp, new THREE.SphereGeometry(0.11, 12, 8), M("Gold", "#c9a24e"), 0, poleH + 0.08, 0);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.13, 12, 1),
    lam("naniFlagMat" + tex.uuid, () => ({ map: tex, side: THREE.DoubleSide })));
  flag.position.set(0.88, poleH - 0.62, 0); flag.castShadow = true;
  grp.add(flag);
  (grp as THREE.Group & { flagMesh?: THREE.Mesh }).flagMesh = flag;
  return grp;
};
export const waveFlag = (grp: THREE.Group | null, t: number, amp = 1) => {
  if (!grp) return;
  const fm = (grp as THREE.Group & { flagMesh?: THREE.Mesh }).flagMesh;
  if (!fm) return;
  const pos = fm.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, Math.sin(x * 3.4 - t * 6.5) * 0.09 * amp * (x + 0.85) / 1.7);
  }
  pos.needsUpdate = true;
  fm.geometry.computeVertexNormals();
};

const ground = (g: THREE.Group, color: string, w = 60, d = 60) => {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M("Ground" + color, color));
  p.rotation.x = -Math.PI / 2; p.position.set(0, -0.02, -6); p.receiveShadow = true; g.add(p);
};
const lampGlow = (g: THREE.Group, x: number, y: number, z: number, nightOnly: boolean) => {
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.8, 0.8), fog: false }));
  bulb.position.set(x, y, z); g.add(bulb);
  const pt = new THREE.PointLight("#ffb45e", 14, 9, 1.8); pt.position.set(x, y, z); g.add(pt);
  if (nightOnly) { NANI.nightProps.push(bulb, pt); }
  NANI.lampFlames.push(bulb);
  return bulb;
};

/** stilt house (rumah panggung): platform on posts, wooden walls, pitched roof, front steps */
const stiltHouse = (g: THREE.Group, x: number, z: number, w = 4.6, wallCol = "#a8724a") => {
  const b = new Batch();
  const wall = M("StiltWall" + wallCol, wallCol), dark = M("DarkWood", "#5a3a20"), roofM = M("RoofAtap", "#7a4a30");
  for (const px of [-w / 2 + 0.3, w / 2 - 0.3]) for (const pz of [-1.4, 1.4])
    b.add(boxGeo(V(x + px, 0, z + pz), V(x + px + 0.22, 1.1, z + pz + 0.22)), dark);
  b.add(boxGeo(V(x - w / 2 - 0.3, 1.05, z - 1.9), V(x + w / 2 + 0.3, 1.22, z + 1.9)), dark); // platform
  b.add(boxGeo(V(x - w / 2, 1.22, z - 1.7), V(x + w / 2, 3.3, z + 1.7)), wall);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, w * 0.78, 1.7, 4, 1), roofM);
  roof.rotation.y = Math.PI / 4; roof.rotation.z = Math.PI / 2; roof.scale.set(1, 1, 0.62);
  roof.position.set(x, 4.05, z); roof.castShadow = true; g.add(roof);
  // door (front, +z) + window with warm interior
  b.add(boxGeo(V(x - 0.45, 1.22, z + 1.7), V(x + 0.45, 2.9, z + 1.76)), dark);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.25, 0.5), fog: false }));
  win.position.set(x + 1.5, 2.4, z + 1.73); g.add(win); NANI.nightProps.push(win);
  // front steps down to the yard
  for (let i = 0; i < 3; i++) b.add(boxGeo(V(x - 0.55, 0.72 - i * 0.34, z + 1.95 + i * 0.34), V(x + 0.55, 0.88 - i * 0.34, z + 2.25 + i * 0.34)), dark);
  b.build(g);
};

export const buildNaniSets = (root: THREE.Object3D, kit: Kit) => {
  // ---------- SET 1: post-office yard, golden morning ----------
  {
    const g = new THREE.Group(); NANI.groups[1] = g; root.add(g);
    ground(g, "#b39468");
    const b = new Batch();
    const cream = M("PosWall", "#efe0bc"), trim = M("PosTrim", "#7a4a30"), roofM = M("PosRoof", "#9c4a34");
    b.add(boxGeo(V(-7.5, 0, -7.4), V(7.5, 4.6, -6.2)), cream);                       // office block
    b.add(boxGeo(V(-7.9, 4.6, -7.7), V(7.9, 5.15, -5.9)), roofM);                    // roof slab
    b.add(boxGeo(V(-1.1, 0, -6.2), V(1.1, 3.1, -6.05)), trim);                      // door
    for (const wx of [-5.2, -3.1, 3.1, 5.2]) b.add(boxGeo(V(wx - 0.65, 2.2, -6.2), V(wx + 0.65, 3.7, -6.05)), M("PosGlass", "#5a7a96"));
    b.add(boxGeo(V(-7.5, 3.9, -6.25), V(7.5, 4.15, -6.0)), trim);
    // yard fence (front, z=0.6): posts + two rails, with a gap at the gate (x -0.8..0.8)
    for (let x = -7; x <= 7.01; x += 1.0) { if (x > -1.1 && x < 1.1) continue; b.add(boxGeo(V(x - 0.06, 0, 0.6), V(x + 0.06, 1.15, 0.72)), M("Fence", "#8a6844")); }
    b.add(boxGeo(V(-7, 0.92, 0.62), V(-1.0, 1.04, 0.7)), M("Fence", "#8a6844"));
    b.add(boxGeo(V(1.0, 0.92, 0.62), V(7, 1.04, 0.7)), M("Fence", "#8a6844"));
    b.add(boxGeo(V(-7, 0.45, 0.62), V(-1.0, 0.55, 0.7)), M("Fence", "#8a6844"));
    b.add(boxGeo(V(1.0, 0.45, 0.62), V(7, 0.55, 0.7)), M("Fence", "#8a6844"));
    // plaque board on the fence, RIGHT of the flagpole — the UNLIT Gen roundel sits on it
    b.add(boxGeo(V(GEN_PLAQUE_POS.x - 0.62, GEN_PLAQUE_POS.y - 0.62, 0.5), V(GEN_PLAQUE_POS.x + 0.62, GEN_PLAQUE_POS.y + 0.62, 0.6)), M("PlaqueBoard", "#4a3220"));
    prop(b, kit, "tree_oak", -8.5, 0, -3.5, 5.2, 0.4); prop(b, kit, "tree_default", 8.6, 0, -2.8, 4.6, 2.1);
    prop(b, kit, "plant_bushLarge", -5.5, 0, -5.2, 1.1, 1); prop(b, kit, "plant_bushLarge", 5.8, 0, -5.0, 1.0, 3);
    b.build(g);
    const flag = makeFlag(flagTexIndo(), 7.2); flag.position.set(0, 0, -3.2); g.add(flag); NANI.flagIndo = flag;
    // hero light for the flag (Setau hero-prop rule): a warm spot that only rakes the flag
    const spot = new THREE.SpotLight("#ffd9a0", 260, 30, 0.5, 0.7, 1.4);
    spot.position.set(4.5, 8.5, 3.5); spot.target.position.set(0.8, 6.4, -3.2); g.add(spot, spot.target);
  }
  // ---------- SET 2+5: Suwawa village (day / night share this group) ----------
  {
    const g = new THREE.Group(); NANI.groups[2] = g; NANI.groups[5] = g; root.add(g);
    ground(g, "#8fa653");
    const b = new Batch();
    // rice fields to the east: green terraces + a water strip + bunds (pematang)
    b.add(boxGeo(V(3.2, -0.04, -14), V(16, 0.1, 4)), M("Sawah", "#69a83e"));
    b.add(boxGeo(V(3.2, 0.1, -6.5), V(16, 0.16, -5.6)), M("SawahWater", "#7fb6c9"));
    b.add(boxGeo(V(2.6, 0, -5.4), V(3.3, 0.3, 4)), M("Bund", "#a8895a")); // the bund Nani walks
    // dirt path
    const path = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 26), M("Path", "#b89a68"));
    path.rotation.x = -Math.PI / 2; path.rotation.z = 0.06; path.position.set(-0.6, 0.005, -3); path.receiveShadow = true; g.add(path);
    house(b, -8.5, -7.5, 0.25, 5.5, 4.5, 2.9, 1); house(b, 7.5, -10.5, -0.2, 6, 4.6, 3.1, 4);
    prop(b, kit, "tree_oak", -7.5, 0, -1.5, 5.4, 0.7); prop(b, kit, "tree_detailed", 6.8, 0, -3.4, 5.0, 1.9);
    prop(b, kit, "tree_fat", -4.5, 0, -11, 6.0, 2.8); prop(b, kit, "plant_bush", 4.6, 0, 1.8, 0.9, 0.3);
    prop(b, kit, "plant_bushLarge", -6.2, 0, -5.4, 1.2, 2.2);
    b.build(g);
    stiltHouse(g, -1.6, -4.6);            // Nani's house (door faces +z, steps to the yard)
    stiltHouse(g, 5.4, -5.6, 3.8, "#8a6242"); // neighbour house (Bid. 5 knocking route)
    // clothes line with swaying laundry (ambient life) — animated in world.ts via lampFlames list? kept static geometry + fx sway in cast
    const line = mesh(g, new THREE.CylinderGeometry(0.02, 0.02, 5.4, 6), M("Line", "#6a5138"), -3.4, 2.2, -0.6);
    line.rotation.z = Math.PI / 2;
    mesh(g, new THREE.CylinderGeometry(0.05, 0.05, 2.3, 8), M("DarkWood2", "#5a3a20"), -6.0, 1.15, -0.6);
    mesh(g, new THREE.CylinderGeometry(0.05, 0.05, 2.3, 8), M("DarkWood2", "#5a3a20"), -0.8, 1.15, -0.6);
    lampGlow(g, -1.2, 2.3, -2.6, true);   // oil lamp by Nani's door (night)
    lampGlow(g, 5.2, 2.2, -3.4, true);    // neighbour lamp (night)
  }
  // ---------- SET 3: colonial town ----------
  {
    const g = new THREE.Group(); NANI.groups[3] = g; root.add(g);
    ground(g, "#8d9299");
    const b = new Batch();
    const grey = M("GovWall", "#aeb6bd"), dark = M("GovTrim", "#4c5a68"), roofM = M("GovRoof", "#5d6a76");
    b.add(boxGeo(V(-6.5, 0, -7.6), V(6.5, 5.6, -6.0)), grey);
    b.add(boxGeo(V(-6.9, 5.6, -7.9), V(6.9, 6.2, -5.7)), roofM);
    for (const wx of [-4.6, -2.4, 2.4, 4.6]) b.add(boxGeo(V(wx - 0.6, 2.6, -6.0), V(wx + 0.6, 4.4, -5.85)), M("GovGlass", "#3e5a74"));
    b.add(boxGeo(V(-0.9, 0, -6.0), V(0.9, 3.4, -5.85)), dark);
    b.add(boxGeo(V(-6.5, 4.9, -6.05), V(6.5, 5.2, -5.8)), dark);
    house(b, -9.5, -4.5, 0.5, 5.5, 4.5, 3.0, 7); house(b, 9.8, -5.0, -0.5, 5.5, 4.5, 3.0, 2);
    prop(b, kit, "tree_cone", -7.6, 0, -1.6, 4.4, 1.2); prop(b, kit, "tree_cone", 7.8, 0, -1.2, 4.2, 2.6);
    b.build(g);
    const flag = makeFlag(flagTexDutch(), 7.6); flag.position.set(0, 0, -3.4); g.add(flag); NANI.flagDutch = flag;
    // vintage lorry the officials load in Bid. 9 (Bagian 2): cab + open bed + wheels, parked east
    const truck = new THREE.Group(); truck.position.set(5.1, 0, -2.5); truck.rotation.y = -0.12; g.add(truck);
    const tBody = M("TruckBody", "#5d6a58"), tDark = M("TruckDark", "#39412f"), tBed = M("TruckBed", "#7a6248");
    mesh(truck, new THREE.BoxGeometry(1.7, 1.05, 1.8), tBody, -1.55, 1.02, 0);            // cab
    mesh(truck, new THREE.BoxGeometry(1.5, 0.62, 1.6), M("TruckGlass", "#3e5a74"), -1.55, 1.32, 0);
    mesh(truck, new THREE.BoxGeometry(2.9, 0.28, 1.9), tBed, 0.85, 0.78, 0);              // bed floor
    mesh(truck, new THREE.BoxGeometry(2.9, 0.62, 0.09), tBed, 0.85, 1.2, -0.9);           // bed side far
    mesh(truck, new THREE.BoxGeometry(2.9, 0.62, 0.09), tBed, 0.85, 1.2, 0.9);            // bed side near
    mesh(truck, new THREE.BoxGeometry(0.09, 0.62, 1.9), tBed, 2.28, 1.2, 0);              // bed tail
    for (const [wx, wz] of [[-1.5, -0.95], [-1.5, 0.95], [1.5, -0.95], [1.5, 0.95]] as const) {
      const w = mesh(truck, new THREE.CylinderGeometry(0.46, 0.46, 0.22, 16), tDark, wx, 0.46, wz);
      w.rotation.x = Math.PI / 2;
    }
    // suitcases already stacked on the bed
    mesh(truck, new THREE.BoxGeometry(0.78, 0.3, 0.55), M("Case1", "#6a4a2e"), 0.4, 1.1, -0.3);
    mesh(truck, new THREE.BoxGeometry(0.66, 0.26, 0.48), M("Case2", "#54423a"), 0.45, 1.38, -0.28);
    mesh(truck, new THREE.BoxGeometry(0.7, 0.28, 0.5), M("Case3", "#77603a"), 1.5, 1.08, 0.35);
  }
  // ---------- SET 4: harbour warehouse / copra ----------
  {
    const g = new THREE.Group(); NANI.groups[4] = g; root.add(g);
    ground(g, "#a08b62");
    const b = new Batch();
    const wh = M("Warehouse", "#96795a"), whDark = M("WarehouseDark", "#6a5138");
    b.add(boxGeo(V(0.5, 0, -9.5), V(11, 5.2, -6.5)), wh);                 // warehouse block (east)
    b.add(boxGeo(V(0.5, 5.2, -9.8), V(11.4, 5.9, -6.2)), M("WhRoof", "#7a4a30"));
    b.add(boxGeo(V(1.2, 0, -6.5), V(4.6, 3.6, -6.3)), whDark);           // open loading bay (dark mouth)
    // copra sack piles
    const sack = M("Sack", "#c8a878");
    for (const [sx, sz, ss] of [[-1.5, -4.6, 1], [0.2, -5.2, 0.8], [5.6, -5.4, 1.1], [-2.6, -3.4, 0.7]] as const) {
      const s1 = mesh(g, new THREE.SphereGeometry(0.55 * ss, 12, 9), sack, sx, 0.28 * ss, sz); s1.scale.y = 0.62;
      const s2 = mesh(g, new THREE.SphereGeometry(0.48 * ss, 12, 9), sack, sx + 0.3, 0.62 * ss, sz - 0.2); s2.scale.y = 0.6;
    }
    house(b, -9.0, -7.0, 0.3, 5.5, 4.5, 2.9, 5);
    prop(b, kit, "tree_oak", -7.8, 0, -2.6, 5.0, 1.4); prop(b, kit, "canoe", 8.5, 0.15, 2.8, 2.6, 2.4);
    b.build(g);
    // sea strip far south (+z behind camera is land; sea glints at the east edge)
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(26, 10), M("Sea", "#3f7fa8"));
    sea.rotation.x = -Math.PI / 2; sea.position.set(14, 0.01, -4); g.add(sea);
    // the motor ship KALIO riding at the quay (Bagian 2, Bid. 10-11: she burns with the warehouse)
    const ship = new THREE.Group(); ship.position.set(13.6, 0, -3.4); ship.rotation.y = 0.06; g.add(ship);
    const hullM = M("ShipHull", "#37414a"), deckM = M("ShipDeck", "#6a5138");
    mesh(ship, new THREE.BoxGeometry(6.4, 1.15, 2.0), hullM, 0, 0.62, 0);
    const bow = mesh(ship, new THREE.BoxGeometry(1.7, 1.15, 1.96), hullM, 3.9, 0.62, 0); bow.rotation.y = 0.5;
    mesh(ship, new THREE.BoxGeometry(6.6, 0.16, 2.1), deckM, 0, 1.28, 0);
    mesh(ship, new THREE.BoxGeometry(1.9, 1.35, 1.6), M("ShipCabin", "#d8cba6"), -1.7, 1.95, 0);
    mesh(ship, new THREE.BoxGeometry(1.7, 0.5, 1.4), M("ShipGlass", "#33506b"), -1.7, 2.25, 0);
    const funnel = mesh(ship, new THREE.CylinderGeometry(0.3, 0.34, 1.5, 12), M("ShipFunnel", "#8a3b2e"), -0.5, 2.1, 0);
    funnel.castShadow = true;
    mesh(ship, new THREE.CylinderGeometry(0.31, 0.31, 0.34, 12), M("ShipFunnelTop", "#22201e"), -0.5, 2.8, 0);
    mesh(ship, new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8), M("ShipMast", "#4c4438"), 2.2, 2.4, 0);
    // grass dome west of the warehouse — Nani's vantage in Bid. 11 (floorY in build.ts matches it)
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3.4, 24, 16), M("Dome", "#679c46"));
    dome.scale.set(1, 1.5 / 3.4, 1); dome.position.set(-6.5, 0, 0.5);
    dome.castShadow = true; dome.receiveShadow = true; g.add(dome);
    prop(b, kit, "tree_fat", -8.6, 0, 3.4, 4.6, 0.9);
    b.build(g);
  }
  // ---------- SET 6: Kusno's house interior — the secret meeting ----------
  {
    const g = new THREE.Group(); NANI.groups[6] = g; root.add(g);
    const b = new Batch();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(15, 13), M("RoomFloor", "#8a6242"));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.02, -1.5); floor.receiveShadow = true; g.add(floor);
    b.add(boxGeo(V(-7.2, 0, -6.6), V(7.2, 5.4, -6.3)), M("RoomWall", "#c9a878"));   // back wall
    b.add(boxGeo(V(-7.2, 0, -6.6), V(-6.9, 5.4, 5.5)), M("RoomWall", "#c9a878"));   // west wall
    b.add(boxGeo(V(6.9, 0, -6.6), V(7.2, 5.4, 5.5)), M("RoomWall", "#c9a878"));      // east wall
    b.add(boxGeo(V(-2.2, 2.0, -6.35), V(-0.9, 3.6, -6.28)), M("RoomWin", "#3a4a66")); // shuttered window (night blue)
    // twelve low stools in a circle (radius 2.0 around centre 0,-1.2)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, sx = Math.sin(a) * 2.0, sz = -1.2 + Math.cos(a) * 2.0;
      b.add(boxGeo(V(sx - 0.26, 0, sz - 0.26), V(sx + 0.26, 0.42, sz + 0.26)), M("Stool", "#6a4a2e"));
    }
    // a low central table the hands will stack on in Bagian 2 — designed in from set stage
    b.add(boxGeo(V(-0.55, 0, -1.75), V(0.55, 0.34, -0.65)), M("Table", "#7a5636"));
    b.build(g);
    // hanging lamp: cord + shade + warm bulb + point light
    mesh(g, new THREE.CylinderGeometry(0.018, 0.018, 2.0, 6), M("Cord", "#3a2a18"), 0, 4.4, -1.2);
    const shade = mesh(g, new THREE.CylinderGeometry(0.1, 0.4, 0.3, 16, 1, true), M("LampShade", "#2f5f4a"), 0, 3.35, -1.2);
    shade.castShadow = false;
    lampGlow(g, 0, 3.18, -1.2, false);
  }
  for (const k of Object.keys(NANI.groups)) NANI.groups[Number(k)].visible = false;
};
