import * as THREE from "three";

// =====================================
// CITY KIT — reusable building blocks for any three.js project
// Everything here only needs "three". It knows nothing about Block Rush.
//
// createCityKit(group) gives you helpers that:
//   - add meshes to `group` (a THREE.Group you add to your scene)
//   - record a collision box (THREE.Box3) for solid things in `colliders`
//   - record meshes that block bullets/sight in `walls` (use with a Raycaster)
// =====================================

export function createCityMaterials() {
  const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, ...extra });
  return {
    sidewalk: std(0xd8dee4, { flatShading: false, roughness: 0.82 }),
    asphalt: std(0x3b4148, { flatShading: false, roughness: 0.88 }),
    parkGrass: std(0x68ab54, { flatShading: false, roughness: 0.88 }),
    plazaStone: std(0xd0d7de, { flatShading: false, roughness: 0.82 }),
    stripe: std(0xd4a514, { flatShading: false }),
    crosswalk: std(0xcfd4da, { flatShading: false, roughness: 0.8 }),
    perimeter: std(0x8d99a6),
    brickWall: std(0xd98a7c),
    warehouseTrim: std(0x64748b),
    steel: std(0x475569, { metalness: 0.45, roughness: 0.45 }),
    porch: std(0xb0b8c1),
    tankStripe: std(0x0284c7),
    tankBand: std(0xef4444),
    trunk: std(0x6d4c41),
    leaves: std(0x2ecc71),
    leavesDark: std(0x219a52),
    bush: std(0x27ae60),
    poleDark: std(0x27303f),
    lampGlow: new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffd166, emissiveIntensity: 2.6, toneMapped: false }),
    trashCan: std(0x475569),
    tire: std(0x1e2229),
    glass: std(0x7dd3fc, { flatShading: false, roughness: 0.2 }),
  };
}

export function createCityKit(group, mats = createCityMaterials()) {
  const colliders = [];
  const walls = [];

  // A box. solid = you can't walk through it. blockSight = bullets/line-of-sight stop at it.
  function addBox(x, y, z, w, h, d, mat, solid = true, blockSight = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (solid) {
      mesh.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mesh);
      // shrink slightly so players can hug walls without snagging
      box.min.x += 0.12;
      box.max.x -= 0.12;
      box.min.z += 0.12;
      box.max.z -= 0.12;
      colliders.push(box);
      if (blockSight) walls.push(mesh);
    }
    return mesh;
  }

  // A flat ground piece (roads, grass, plazas)
  function addGroundStrip(x, y, z, w, d, mat) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(x, y, z);
    plane.receiveShadow = true;
    group.add(plane);
    return plane;
  }

  // Trees and lights have no collision so they never trap players or bots
  function buildTree(x, z, isPine = true) {
    const t = new THREE.Group();
    t.position.set(x, 0, z);
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2, 0.4), mats.trunk);
    trunk.position.y = 1;
    trunk.castShadow = true;
    t.add(trunk);
    if (isPine) {
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.6 - i * 0.4, 1.6, 6), i % 2 ? mats.leaves : mats.leavesDark);
        cone.position.y = 2.2 + i * 0.9;
        cone.castShadow = true;
        t.add(cone);
      }
    } else {
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2, 2.4), mats.leaves);
      top.position.y = 3;
      top.castShadow = true;
      t.add(top);
    }
    group.add(t);
  }

  function buildStreetLight(x, z, armDirX = 1) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 6, 0.18), mats.poleDark);
    pole.position.set(x, 3, z);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 0.14), mats.poleDark);
    arm.position.set(x + armDirX * 0.75, 5.95, z);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.16, 0.34), mats.lampGlow);
    lamp.position.set(x + armDirX * 1.45, 5.82, z);
    group.add(pole, arm, lamp);
  }

  function buildTrashCan(x, z) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.9, 10), mats.trashCan);
    can.position.set(x, 0.45, z);
    can.castShadow = true;
    group.add(can);
  }

  function buildBush(x, z, scale = 1) {
    for (const [ox, oz, s] of [[0, 0, 1], [0.5, 0.3, 0.7], [-0.45, -0.25, 0.75]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.1 * s * scale, 0.9 * s * scale, 1.1 * s * scale), mats.bush);
      b.position.set(x + ox * scale, 0.45 * s * scale, z + oz * scale);
      b.castShadow = true;
      group.add(b);
    }
  }

  // A blocky car (solid). Yellow cars get a little "TAXI" roof sign.
  function buildParkedCar(x, z, bodyHex, angleY = 0) {
    const car = new THREE.Group();
    car.position.set(x, 0, z);
    car.rotation.y = angleY;
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyHex, flatShading: true, roughness: 0.5, metalness: 0.2 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 4.2), bodyMat);
    body.position.y = 0.7;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.65, 2.2), mats.glass);
    cabin.position.set(0, 1.38, -0.2);
    car.add(body, cabin);
    for (const [wx, wz] of [[-0.95, 1.3], [0.95, 1.3], [-0.95, -1.3], [0.95, -1.3]]) {
      const wheel = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 0.6), mats.tire);
      wheel.position.set(wx, 0.3, wz);
      car.add(wheel);
    }
    if (bodyHex === 0xf5c518) {
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.22, 0.3),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.8, 0.8), toneMapped: false })
      );
      sign.position.set(0, 1.82, -0.2);
      car.add(sign);
    }
    car.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
    group.add(car);
    // Collision: an axis-aligned box around the car's footprint
    const alongX = Math.abs(Math.sin(angleY)) > 0.5;
    const hw = alongX ? 2.1 : 0.95;
    const hd = alongX ? 0.95 : 2.1;
    colliders.push(new THREE.Box3(new THREE.Vector3(x - hw, 0, z - hd), new THREE.Vector3(x + hw, 1.7, z + hd)));
    walls.push(body);
  }

  return { group, mats, colliders, walls, addBox, addGroundStrip, buildTree, buildStreetLight, buildTrashCan, buildBush, buildParkedCar };
}
