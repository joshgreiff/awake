import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  CLEARING_RADIUS,
  ColliderGrid,
  LOG_CENTER_HEIGHT,
  LOG_RADIUS,
  POND,
  SEATS,
  heightAt,
  openingMask,
  seatAngle,
  seatAxis,
  treeExcluded,
  treeLean,
} from './layout';
import { hash2, mulberry32, smoothstep } from './noise';

/** Trees closer than this to the fire cast firelight shadows. */
const SHADOW_RADIUS = 22;

export function jitterVertices(geo: BufferGeometry, amount: number, seed: number): BufferGeometry {
  const pos = geo.attributes.position as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const kx = Math.round(x * 1000);
    const ky = Math.round(y * 1000);
    const kz = Math.round(z * 1000);
    const h1 = hash2(kx + kz * 7, ky, seed) - 0.5;
    const h2 = hash2(kz - kx * 3, ky, seed + 5) - 0.5;
    const h3 = hash2(kx, kz + ky * 11, seed + 9) - 0.5;
    pos.setXYZ(i, x + h1 * amount, y + h3 * amount * 0.6, z + h2 * amount);
  }
  geo.computeVertexNormals();
  return geo;
}

function tieredCrown(tiers: { r: number; h: number; y: number }[], seed: number, jitter: number, distant: boolean): BufferGeometry {
  // Each pair of rim samples defines one swept branch tip and the recess beside it.
  const random = mulberry32(seed * 111);
  const vertices: number[] = [];
  const indices: number[] = [];
  tiers.forEach(({ r, h, y }, layer) => {
    const phase = seed + layer * 2.4;
    const n = distant ? 10 : 2 * Math.max(6, Math.round(6 + 2.5 * r));
    const start = vertices.length / 3;
    const top = y + h * 0.5;
    vertices.push(jitter * (random() - 0.5), top, jitter * (random() - 0.5));
    for (let k = 0; k < n; k++) {
      const a = phase + (k + (random() - 0.5) * 0.4) * Math.PI * 2 / n;
      const tip = k % 2 === 0;
      const len = r * (tip ? 0.83 + random() * 0.29 : 0.47 + random() * 0.16);
      const fall = h * (tip ? 0.88 + random() * 0.15 : 0.68 + random() * 0.09);
      if (!distant) vertices.push(Math.sin(a - 0.09) * len * 0.52, top - fall * 0.68, Math.cos(a - 0.09) * len * 0.52);
      vertices.push(Math.sin(a) * len, top - fall, Math.cos(a) * len);
    }
    const base = vertices.length / 3;
    vertices.push(0, y - h * 0.19, 0);
    for (let k = 0; k < n; k++) {
      if (distant) {
        const a = start + 1 + k, b = start + 1 + ((k + 1) % n);
        indices.push(start,a,b,base,b,a);
        continue;
      }
      const a = start + 1 + 2 * k;
      const b = start + 1 + 2 * ((k + 1) % n);
      indices.push(start,a,b, a,a+1,b, b,a+1,b+1, base,b+1,a+1);
    }
  });
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Broad leaves fold along a raised midrib and arc back down at the ends.
function understory(): BufferGeometry {
  const random = mulberry32(981);
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < 23; i++) {
    const a = i * 2.4 + random() * 0.25;
    const r = 0.26 + random() * 0.66;
    const h = 1.35 - r + random() * 0.3;
    const w = 0.065 + 0.09 * random();
    const start = vertices.length / 3;
    for (const [t, lift, offset] of [[0,-0.33,0],[0.56,0.82,-w],[0.52,1,0],[0.56,0.82,w],[1,0.7,0]]) {
      vertices.push(Math.sin(a)*r*t + Math.cos(a)*offset, h*lift, Math.cos(a)*r*t - Math.sin(a)*offset);
    }
    for (const n of [0,1,2,0,2,3,1,4,2,2,4,3]) indices.push(start+n);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function trunk(rTop: number, rBottom: number, height: number, sides = 10): BufferGeometry {
  const g = new CylinderGeometry(rTop, rBottom, height, sides, 1, true);
  g.translate(0, height / 2 - 0.1, 0);
  return g;
}

function birchCrown(distant: boolean): BufferGeometry {
  const blobs = [
    [0, 5.4, 0, 1.2],
    [1.05, 6.1, 0.35, 1.0],
    [-0.95, 6.0, -0.45, 1.05],
    [0.15, 7.3, 0.2, 0.85],
    [0.7, 4.8, -0.85, 0.8],
    [-0.55, 5.0, 0.9, 0.8],
    [-0.2, 6.6, -1.0, 0.75],
    [0.9, 7.0, -0.2, 0.7],
  ];
  const parts = blobs.map(([x, y, z, r]) => {
    const g = new IcosahedronGeometry(r * 0.85, distant ? 0 : 1);
    g.scale(1, 0.75, 1);
    g.translate(x * 0.7, 5.9 + (y - 5.9) * 0.8, z * 0.7);
    return g;
  });
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return jitterVertices(merged, 0.19, 61);
}

function snagGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [trunk(0.05, 0.22, 9.2, 6)];
  const branches = [
    [4.2, 0.3, 2.0, 1.1],
    [5.4, 2.4, 1.6, 1.0],
    [6.3, 4.3, 1.8, 1.2],
    [7.2, 1.2, 1.3, 0.9],
    [3.4, 3.6, 1.2, 1.25],
  ];
  for (const [y, yaw, len, tilt] of branches) {
    const b = new CylinderGeometry(0.02, 0.06, len, 5, 1, true);
    b.translate(0, len / 2, 0);
    b.rotateZ(-tilt);
    b.rotateY(yaw);
    b.translate(0, y, 0);
    parts.push(b);
  }
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return jitterVertices(merged, 0.05, 71);
}

type SpeciesId = 'pine' | 'spruce' | 'fir' | 'birch' | 'snag';

interface Species {
  crown: BufferGeometry | null;
  trunk: BufferGeometry;
  crownMat: Material | null;
  trunkMat: Material;
  trunkRadius: number;
  crownColor(c: Color, rng: () => number): void;
  trunkColor(c: Color, rng: () => number): void;
}

interface TreePlacement {
  species: SpeciesId;
  x: number;
  z: number;
  s: number;
  sy: number;
  rot: number;
}

function buildSpecies(distant = false): Record<SpeciesId, Species> {
  const crownMat = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const barkMat = new MeshLambertMaterial({ color: 0xffffff });
  const conifer = (c: Color, rng: () => number) =>
    c.setHSL(0.385 + rng() * 0.09, 0.26 + rng() * 0.16, 0.075 + rng() * 0.045);
  const bark = (c: Color, rng: () => number) => c.set('#3a2c22').multiplyScalar(0.85 + rng() * 0.3);

  return {
    pine: {
      crown: tieredCrown(
        [
          { r: 2.1, h: 3.8, y: 3.1 },
          { r: 1.65, h: 3.2, y: 4.9 },
          { r: 1.15, h: 2.8, y: 6.6 },
          { r: 0.6, h: 1.8, y: 7.9 },
        ],
        3,
        0.32, distant,
      ),
      trunk: trunk(0.14, 0.26, 2.8),
      crownMat,
      trunkMat: barkMat,
      trunkRadius: 0.28,
      crownColor: conifer,
      trunkColor: bark,
    },
    spruce: {
      crown: tieredCrown(
        Array.from({ length: 6 }, (_, i) => ({ r: 1.5 - i * 0.21, h: 2.3, y: 2.3 + i * 1.35 })),
        7,
        0.22, distant,
      ),
      trunk: trunk(0.12, 0.22, 2.8),
      crownMat,
      trunkMat: barkMat,
      trunkRadius: 0.24,
      crownColor: (c, rng) => c.setHSL(0.45 + rng() * 0.06, 0.22 + rng() * 0.12, 0.065 + rng() * 0.035),
      trunkColor: bark,
    },
    fir: {
      crown: tieredCrown(
        [
          { r: 2.7, h: 3.4, y: 2.5 },
          { r: 2.1, h: 3.0, y: 4.0 },
          { r: 1.4, h: 2.6, y: 5.4 },
        ],
        11,
        0.38, distant,
      ),
      trunk: trunk(0.16, 0.3, 2.2),
      crownMat,
      trunkMat: barkMat,
      trunkRadius: 0.3,
      crownColor: (c, rng) => c.setHSL(0.3 + rng() * 0.08, 0.3 + rng() * 0.15, 0.08 + rng() * 0.04),
      trunkColor: bark,
    },
    birch: {
      crown: birchCrown(distant),
      trunk: jitterVertices(trunk(0.07, 0.14, 7.6, 6), 0.04, 81),
      crownMat,
      trunkMat: barkMat,
      trunkRadius: 0.14,
      crownColor: (c, rng) => c.setHSL(0.2 + rng() * 0.06, 0.36 + rng() * 0.12, 0.13 + rng() * 0.05),
      trunkColor: (c, rng) => {
        const v = 0.48 + rng() * 0.12;
        c.setRGB(v * 0.96, v * 0.96, v * 0.9);
      },
    },
    snag: {
      crown: null,
      trunk: snagGeometry(),
      crownMat: null,
      trunkMat: barkMat,
      trunkRadius: 0.22,
      crownColor: () => undefined,
      trunkColor: (c, rng) => {
        const v = 0.16 + rng() * 0.05;
        c.setRGB(v, v * 0.95, v * 0.88);
      },
    },
  };
}

function pickSpecies(r: number, open: number, rng: () => number): SpeciesId {
  const u = rng();
  if (open > 0.12 && open < 0.85 && u < 0.14) return 'snag';
  if (r < CLEARING_RADIUS + 9) {
    if (u < 0.38) return 'pine';
    if (u < 0.62) return 'fir';
    if (u < 0.86) return 'birch';
    return 'spruce';
  }
  if (u < 0.04) return 'snag';
  if (u < 0.42) return 'pine';
  if (u < 0.78) return 'spruce';
  if (u < 0.93) return 'fir';
  return 'birch';
}

export interface ForestBuild {
  group: Group;
  treeCount: number;
}

export function createForest(colliders: ColliderGrid): ForestBuild {
  const rng = mulberry32(4242);
  const group = new Group();
  group.name = 'forest';
  const species = buildSpecies();
  const backdrop = buildSpecies(true);

  colliders.add({ x: POND.x, z: POND.z, r: POND.r * 0.82 });

  // Hand-placed trees: an old giant pine framing the moon, and a few that step into the clearing.
  const special: (TreePlacement & { clear: number })[] = [
    { species: 'pine', x: -13.4, z: -9.6, s: 2.05, sy: 2.3, rot: 0.4, clear: 5 },
    { species: 'birch', x: -9.6, z: 6.4, s: 1.15, sy: 1.1, rot: 1.2, clear: 2.4 },
    { species: 'birch', x: -8.4, z: 8.3, s: 0.9, sy: 0.95, rot: 2.6, clear: 2 },
    { species: 'pine', x: 10.8, z: 3.2, s: 1.05, sy: 1.15, rot: 2.2, clear: 2.6 },
    { species: 'fir', x: 8.6, z: -9.6, s: 0.95, sy: 1.0, rot: 0.9, clear: 3 },
    { species: 'birch', x: 12.6, z: -5.4, s: 1.0, sy: 1.1, rot: 4.0, clear: 2 },
    { species: 'snag', x: 11.2, z: -17.5, s: 1.1, sy: 1.15, rot: 1.7, clear: 1.5 },
  ];

  const trees: TreePlacement[] = special.map((t) => ({
    species: t.species,
    x: t.x,
    z: t.z,
    s: t.s,
    sy: t.sy,
    rot: t.rot,
  }));
  const cell = 2.7;
  const maxR = 88;
  for (let gx = -maxR; gx <= maxR; gx += cell) {
    for (let gz = -maxR; gz <= maxR; gz += cell) {
      const x = gx + (rng() - 0.5) * cell * 0.95;
      const z = gz + (rng() - 0.5) * cell * 0.95;
      const r = Math.hypot(x, z);
      if (r > maxR) continue;
      const open = openingMask(x, z);
      let p = smoothstep(CLEARING_RADIUS - 0.5, CLEARING_RADIUS + 4.5, r);
      p *= 1 - open * (1 - smoothstep(58, 80, r) * 0.35);
      p *= 0.72;
      const u = rng();
      const sp = pickSpecies(r, open, rng);
      if (u > p && !(sp === 'snag' && u < p + 0.05)) continue;
      if (special.some((t) => Math.hypot(t.x - x, t.z - z) < t.clear)) continue;
      if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 3) continue;
      const edge = 1 - smoothstep(CLEARING_RADIUS, CLEARING_RADIUS + 10, r);
      const s = 0.75 + rng() * 0.6 + edge * 0.15;
      trees.push({ species: sp, x, z, s, sy: s * (0.85 + rng() * 0.4), rot: rng() * Math.PI * 2 });
    }
  }

  const m = new Matrix4();
  const q = new Quaternion();
  const e = new Euler();
  const p = new Vector3();
  const s = new Vector3();
  const c = new Color();
  const leanAxis = new Vector3();
  const leanQ = new Quaternion();
  // Colliders of trees left out of the gaps; only used so later placement checks match.
  const ghosts = new ColliderGrid();
  const placementBlocked = (x: number, z: number, pad: number) =>
    colliders.blocked(x, z, pad) || ghosts.blocked(x, z, pad);

  for (const id of Object.keys(species) as SpeciesId[]) {

    const list = trees.filter((t) => t.species === id);
    for (const [min, max] of [[0, SHADOW_RADIUS], [SHADOW_RADIUS, 46], [46, Infinity]]) {
      const near = min === 0;
      const sp = min === 46 ? backdrop[id] : species[id];
      const items = list.filter((t) => {
        const radius = Math.hypot(t.x, t.z);
        return radius >= min && radius < max;
      });
      if (items.length === 0) continue;
      const trunks = new InstancedMesh(sp.trunk, sp.trunkMat, items.length);
      const crowns = sp.crown && sp.crownMat ? new InstancedMesh(sp.crown, sp.crownMat, items.length) : null;
      // Trees in the hollow/trail gaps still draw their random numbers so every other
      // tree, rock and shrub keeps exactly the placement it had before those areas existed.
      let placed = 0;
      items.forEach((t) => {
        e.set((rng() - 0.5) * 0.06, t.rot, (rng() - 0.5) * 0.06);
        sp.trunkColor(c, rng);
        const trunkColor = c.clone();
        if (crowns) sp.crownColor(c, rng);
        if (treeExcluded(t.x, t.z)) {
          ghosts.add({ x: t.x, z: t.z, r: sp.trunkRadius * t.s + 0.15 });
          return;
        }
        q.setFromEuler(e);
        const lean = treeLean(t.x, t.z);
        const tilt = Math.hypot(lean.x, lean.z);
        if (tilt > 1e-3) {
          leanAxis.set(lean.z / tilt, 0, -lean.x / tilt);
          leanQ.setFromAxisAngle(leanAxis, tilt);
          q.premultiply(leanQ);
        }
        p.set(t.x, heightAt(t.x, t.z) - 0.2, t.z);
        s.set(t.s, t.sy, t.s);
        m.compose(p, q, s);
        trunks.setMatrixAt(placed, m);
        trunks.setColorAt(placed, trunkColor);
        if (crowns) {
          crowns.setMatrixAt(placed, m);
          crowns.setColorAt(placed, c);
        }
        placed++;
        colliders.add({ x: t.x, z: t.z, r: sp.trunkRadius * t.s + 0.15 });
      });
      trunks.count = placed;
      if (crowns) crowns.count = placed;
      for (const mesh of crowns ? [trunks, crowns] : [trunks]) {
        mesh.computeBoundingSphere();
        mesh.castShadow = near;
        mesh.receiveShadow = near;
        group.add(mesh);
      }
    }
  }

  const rockMat = new MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const rockGeo = jitterVertices(new DodecahedronGeometry(0.6, 1), 0.085, 33);

  // A small cairn by the pond: someone was here before you.
  const cairnX = POND.x + POND.r + 1.3;
  const cairnZ = POND.z + 0.8;
  let cy = heightAt(cairnX, cairnZ) - 0.05;
  const cairnStones = [
    [0.62, 0.3],
    [0.5, 0.26],
    [0.4, 0.22],
    [0.3, 0.2],
    [0.2, 0.16],
  ];
  cairnStones.forEach(([w, h], i) => {
    const stone = new Mesh(rockGeo, rockMat.clone());
    (stone.material as MeshLambertMaterial).color.setRGB(0.19 - i * 0.012, 0.185 - i * 0.012, 0.175 - i * 0.01);
    stone.scale.set(w, h, w * (0.85 + rng() * 0.3));
    stone.rotation.set((rng() - 0.5) * 0.25, rng() * 6.28, (rng() - 0.5) * 0.25);
    stone.position.set(cairnX + (rng() - 0.5) * 0.06, cy + h * 0.55, cairnZ + (rng() - 0.5) * 0.06);
    cy += h * 0.95;
    stone.castShadow = true;
    group.add(stone);
  });
  colliders.add({ x: cairnX, z: cairnZ, r: 0.5 });

  // Low shrubs along the edge and under the trees.
  const shrubGeo = understory();
  const shrubCount = 130;
  const shrubs = new InstancedMesh(
    shrubGeo,
    new MeshLambertMaterial({ color: 0xffffff, side: DoubleSide, flatShading: true }),
    shrubCount,
  );
  let placedShrubs = 0;
  for (let i = 0; i < shrubCount * 4 && placedShrubs < shrubCount; i++) {
    const a = rng() * Math.PI * 2;
    const r = CLEARING_RADIUS - 2.5 + rng() * 16;
    const x = Math.sin(a) * r;
    const z = -Math.cos(a) * r;
    if (openingMask(x, z) > 0.5 && r < 24) continue;
    if (placementBlocked(x, z, 0.3)) continue;
    const sc = 0.35 + rng() * 0.5;
    e.set(0, rng() * 6.28, 0);
    q.setFromEuler(e);
    p.set(x, heightAt(x, z) + sc * 0.15, z);
    s.set(sc * (1 + rng() * 0.6), sc * (0.55 + rng() * 0.3), sc * (1 + rng() * 0.6));
    if (treeExcluded(x, z)) s.setScalar(0);
    m.compose(p, q, s);
    shrubs.setMatrixAt(placedShrubs, m);
    c.setHSL(0.27 + rng() * 0.1, 0.3 + rng() * 0.15, 0.055 + rng() * 0.035);
    shrubs.setColorAt(placedShrubs, c);
    placedShrubs++;
  }
  shrubs.count = placedShrubs;
  shrubs.computeBoundingSphere();
  shrubs.castShadow = true;
  shrubs.receiveShadow = true;
  group.add(shrubs);

  // Scattered boulders, plus a few half-sunk stones around the pond rim.
  const rockCount = 32;
  const rocks = new InstancedMesh(rockGeo, rockMat, rockCount);
  let placedRocks = 0;
  const placeRock = (x: number, z: number, sc: number, sink: number) => {
    e.set((rng()-0.5)*0.42, rng()*6.28, (rng()-0.5)*0.48);
    q.setFromEuler(e);
    p.set(x, heightAt(x, z) + sc * sink, z);
    s.set(sc * (0.9 + rng() * 0.5), sc * (0.5 + rng() * 0.35), sc * (0.9 + rng() * 0.5));
    if (treeExcluded(x, z)) s.setScalar(0);
    m.compose(p, q, s);
    rocks.setMatrixAt(placedRocks, m);
    const g = 0.12 + rng() * 0.06;
    c.setRGB(g, g * 0.97, g * 0.93);
    rocks.setColorAt(placedRocks, c);
    placedRocks++;
  };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.6;
    const rr = POND.r * (0.92 + rng() * 0.12);
    placeRock(POND.x + Math.sin(a) * rr, POND.z + Math.cos(a) * rr, 0.3 + rng() * 0.35, -0.05);
  }
  for (let i = 0; i < rockCount * 6 && placedRocks < rockCount; i++) {
    const a = rng() * Math.PI * 2;
    const r = 6 + rng() * 24;
    const x = Math.sin(a) * r;
    const z = -Math.cos(a) * r;
    if (placementBlocked(x, z, 0.8)) continue;
    const sc = 0.4 + Math.pow(rng(), 2) * 1.5;
    placeRock(x, z, sc, 0.035);
    if (sc > 0.7) {
      const rock = { x, z, r: sc * 0.6 };
      if (treeExcluded(x, z)) ghosts.add(rock);
      else colliders.add(rock);
    }
  }
  rocks.count = placedRocks;
  rocks.computeBoundingSphere();
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  group.add(rocks);

  // Two logs to sit on, angled toward the fire.
  const logMat = new MeshLambertMaterial({ color: '#533e2c' });
  const logGeo = jitterVertices(new CylinderGeometry(0.27, LOG_RADIUS, 2.6, 15, 1), 0.03, 44);
  for (const seat of SEATS) {
    const log = new Mesh(logGeo, logMat);
    log.scale.set(1, seat.len / 2.6, 1);
    log.rotation.set(0, seatAngle(seat), Math.PI / 2, 'YXZ');
    log.position.set(seat.x, heightAt(seat.x, seat.z) + LOG_CENTER_HEIGHT, seat.z);
    log.castShadow = true;
    log.receiveShadow = true;
    group.add(log);
    const axis = seatAxis(seat);
    for (const t of [-0.38, 0, 0.38]) {
      colliders.add({ x: seat.x + axis.x * t * seat.len, z: seat.z + axis.z * t * seat.len, r: 0.42 });
    }
  }

  return { group, treeCount: trees.length };
}
