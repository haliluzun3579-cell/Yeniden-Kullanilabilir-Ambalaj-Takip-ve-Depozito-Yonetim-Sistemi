import * as THREE from "three";
import { addYard } from "./logisticsYard";
import { addWinterDecor } from "./winterDecor";

/**
 * Curved road ribbon lying flat at a given Y height along a CatmullRomCurve3.
 */
function buildRoadRibbon(curve, width, segments, y, material) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const half = width * 0.5;

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t);
    curve.getTangentAt(t, tangent);
    tangent.y = 0;
    tangent.normalize();
    side.crossVectors(up, tangent).normalize();

    positions.push(pt.x - side.x * half, y, pt.z - side.z * half, pt.x + side.x * half, y, pt.z + side.z * half);
    uvs.push(0, t * 8, 1, t * 8);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Minimal architectural tree for diorama scale.
 */
function createTree(scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.09, 0.45, 7),
    new THREE.MeshStandardMaterial({ color: 0x3b3330, roughness: 0.9 }),
  );
  trunk.position.y = 0.22;
  trunk.castShadow = true;
  g.add(trunk);

  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x1a383a,
    roughness: 0.78,
    metalness: 0.05,
  });
  const low = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 8), foliageMat);
  low.position.y = 0.72;
  low.castShadow = true;
  low.receiveShadow = true;
  g.add(low);

  const top = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.65, 8), foliageMat);
  top.position.y = 1.12;
  top.castShadow = true;
  g.add(top);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Reusable Euro pallet stacked with miniature RTI crates, carboys, or drums.
 */
function createPalletStack(type = "crate", layers = 2) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8b6a4a, roughness: 0.88 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.1, 0.68), wood);
  base.position.y = 0.05;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  if (type === "crate") {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.16,
      roughness: 0.45,
      metalness: 0.12,
    });
    for (let l = 0; l < layers; l++) {
      for (const ox of [-0.21, 0.21]) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.56), mat);
        box.position.set(ox, 0.21 + l * 0.24, 0);
        box.castShadow = true;
        box.receiveShadow = true;
        g.add(box);
      }
    }
  } else if (type === "carboy") {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.22,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.88,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.4 });
    for (const ox of [-0.2, 0.2]) {
      for (const oz of [-0.15, 0.15]) {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.34, 10), mat);
        body.position.set(ox, 0.27, oz);
        body.castShadow = true;
        g.add(body);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), capMat);
        cap.position.set(ox, 0.46, oz);
        g.add(cap);
      }
    }
  } else {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      emissive: 0x4338ca,
      emissiveIntensity: 0.15,
      roughness: 0.35,
      metalness: 0.55,
    });
    for (const ox of [-0.2, 0.2]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.52, 12), mat);
      drum.position.set(ox, 0.36, 0);
      drum.castShadow = true;
      g.add(drum);
    }
  }
  return g;
}

/**
 * Miniature 3D Cargo Truck carrying visible RTI items inside a sleek semi-open trailer.
 */
function createCargoTruck(accentHex = 0x38bdf8, isReturnVan = false, truckIndex = 0) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isReturnVan ? 0x24846c : 0x2d71aa,
    roughness: 0.42,
    metalness: 0.35,
  });
  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x090c12, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.7 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: accentHex,
    emissiveIntensity: 0.32,
    roughness: 0.15,
    metalness: 0.8,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });

  const len = isReturnVan ? 1.55 : 2.05;
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, len), chassisMat);
  chassis.position.set(0, 0.22, 0);
  chassis.castShadow = true;
  g.add(chassis);

  // Trailer / cargo bed
  const cargoLen = isReturnVan ? 0.92 : 1.32;
  const cargoZ = isReturnVan ? -0.22 : -0.32;
  const cargoFloor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, cargoLen), chassisMat);
  cargoFloor.position.set(0, 0.3, cargoZ);
  g.add(cargoFloor);

  // Side transparent-ish ribbed container frame so cargo is visibly recognizable
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.35,
    metalness: 0.45,
    transparent: true,
    opacity: 0.26,
  });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.56, cargoLen), railMat);
  shell.position.set(0, 0.62, cargoZ);
  g.add(shell);

  // Roof cap + accent telemetry strip
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, cargoLen + 0.02), bodyMat);
  roof.position.set(0, 0.92, cargoZ);
  roof.castShadow = true;
  g.add(roof);

  const roofStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, cargoLen * 0.72), accentMat);
  roofStrip.position.set(0, 0.96, cargoZ);
  g.add(roofStrip);

  // Visible RTI crates inside trailer
  const crateColors = isReturnVan ? [0x10b981, 0x34d399] : [0x10b981, 0x38bdf8, 0x818cf8];
  const slotCount = isReturnVan ? 2 : 3;
  for (let i = 0; i < slotCount; i++) {
    const cMat = new THREE.MeshStandardMaterial({
      color: crateColors[i % crateColors.length],
      emissive: crateColors[i % crateColors.length],
      emissiveIntensity: 0.22,
      roughness: 0.4,
    });
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.3), cMat);
    crate.position.set(0, 0.52, cargoZ - (slotCount - 1) * 0.18 + i * 0.36);
    g.add(crate);
  }

  // Cab (facing +Z so lookAt aims nose forward)
  const cabZ = isReturnVan ? 0.5 : 0.66;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.58, 0.58), bodyMat);
  cab.position.set(0, 0.54, cabZ);
  cab.castShadow = true;
  g.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.24, 0.05), glassMat);
  windshield.position.set(0, 0.64, cabZ + 0.29);
  g.add(windshield);

  // Headlights (+Z front)
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.2,
  });
  for (const ox of [-0.24, 0.24]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.04), headMat);
    hl.position.set(ox, 0.38, cabZ + 0.3);
    g.add(hl);
  }

  // Taillights (-Z rear)
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.5,
  });
  for (const ox of [-0.28, 0.28]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.04), tailMat);
    tl.position.set(ox, 0.32, cargoZ - cargoLen * 0.5 - 0.01);
    g.add(tl);
  }

  // Wheels
  const wheelZ = isReturnVan ? [-0.45, 0.45] : [-0.68, -0.25, 0.62];
  for (const wz of wheelZ) {
    for (const wx of [-0.41, 0.41]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12), tireMat);
      tire.rotation.z = Math.PI * 0.5;
      tire.position.set(wx, 0.16, wz);
      tire.castShadow = true;
      g.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.11, 8), rimMat);
      rim.rotation.z = Math.PI * 0.5;
      rim.position.set(wx, 0.16, wz);
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.025, 0.137), railMat);
      rim.add(spoke);
      g.userData.wheels ??= [];
      g.userData.wheels.push(rim);
      g.add(rim);
    }
  }

  // Tag all descendant meshes for easy raycasting
  g.traverse((obj) => {
    if (obj.isMesh) {
      obj.userData.stationKey = "transit";
      obj.userData.truckIndex = truckIndex;
    }
  });

  return g;
}

/**
 * Adds a generous transparent raycast hit volume tagged with stationKey.
 */
function addHitBox(parent, w, h, d, x, y, z, stationKey) {
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.userData.stationKey = stationKey;
  parent.add(mesh);
  return mesh;
}

/**
 * Builds the complete Three.js 3D Isometric Supply Chain Digital Twin world.
 */
export function buildLogisticsWorld() {
  const scene = new THREE.Scene();
  scene.background = null;
  scene.fog = new THREE.FogExp2(0x070a11, 0.011);

  // ===== 1) Studio Architectural Lighting & Soft Shadows =====
  const hemi = new THREE.HemisphereLight(0xb8cef0, 0x485979, 1.52);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff2e2, 2.05);
  keyLight.position.set(17, 22, 13);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.width = 1536;
  keyLight.shadow.mapSize.height = 1536;
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 65;
  keyLight.shadow.camera.left = -18;
  keyLight.shadow.camera.right = 18;
  keyLight.shadow.camera.top = 15;
  keyLight.shadow.camera.bottom = -15;
  keyLight.shadow.bias = -0.00045;
  keyLight.shadow.normalBias = 0.03;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x6acaff, 1.45);
  rimLight.position.set(-18, 12, -16);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0x94a3b8, 0.72);
  fillLight.position.set(-10, 10, 18);
  scene.add(fillLight);

  // Subtle localized apron accent lights (low intensity so roofs never blow out)
  const depoLight = new THREE.PointLight(0x10b981, 1.9, 9, 2);
  depoLight.position.set(-5.8, 1.8, 0.6);
  scene.add(depoLight);

  const gantryLight = new THREE.PointLight(0x38bdf8, 2.4, 8, 2);
  gantryLight.position.set(0, 2.6, -2.7);
  scene.add(gantryLight);

  const bayiLight = new THREE.PointLight(0x818cf8, 1.8, 9, 2);
  bayiLight.position.set(5.8, 1.8, 0.5);
  scene.add(bayiLight);

  const karantinaLight = new THREE.PointLight(0xf59e0b, 1.5, 7, 2);
  karantinaLight.position.set(-0.3, 1.6, 3.6);
  scene.add(karantinaLight);

  // ===== 2) Architectural Diorama Plinth =====
  const baseLower = new THREE.Mesh(
    new THREE.BoxGeometry(27.2, 0.52, 15.8),
    new THREE.MeshStandardMaterial({ color: 0x132139, roughness: 0.9, metalness: 0.15 }),
  );
  baseLower.position.set(0, -0.34, 0.25);
  baseLower.receiveShadow = true;
  scene.add(baseLower);

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(26.4, 0.26, 15.0),
    new THREE.MeshStandardMaterial({ color: 0x202f44, roughness: 0.84, metalness: 0.12 }),
  );
  deck.position.set(0, 0, 0.25);
  deck.receiveShadow = true;
  scene.add(deck);

  // Outer perimeter subtle light rim
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1f2b42,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.25,
    roughness: 0.4,
    metalness: 0.5,
  });
  const trimN = new THREE.Mesh(new THREE.BoxGeometry(26.45, 0.05, 0.08), trimMat);
  trimN.position.set(0, 0.14, -7.25);
  const trimS = trimN.clone();
  trimS.position.set(0, 0.14, 7.75);
  const trimW = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 15.05), trimMat);
  trimW.position.set(-13.2, 0.14, 0.25);
  const trimE = trimW.clone();
  trimE.position.set(13.2, 0.14, 0.25);
  scene.add(trimN, trimS, trimW, trimE);

  // Subtle architectural grid on deck
  const grid = new THREE.GridHelper(26, 26, 0x24324a, 0x182235);
  grid.position.set(0, 0.135, 0.25);
  grid.scale.set(1, 1, 14.8 / 26);
  grid.material.opacity = 0.35;
  grid.material.transparent = true;
  scene.add(grid);

  // Concrete apron pads under stations
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x1b2435, roughness: 0.88 });
  const depoPad = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.05, 6.6), apronMat);
  depoPad.position.set(-8.0, 0.15, -0.5);
  depoPad.receiveShadow = true;
  scene.add(depoPad);

  const bayiPad = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.05, 6.6), apronMat);
  bayiPad.position.set(8.0, 0.15, -0.4);
  bayiPad.receiveShadow = true;
  scene.add(bayiPad);

  const qcPad = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.05, 3.8), apronMat);
  qcPad.position.set(-0.3, 0.15, 4.4);
  qcPad.receiveShadow = true;
  scene.add(qcPad);

  // Trees for scale around edges
  const treeCoords = [
    [-11.8, -5.6, 1.05],
    [-10.5, -6.1, 0.82],
    [-11.9, 3.9, 0.92],
    [11.7, -5.4, 1.0],
    [10.4, -6.0, 0.78],
    [11.8, 4.8, 0.88],
    [4.4, 5.4, 0.82],
    [-5.4, 5.2, 0.85],
    [-4.4, -5.6, 0.78],
    [4.3, -5.5, 0.8],
  ];
  for (const [tx, tz, ts] of treeCoords) {
    const tr = createTree(ts);
    tr.position.set(tx, 0.13, tz);
    scene.add(tr);
  }

  // ===== 3) Curved Dual-Loop Expressway & RFID Gantry ("transit") =====
  // Overhead RFID / Barcode Highway Gantry Arch
  const gantryGroup = new THREE.Group();
  const gantrySteel = new THREE.MeshStandardMaterial({ color: 0x263246, roughness: 0.45, metalness: 0.65 });
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.55, 0.28), gantrySteel);
  legL.position.set(0, 1.4, -4.15);
  legL.castShadow = true;
  const legR = legL.clone();
  legR.position.set(0, 1.4, -1.75);
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 2.85), gantrySteel);
  cross.position.set(0, 2.66, -2.95);
  cross.castShadow = true;
  const scannerBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.08, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 2.0 }),
  );
  scannerBar.position.set(0, 2.45, -2.95);
  const scanSheet = new THREE.Mesh(
    new THREE.PlaneGeometry(2.05, 2.25),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  scanSheet.rotation.y = Math.PI * 0.5;
  scanSheet.position.set(0, 1.3, -2.95);
  gantryGroup.add(legL, legR, cross, scannerBar, scanSheet);
  gantryGroup.traverse((o) => {
    if (o.isMesh) o.userData.stationKey = "transit";
  });
  scene.add(gantryGroup);
  addHitBox(gantryGroup, 4.6, 2.8, 3.0, 0, 1.4, -2.95, "transit");

  // Highway streetlamps
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.7 });
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x7dd3fc,
    emissiveIntensity: 1.6,
  });
  for (const [lx, lz] of [
    [-2.9, -4.1],
    [2.9, -4.1],
    [-2.5, 3.15],
    [2.5, 3.15],
  ]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 1.85, 8), poleMat);
    pole.position.set(lx, 1.05, lz);
    pole.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.14), lampHeadMat);
    head.position.set(lx, 1.98, lz);
    scene.add(pole, head);
  }

  // ===== 4) Station: Merkez Depo ("depo") =====
  const depoGroup = new THREE.Group();
  depoGroup.position.set(-8.0, 0.17, -0.7);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x24324a, roughness: 0.76, metalness: 0.18 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x283650, roughness: 0.82, metalness: 0.16 });
  const trimGreenMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.6,
    roughness: 0.35,
  });

  // Main Warehouse Hall
  const hall = new THREE.Mesh(new THREE.BoxGeometry(4.7, 2.55, 5.1), wallMat);
  hall.position.set(-1.1, 1.28, -0.35);
  hall.castShadow = true;
  hall.receiveShadow = true;
  depoGroup.add(hall);

  // Dark matte roof cap + subtle perimeter accent line
  const hallRoof = new THREE.Mesh(
    new THREE.BoxGeometry(4.78, 0.08, 5.18),
    new THREE.MeshStandardMaterial({ color: 0x141c2b, roughness: 0.88 }),
  );
  hallRoof.position.set(-1.1, 2.57, -0.35);
  hallRoof.receiveShadow = true;
  depoGroup.add(hallRoof);

  const fascia = new THREE.Mesh(new THREE.BoxGeometry(4.84, 0.06, 5.24), trimGreenMat);
  fascia.position.set(-1.1, 2.53, -0.35);
  depoGroup.add(fascia);

  // 3 Sawtooth skylight roof ridges
  const ridges = [];
  for (let i = 0; i < 3; i++) {
    const rz = -1.9 + i * 1.55;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.44, 0.9), roofMat);
    ridge.position.set(-1.1, 2.82, rz);
    ridge.rotation.x = 0.2;
    ridge.castShadow = true;
    ridge.receiveShadow = true;
    depoGroup.add(ridge);
    ridges.push(ridge);

    const skylight = new THREE.Mesh(
      new THREE.BoxGeometry(3.95, 0.22, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.42,
        roughness: 0.22,
      }),
    );
    skylight.position.set(-1.1, 2.86, rz + 0.44);
    depoGroup.add(skylight);
  }

  // Side illuminated office wing
  const office = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 1.55, 2.0),
    new THREE.MeshStandardMaterial({ color: 0x223047, roughness: 0.5 }),
  );
  office.position.set(1.5, 0.78, -1.7);
  office.castShadow = true;
  depoGroup.add(office);

  const officeWin = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.46, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xa7f3d0, emissive: 0x34d399, emissiveIntensity: 0.7 }),
  );
  officeWin.position.set(1.5, 1.08, -0.69);
  depoGroup.add(officeWin);

  // 3 Loading Dock Bays on +X face toward highway
  const dockDoorMat = new THREE.MeshStandardMaterial({ color: 0x0b101b, roughness: 0.8 });
  const dockFrameMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const dz = -0.35 + i * 1.35;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.28, 1.02), dockFrameMat);
    frame.position.set(1.28, 0.64, dz);
    depoGroup.add(frame);

    const door = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.1, 0.84), dockDoorMat);
    door.position.set(1.3, 0.58, dz);
    depoGroup.add(door);

    const dockLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.8 }),
    );
    dockLed.position.set(1.38, 1.36, dz);
    depoGroup.add(dockLed);
  }

  // Outdoor Staging Pallet Stacks (Crate + Carboy + Drum)
  const p1 = createPalletStack("crate", 3);
  p1.position.set(2.2, 0.01, 0.35);
  const p2 = createPalletStack("carboy", 1);
  p2.position.set(2.2, 0.01, 1.25);
  const p3 = createPalletStack("drum", 1);
  p3.position.set(2.2, 0.01, 2.15);
  const p4 = createPalletStack("crate", 2);
  p4.position.set(0.3, 0.01, 2.65);
  depoGroup.add(p1, p2, p3, p4);

  // Miniature safety stripe along dock edge
  const depoStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.02, 5.2),
    new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.4 }),
  );
  depoStripe.position.set(3.45, 0.02, 0.25);
  depoGroup.add(depoStripe);

  depoGroup.traverse((o) => {
    if (o.isMesh) o.userData.stationKey = "depo";
  });
  addHitBox(depoGroup, 7.6, 3.6, 6.2, 0.0, 1.7, 0.0, "depo");
  scene.add(depoGroup);

  // ===== 5) Station: Bayi Ağı / Retail Hub ("bayi") =====
  const bayiGroup = new THREE.Group();
  bayiGroup.position.set(8.0, 0.17, -0.6);

  const hubBody = new THREE.Mesh(
    new THREE.BoxGeometry(4.5, 2.25, 4.7),
    new THREE.MeshStandardMaterial({ color: 0x253350, roughness: 0.76, metalness: 0.18 }),
  );
  hubBody.position.set(0.95, 1.12, -0.35);
  hubBody.castShadow = true;
  hubBody.receiveShadow = true;
  bayiGroup.add(hubBody);

  // Matte roof cap + sleek thin indigo fascia accent
  const hubRoof = new THREE.Mesh(
    new THREE.BoxGeometry(4.58, 0.08, 4.78),
    new THREE.MeshStandardMaterial({ color: 0x141c2b, roughness: 0.88 }),
  );
  hubRoof.position.set(0.95, 2.27, -0.35);
  hubRoof.receiveShadow = true;
  bayiGroup.add(hubRoof);

  const indigoMat = new THREE.MeshStandardMaterial({
    color: 0x818cf8,
    emissive: 0x6366f1,
    emissiveIntensity: 0.58,
    roughness: 0.35,
  });
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.14, 4.95),
    new THREE.MeshStandardMaterial({ color: 0x222d46, roughness: 0.6 }),
  );
  awning.position.set(-1.6, 1.85, -0.35);
  awning.castShadow = true;
  bayiGroup.add(awning);

  const awningGlow = new THREE.Mesh(new THREE.BoxGeometry(4.62, 0.06, 4.82), indigoMat);
  awningGlow.position.set(0.95, 2.22, -0.35);
  bayiGroup.add(awningGlow);

  // Glass storefront facing highway (-X & +Z)
  const glassFront = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 1.38, 3.6),
    new THREE.MeshStandardMaterial({
      color: 0x818cf8,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.5,
    }),
  );
  glassFront.position.set(-1.32, 0.92, -0.35);
  bayiGroup.add(glassFront);

  // Front glass band on +Z wall
  const glassSide = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.65, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0x818cf8,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.36,
      roughness: 0.22,
    }),
  );
  glassSide.position.set(0.95, 1.25, 2.02);
  bayiGroup.add(glassSide);

  // Rooftop solar panel array (crisp dark navy panels with silver frame)
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0x0b1224,
    emissive: 0x1e3a8a,
    emissiveIntensity: 0.14,
    roughness: 0.35,
    metalness: 0.65,
  });
  for (let i = 0; i < 3; i++) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 3.1), solarMat);
    panel.position.set(-0.35 + i * 1.35, 2.48, -0.4);
    panel.rotation.z = -0.2;
    panel.castShadow = true;
    bayiGroup.add(panel);
  }

  // Deposit Holding Yard pallets
  const bp1 = createPalletStack("crate", 2);
  bp1.position.set(-2.35, 0.01, 0.35);
  const bp2 = createPalletStack("drum", 1);
  bp2.position.set(-2.35, 0.01, 1.35);
  const bp3 = createPalletStack("carboy", 1);
  bp3.position.set(-1.55, 0.01, 2.45);
  bayiGroup.add(bp1, bp2, bp3);

  // Overdue Alert Ring + Rooftop Beacon (controlled dynamically by overdueCount)
  const alertRingMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const alertRing = new THREE.Mesh(new THREE.RingGeometry(3.55, 3.6, 48), alertRingMat);
  alertRing.rotation.x = -Math.PI * 0.5;
  alertRing.position.set(0.2, 0.06, 0.1);
  bayiGroup.add(alertRing);

  const beaconPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.65, 8), poleMat);
  beaconPole.position.set(2.45, 2.65, 1.25);
  bayiGroup.add(beaconPole);
  const alertBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xf43f5e,
    emissiveIntensity: 0.0,
  });
  const alertBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), alertBeaconMat);
  alertBeacon.position.set(2.45, 3.05, 1.25);
  bayiGroup.add(alertBeacon);

  bayiGroup.traverse((o) => {
    if (o.isMesh) o.userData.stationKey = "bayi";
  });
  addHitBox(bayiGroup, 7.2, 3.5, 6.2, 0.1, 1.6, 0.0, "bayi");
  scene.add(bayiGroup);

  // ===== 6) Station: Karantina / Kalite Kontrol & Geri Dönüşüm ("karantina") =====
  const qcGroup = new THREE.Group();
  qcGroup.position.set(-0.3, 0.17, 4.4);

  const qcBuilding = new THREE.Mesh(
    new THREE.BoxGeometry(2.85, 1.35, 2.15),
    new THREE.MeshStandardMaterial({ color: 0x253045, roughness: 0.76, metalness: 0.18 }),
  );
  qcBuilding.position.set(-0.55, 0.68, 0.15);
  qcBuilding.castShadow = true;
  qcBuilding.receiveShadow = true;
  qcGroup.add(qcBuilding);

  // Matte roof cap + thin amber perimeter accent band
  const qcRoof = new THREE.Mesh(
    new THREE.BoxGeometry(2.92, 0.07, 2.22),
    new THREE.MeshStandardMaterial({ color: 0x131a27, roughness: 0.88 }),
  );
  qcRoof.position.set(-0.55, 1.37, 0.15);
  qcRoof.receiveShadow = true;
  qcGroup.add(qcRoof);

  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  const qcBand = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.06, 2.26), amberMat);
  qcBand.position.set(-0.55, 1.33, 0.15);
  qcGroup.add(qcBand);

  // Dual cylindrical recycling silos
  const siloMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 });
  for (const sx of [1.45, 2.25]) {
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 1.85, 14), siloMat);
    silo.position.set(sx, 0.92, -0.05);
    silo.castShadow = true;
    qcGroup.add(silo);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 0.28, 14), amberMat);
    cap.position.set(sx, 1.98, -0.05);
    qcGroup.add(cap);
  }

  // Amber hazard inspection apron line
  const qcStrip = new THREE.Mesh(
    new THREE.BoxGeometry(5.1, 0.02, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.5 }),
  );
  qcStrip.position.set(0.1, 0.02, -1.35);
  qcGroup.add(qcStrip);

  qcGroup.traverse((o) => {
    if (o.isMesh) o.userData.stationKey = "karantina";
  });
  addHitBox(qcGroup, 5.6, 2.6, 3.4, 0.2, 1.2, 0.0, "karantina");
  scene.add(qcGroup);

  const trucks = [0x38bdf8, 0x60a5fa, 0x10b981].map((accent, i) => {
    const mesh = createCargoTruck(accent, i === 2, i);
    scene.add(mesh);
    return { mesh };
  });
  const yard = addYard({ scene, trucks, scanSheet, gantryLight, buildRoadRibbon, createPalletStack });
  const targets = [];
  scene.traverse((obj) => {
    if (obj.userData.stationKey) targets.push(obj);
  });

  // ===== 8) Interactive Focus Ring / Target Beacon =====
  const targetBeacon = new THREE.Group();
  const focusRingMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const focusRing = new THREE.Mesh(new THREE.RingGeometry(1.21, 1.24, 48), focusRingMat);
  focusRing.rotation.x = -Math.PI * 0.5;
  focusRing.position.y = 0.23;
  const focusHalo = new THREE.Mesh(
    new THREE.CylinderGeometry(1.22, 1.22, 1.9, 32, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.09,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  focusHalo.position.y = 1.15;
  targetBeacon.add(focusRing, focusHalo);
  targetBeacon.visible = false;
  scene.add(targetBeacon);

  // Anchor metadata for HUD pins & camera presets (all 4 cleanly inside overview frame)
  const stations = {
    depo: {
      pinAnchor: new THREE.Vector3(-9.35, 4.95, -0.45),
      focusTarget: new THREE.Vector3(-8.0, 1.0, -0.7),
      groundPos: new THREE.Vector3(-8.0, 0, -0.7),
      color: 0x10b981,
      radiusScale: 3.1,
    },
    transit: {
      pinAnchor: new THREE.Vector3(0.0, 3.92, -2.95),
      focusTarget: new THREE.Vector3(0.0, 1.0, -2.1),
      groundPos: new THREE.Vector3(0.0, 0, -2.95),
      color: 0x38bdf8,
      radiusScale: 2.3,
    },
    bayi: {
      pinAnchor: new THREE.Vector3(9.3, 4.72, -0.6),
      focusTarget: new THREE.Vector3(8.0, 1.0, -0.6),
      groundPos: new THREE.Vector3(8.0, 0, -0.6),
      color: 0x818cf8,
      radiusScale: 3.0,
    },
    karantina: {
      pinAnchor: new THREE.Vector3(-0.8, -1.2, 7.85),
      focusTarget: new THREE.Vector3(-0.3, 0.7, 4.4),
      groundPos: new THREE.Vector3(-0.3, 0, 4.4),
      color: 0xf59e0b,
      radiusScale: 2.4,
    },
  };

  let updateWinter;
  function updateWorld(
    elapsed,
    {
      yoldaCount = 0,
      shipmentCount = 0,
      overdueCount = 0,
      focusKey = null,
      hoverKey = null,
      winter,
      reducedMotion,
    },
  ) {
    if (winter && !updateWinter) {
      updateWinter = addWinterDecor(scene, [hallRoof, hubRoof, qcRoof, ...ridges], treeCoords, trucks);
    }
    updateWinter?.(winter, reducedMotion ? 0 : elapsed);
    yard.update(elapsed, shipmentCount || (yoldaCount > 0 ? 1 : 0), overdueCount);
    // Overdue alert beacon & ring at Bayi Hub
    if (overdueCount > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.8);
      alertRingMat.opacity = 0.21 + pulse * 0.26;
      const sc = 0.96 + pulse * 0.08;
      alertRing.scale.set(sc, sc, 1);
      alertBeaconMat.emissiveIntensity = 1.2 + pulse * 2.2;
    } else {
      alertRingMat.opacity = 0;
      alertBeaconMat.emissiveIntensity = 0;
    }

    // Active focus / hover ring beacon
    const activeKey = focusKey || hoverKey;
    if (activeKey && stations[activeKey]) {
      const st = stations[activeKey];
      targetBeacon.visible = true;
      targetBeacon.position.copy(st.groundPos);
      const pulse = 1 + Math.sin(elapsed * 2.6) * 0.02;
      targetBeacon.scale.set(st.radiusScale * pulse, 1, st.radiusScale * pulse);
      focusRingMat.color.setHex(st.color);
      focusHalo.material.color.setHex(st.color);
      focusRingMat.opacity = focusKey ? 0.85 : 0.48;
      focusHalo.material.opacity = focusKey ? 0.11 : 0.05;
    } else {
      targetBeacon.visible = false;
    }
  }

  function disposeWorld() {
    yard.dispose();
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  return {
    scene,
    stations,
    targets,
    alertRing,
    targetBeacon,
    updateWorld,
    disposeWorld,
  };
}
