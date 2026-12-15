import * as THREE from "three";
import { createCityKit } from "./cityKit.js";
import { DOWNTOWN } from "./layouts.js";

// =====================================
// DOWNTOWN — a reusable neon city you can drop into any three.js project.
//
//   import { loadDowntownCity } from "./maps/downtown.js";
//   const city = loadDowntownCity();
//   scene.add(city.group);            // the whole city is one Group
//   city.colliders                    // THREE.Box3[] for walking collision
//   city.walls                        // meshes that block bullets / line of sight
//   city.lighting                     // suggested sky, fog, light colors for the dusk look
//   city.layout                       // spawn points, roads, plazas (plain numbers)
//
// It only depends on "three" and the files in this folder (cityKit.js, layouts.js).
// =====================================

export const DOWNTOWN_LIGHTING = {
  skyStops: [[0.0, "#0b1033"], [0.35, "#2a1b5c"], [0.6, "#7b3f8f"], [0.8, "#f0787a"], [1.0, "#ffc27a"]],
  background: 0x2a1b5c,
  fog: { color: 0x3b2a5e, density: 0.0055 },
  hemi: { sky: 0x8b7bd8, ground: 0x2b2340, intensity: 1.25 },
  sun: { color: 0xff9a6b, intensity: 1.25, position: [-70, 38, 60] },
  exposure: 1.12,
  bloomStrength: 0.5,
};

export function loadDowntownCity({ layout = DOWNTOWN } = {}) {
  const group = new THREE.Group();
  group.name = "downtown-city";
  const kit = createCityKit(group);
  buildDowntown({ ...kit, layout, group });
  return { group, colliders: kit.colliders, walls: kit.walls, layout, lighting: DOWNTOWN_LIGHTING };
}

// =====================================
// DOWNTOWN MAP BUILDER
// A 200 m x 200 m city grid made only from boxes and planes.
// main.js passes in its helper functions (addBox, addGroundStrip, props...)
// so this file can stay focused on WHERE things go.
//
// three.js ideas used here:
//  - CanvasTexture: we draw a window grid on a 2D <canvas> and use it as a texture.
//  - texture.repeat + RepeatWrapping: tile that window pattern across big walls.
//  - Seeded random: the same "random" city every time you load the game.
// =====================================

// Tiny seeded random generator (mulberry32): same seed = same city layout
function makeRandom(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

// Draw one tile of building windows on a canvas
function makeFacadeTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#ffffff"; // wall (tinted by the material color)
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = "#2b3a4a"; // window glass
  g.fillRect(10, 12, 18, 22);
  g.fillRect(36, 12, 18, 22);
  g.fillStyle = "#9fb4c8"; // glass highlight
  g.fillRect(10, 12, 18, 5);
  g.fillRect(36, 12, 18, 5);
  g.fillStyle = "#d9dee4"; // floor ledge
  g.fillRect(0, 56, 64, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter; // crisp, blocky pixels
  return tex;
}

// Neon billboard: draw an ad on a canvas, show it on a glowing plane.
// MeshBasicMaterial ignores lights, and toneMapped:false lets the bloom pass make it glow.
const AD_TEXTS = [
  ["BLOCK COLA", "#ff3b6b", "#1a0610"],
  ["RUSH FM 99.1", "#38bdf8", "#04121c"],
  ["VOXEL BURGER", "#ffd32a", "#1c1300"],
  ["NEON NIGHTS", "#c084fc", "#12041c"],
  ["CUBE TV", "#2ef2a0", "#021a10"],
  ["PIXEL BANK", "#ff9f1a", "#1c0c00"],
  ["BLOCKRUSH", "#ff7b47", "#14070a"],
  ["SQUARE SHOES", "#f472b6", "#1a0612"],
];
function makeAdTexture([text, color, bg]) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = color;
  g.lineWidth = 8;
  g.strokeRect(8, 8, 240, 112);
  g.fillStyle = color;
  g.font = "900 38px Segoe UI, Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = color;
  g.shadowBlur = 18;
  g.fillText(text, 128, 66, 220);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const BUILDING_COLORS = [0xe7d7c1, 0xc9d6df, 0xd8c3a5, 0xb8c5d6, 0xe2b6a1, 0xcfd8c0, 0xf1e3c8, 0xa9b8c9];

function buildDowntown(ctx) {
  const { layout, addBox, addGroundStrip, mats, buildTree, buildParkedCar, buildStreetLight, buildTrashCan, buildBush } = ctx;
  const rand = makeRandom(1337);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const facade = makeFacadeTexture();
  const adMats = AD_TEXTS.map((ad) => new THREE.MeshBasicMaterial({ map: makeAdTexture(ad), toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6) }));
  const neonColors = [0xff3b6b, 0x38bdf8, 0xffd32a, 0xc084fc, 0x2ef2a0];
  const neonMats = neonColors.map((c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.5), toneMapped: false }));
  const billboardGeom = new THREE.PlaneGeometry(1, 1);
  const group = ctx.group; // billboards are visual only, added straight to the map's scene objects

  // Put a glowing ad on one face of a building. face: "n" | "s" | "e" | "w"
  function addBillboard(cx, cz, w, d, h, face, scale = 1) {
    const bw = Math.min(face === "n" || face === "s" ? w : d, 14) * 0.8 * scale;
    const bh = bw * 0.5;
    const mesh = new THREE.Mesh(billboardGeom, pick(adMats));
    mesh.scale.set(bw, bh, 1);
    const y = Math.min(h - bh / 2 - 1, 6 + rand() * Math.max(1, h - 10));
    const off = 0.08;
    if (face === "s") mesh.position.set(cx, y, cz + d / 2 + off);
    if (face === "n") { mesh.position.set(cx, y, cz - d / 2 - off); mesh.rotation.y = Math.PI; }
    if (face === "e") { mesh.position.set(cx + w / 2 + off, y, cz); mesh.rotation.y = Math.PI / 2; }
    if (face === "w") { mesh.position.set(cx - w / 2 - off, y, cz); mesh.rotation.y = -Math.PI / 2; }
    group.add(mesh);
  }

  // A thin glowing LED strip that wraps a building at one height
  function addNeonStrip(cx, cz, w, d, y) {
    const m = pick(neonMats);
    for (const [px, pz, sw, sd] of [[0, d / 2 + 0.06, w, 0.12], [0, -d / 2 - 0.06, w, 0.12], [w / 2 + 0.06, 0, 0.12, d], [-w / 2 - 0.06, 0, 0.12, d]]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.22, sd), m);
      strip.position.set(cx + px, y, cz + pz);
      group.add(strip);
    }
  }
  const half = layout.half + 1; // wall line
  const R = layout.roadWidth / 2;

  // Each building gets its own material so the window tiles line up with its size
  function addBuilding(cx, cz, w, d, h, faces = null) {
    const tex = facade.clone();
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, Math.round(w / 3.2)), Math.max(1, Math.round(h / 3.4)));
    const mat = new THREE.MeshStandardMaterial({ color: pick(BUILDING_COLORS), map: tex, roughness: 0.85 });
    addBox(cx, h / 2, cz, w, h, d, mat);
    // Roof cap and a small rooftop unit (visual only, no collision)
    addBox(cx, h + 0.15, cz, w + 0.4, 0.3, d + 0.4, mats.warehouseTrim, false, false);
    if (rand() < 0.6) addBox(cx + (rand() - 0.5) * w * 0.4, h + 0.9, cz + (rand() - 0.5) * d * 0.4, 2.4, 1.3, 2.4, mats.steel, false, false);
    // Times-Square look: neon ads and LED strips, more of them near the center
    const nearCenter = Math.hypot(cx, cz) < 45;
    const adFaces = faces || ["n", "s", "e", "w"].filter(() => rand() < (nearCenter ? 0.75 : 0.3));
    for (const f of adFaces) addBillboard(cx, cz, w, d, h, f, nearCenter ? 1.15 : 0.9);
    if (h > 10 && rand() < (nearCenter ? 0.9 : 0.4)) addNeonStrip(cx, cz, w, d, 3.4 + Math.floor(rand() * 3) * 3.4);
  }

  // ---- Ground, roads and lane markings ----
  addGroundStrip(0, 0, 0, half * 2, half * 2, mats.sidewalk);
  for (const x of layout.avenues) {
    addGroundStrip(x, 0.02, 0, layout.roadWidth, half * 2, mats.asphalt);
    for (let z = -half + 4; z < half; z += 8) addGroundStrip(x, 0.03, z, 0.25, 3.2, mats.stripe);
  }
  for (const z of layout.streets) {
    addGroundStrip(0, 0.021, z, half * 2, layout.roadWidth, mats.asphalt);
    // crosswalk bars on each side of every intersection
    for (const x of layout.avenues) {
      for (const side of [-1, 1]) {
        for (let k = -3; k <= 3; k++) addGroundStrip(x + k * 1.2, 0.032, z + side * (R + 1.2), 0.6, 2.0, mats.crosswalk);
      }
    }
  }

  // ---- Perimeter walls ----
  addBox(0, 5, -half - 1, half * 2 + 4, 10, 2, mats.perimeter);
  addBox(0, 5, half + 1, half * 2 + 4, 10, 2, mats.perimeter);
  addBox(-half - 1, 5, 0, 2, 10, half * 2 + 4, mats.perimeter);
  addBox(half + 1, 5, 0, 2, 10, half * 2 + 4, mats.perimeter);

  // Free gaps between roads (the "blocks")
  const xs = layout.avenues;
  const zs = layout.streets;
  const xBands = [];
  for (let i = 0; i < xs.length - 1; i++) xBands.push([xs[i] + R, xs[i + 1] - R]);
  const zBands = [];
  for (let i = 0; i < zs.length - 1; i++) zBands.push([zs[i] + R, zs[i + 1] - R]);

  // ---- City blocks: towers, split buildings with an alley, or small parks ----
  const parkBlocks = new Set(["1,1", "2,2", "0,3", "3,0"]); // a few guaranteed open spaces
  xBands.forEach(([x0, x1], xi) => {
    zBands.forEach(([z0, z1], zi) => {
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const w = x1 - x0 - 3.6; // leave a sidewalk around each block
      const d = z1 - z0 - 3.6;
      const key = `${xi},${zi}`;
      const roll = rand();
      const isCenterBlock = (xi === 1 || xi === 2) && (zi === 1 || zi === 2);
      if (isCenterBlock) {
        // the four towers around the central crossing get big ads facing the square
        const faceX = cx < 0 ? "e" : "w";
        const faceZ = cz < 0 ? "s" : "n";
        addBuilding(cx, cz, w, d, 24 + Math.floor(rand() * 8), [faceX, faceZ, faceX]);
      } else if (parkBlocks.has(key) || roll < 0.12) {
        addGroundStrip(cx, 0.015, cz, w, d, mats.parkGrass);
        for (const [tx, tz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) buildTree(cx + tx * (w / 2 - 2.5), cz + tz * (d / 2 - 2.5), rand() < 0.5);
        // low planters you can crouch behind
        addBox(cx - 3.5, 0.45, cz, 3.2, 0.9, 1.2, mats.brickWall);
        addBox(cx + 3.5, 0.45, cz, 3.2, 0.9, 1.2, mats.brickWall);
        buildBush(cx, cz - 4, 1.1);
        buildBush(cx, cz + 4, 1.1);
      } else if (roll < 0.55) {
        addBuilding(cx, cz, w, d, 12 + Math.floor(rand() * 16));
      } else {
        // two buildings with a 4 m alley between them (a flanking route)
        const bw = (w - 4) / 2;
        addBuilding(cx - (bw / 2 + 2), cz, bw, d, 7 + Math.floor(rand() * 9));
        addBuilding(cx + (bw / 2 + 2), cz, bw, d, 7 + Math.floor(rand() * 9));
        buildTrashCan(cx, cz - d / 2 + 1.2);
      }
    });
  });

  // ---- Outer side bands (beyond the flank avenues): low warehouses with gaps ----
  for (const side of [-1, 1]) {
    const bx0 = Math.abs(xs[xs.length - 1]) + R; // 71
    const bx1 = half - 1;
    const cx = side * (bx0 + bx1) / 2;
    zBands.forEach(([z0, z1]) => {
      const cz = (z0 + z1) / 2;
      addBuilding(cx + side * 2, cz, bx1 - bx0 - 6, z1 - z0 - 6, 6 + Math.floor(rand() * 3));
    });
  }

  // ---- Street cover: parked cars and short concrete barriers, kept off the road center ----
  // lots of yellow taxis, plus a few other cars
  const carColors = [0xf5c518, 0xf5c518, 0xf5c518, 0xf5c518, 0xe74c3c, 0x2980b9, 0x2c3e50, 0xecf0f1];
  for (const x of xs) {
    for (let i = 0; i < zs.length - 1; i++) {
      const z0 = zs[i] + R;
      const z1 = zs[i + 1] - R;
      const zm = (z0 + z1) / 2;
      const s = rand() < 0.5 ? -1 : 1;
      // keep the menu camera's view (avenue 0, north block) uncluttered
      if (!(x === 0 && zm > -25 && zm < -5)) buildParkedCar(x + s * 3.6, zm + (rand() - 0.5) * 6, pick(carColors), 0);
      addBox(x - s * 2.6, 0.45, zm + s * 4.5, 0.6, 0.9, 3.0, mats.plazaStone);
    }
    // street lights along every avenue
    for (let z = -half + 12; z < half - 8; z += 28) buildStreetLight(x + R + 0.6, z, -1);
  }
  for (const z of zs) {
    for (let i = 0; i < xs.length - 1; i++) {
      const x0 = xs[i] + R;
      const x1 = xs[i + 1] - R;
      const xm = (x0 + x1) / 2;
      const s = rand() < 0.5 ? -1 : 1;
      buildParkedCar(xm + (rand() - 0.5) * 6, z + s * 3.6, pick(carColors), Math.PI / 2);
      addBox(xm - s * 4.5, 0.45, z - s * 2.6, 3.0, 0.9, 0.6, mats.plazaStone);
    }
  }
  // crates on block corners (sidewalk cover)
  for (const x of xs) {
    for (const z of zs) {
      if (rand() < 0.55) addBox(x + (rand() < 0.5 ? -1 : 1) * (R + 1.0), 0.6, z + (rand() < 0.5 ? -1 : 1) * (R + 1.0), 1.2, 1.2, 1.2, mats.porch);
    }
  }

  // ---- Team bases: an open plaza with low walls around each flag ----
  for (const [hx, hz, mat] of [
    [layout.ctf.blueHome[0], layout.ctf.blueHome[1], mats.tankStripe],
    [layout.ctf.redHome[0], layout.ctf.redHome[1], mats.tankBand],
  ]) {
    addGroundStrip(hx, 0.025, hz, 30, 22, mats.plazaStone);
    for (const [ox, oz, w, d] of [[-9, -6, 6, 0.7], [9, -6, 6, 0.7], [-9, 6, 6, 0.7], [9, 6, 6, 0.7], [-13, 0, 0.7, 6], [13, 0, 0.7, 6]]) {
      addBox(hx + ox, 0.6, hz + oz, w, 1.2, d, mats.perimeter);
    }
    addBox(hx - 20, 0.6, hz, 1.4, 1.2, 1.4, mat);
    addBox(hx + 20, 0.6, hz, 1.4, 1.2, 1.4, mat);
  }
}
