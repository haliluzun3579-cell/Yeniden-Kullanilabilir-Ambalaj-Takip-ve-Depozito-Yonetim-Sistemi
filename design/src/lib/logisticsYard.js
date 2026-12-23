import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function addYard({ scene, trucks, scanSheet, gantryLight, buildRoadRibbon, createPalletStack }) {
  const root = new THREE.Group();
  scene.add(root);
  const cube = new THREE.BoxGeometry(1, 1, 1),
    paints = new Map();
  const mint = 0x52ffca,
    blue = 0x52caff,
    gold = 0xffb448,
    frost = 0xa6d5ee,
    violet = 0xaba0ff,
    steel = 0x536780,
    coal = 0x132036;
  function box(x, y, z, w, h, d, c, glow = false, g = root) {
    const key = c + "-" + glow;
    if (!paints.has(key))
      paints.set(
        key,
        glow
          ? new THREE.MeshBasicMaterial({ color: c, toneMapped: false })
          : new THREE.MeshStandardMaterial({ color: c, roughness: 0.67 }),
      );
    const m = new THREE.Mesh(cube, paints.get(key));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    g.add(m);
    return m;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d"),
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  [1, 0.76, 0.34, 0.1, 0].forEach((a, i) => grad.addColorStop(i / 4, "rgba(255,255,255," + a + ")"));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const glowMap = new THREE.CanvasTexture(canvas);
  function pool(x, y, z, w, d, c, alpha, g = root) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({
        map: glowMap,
        color: c,
        transparent: true,
        opacity: alpha,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  }
  function star(x, y, z, w, c, alpha, g = root) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowMap,
        color: c,
        transparent: true,
        opacity: alpha,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    s.position.set(x, y, z);
    s.scale.set(w, w, 1);
    g.add(s);
    return s;
  }
  // Architectural glazing and recesses.
  for (const [x, z, y, w, col, n] of [
    [-9.1, 1.5, 1.63, 4.7, mint, 8],
    [8.95, 1.44, 1.4, 4.5, violet, 7],
    [-0.85, 5.64, 0.96, 2.85, gold, 5],
  ]) {
    box(x, y, z + 0.04, w - 0.23, 0.84, 0.13, coal);
    box(x, y + 0.45, z + 0.14, w - 0.15, 0.055, 0.33, steel);
    box(x, y + 0.39, z + 0.25, w - 0.23, 0.028, 0.07, col, true);
    for (let i = 0; i < n; i++) {
      const d = (w - 0.45) / n,
        xx = x + (i - (n - 1) * 0.5) * d;
      box(xx, y, z + 0.115, d - 0.058, 0.55, 0.05, i % 4 === 1 ? 0x517392 : 0x27415b);
      box(xx, y + 0.18, z + 0.146, d - 0.065, 0.09, 0.02, i % 3 === 1 ? 0xffdb9b : col, true);
      box(xx, y - 0.18, z + 0.146, d - 0.07, 0.029, 0.02, steel);
      if (i % 2 === 0) box(xx, 0.42, z + 0.049, 0.054, 0.49, 0.08, steel);
    }
    box(x, 0.29, z + 0.08, w - 0.11, 0.16, 0.17, steel);
    pool(x, 0.188, z + 0.28, w * 1.5, 1.88, col, 0.27);
  }
  for (const x of [-11.33, -6.87, 6.83, 11.06]) box(x, 1.29, 1.55, 0.115, 2.23, 0.17, steel);
  for (let i = 0; i < 3; i++) {
    const z = -1.05 + i * 1.35;
    box(-6.48, 1.65, z, 0.28, 0.09, 1.2, steel);
    box(-6.32, 1.61, z, 0.05, 0.058, 0.96, mint, true);
    pool(-6, 0.19, z, 2.4, 1.55, mint, 0.27);
    const solar = new THREE.Group();
    solar.position.set(7.65 + 1.35 * i, 2.65, -1);
    solar.rotation.z = -0.2;
    root.add(solar);
    for (let j = -5; j <= 5; j++) box(0, 0.041, j * 0.3, 1.09, 0.012, 0.018, steel, false, solar);
    for (let j = -1; j <= 1; j++) box(0.51 * j, 0.043, 0, 0.02, 0.01, 3.08, steel, false, solar);
  }
  for (const x of [1.15, 1.95])
    for (const y of [0.48, 1.67]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.06, 16), paints.get(steel + "-false"));
      m.position.set(x, y, 4.35);
      root.add(m);
    }
  for (let i = 0; i < 11; i++) box(-2.42 + 0.425 * i, 0.186, 6.09, 0.19, 0.014, 0.26, gold).rotation.y = -0.47;
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 15; i++)
      box(sx * (1.25 + i * 0.835), -0.28, 8.158, 0.47, 0.045, 0.02, i % 4 === 0 ? blue : steel, i % 4 === 0);
    for (let i = 0; i < 8; i++) box(sx * 13.615, -0.28, i * 1.86 - 6, 0.025, 0.042, 0.57, steel);
    for (let j = 0; j < 9; j++) box(sx * (4.5 + j * 0.86), 0.152, -4.75, 0.065, 0.021, 1.23, steel);
  }
  for (const [x, z] of [
    [-2.9, -4.1],
    [2.9, -4.1],
    [-2.5, 3.15],
    [2.5, 3.15],
  ]) {
    star(x, 1.96, z, 0.81, 0x91dfff, 0.8);
    pool(x, 0.187, z, 2.6, 2.6, blue, 0.25);
  }
  // Separate entrances, service shutters and roof equipment give each station a distinct silhouette.
  for (const [x, z] of [
    [-10.15, 1.67],
    [9.81, 1.62],
  ]) {
    box(x, 0.72, z, 1.08, 1.06, 0.19, coal);
    for (const sign of [-1, 1]) {
      box(x + sign * 0.222, 0.7, z + 0.101, 0.394, 0.84, 0.034, 0x41627b);
      box(x + sign * 0.083, 0.69, z + 0.135, 0.024, 0.27, 0.024, frost);
    }
    box(x, 1.29, z + 0.18, 1.29, 0.075, 0.58, steel);
    box(x, 1.248, z + 0.39, 1.2, 0.024, 0.068, 0xffdfae, true);
    box(x, 0.213, z + 0.21, 1.33, 0.086, 0.57, steel);
    pool(x, 0.206, z + 0.53, 1.98, 1.86, 0xffce83, 0.32);
  }
  for (let i = 0; i < 12; i++) {
    const z = -3.1 + i * 0.37;
    box(11.23, 1.15, z, 0.077, 1.91, 0.039, steel);
    box(11.275, 1.6, z, 0.028, 0.26, 0.3, i % 4 === 1 ? 0xb6bef2 : 0x385478, i % 4 === 1);
  }
  for (const [x, y, z] of [
    [-6.25, 1.76, -2.42],
    [-1.45, 1.65, 4.34],
  ]) {
    box(x, y + 0.14, z, 0.78, 0.29, 0.64, steel);
    for (let i = 0; i < 7; i++) box(x - 0.293 + i * 0.098, y + 0.29, z, 0.053, 0.027, 0.56, coal);
    box(x + 0.365, y + 0.06, z + 0.335, 0.08, 0.085, 0.016, mint, true);
  }
  for (const x of [-10.73, -9.62, -8.48, -7.37]) {
    for (let i = 0; i < 3; i++) box(x, 3.21, -2.6 + i * 1.55, 0.051, 0.041, 0.85, steel).rotation.x = 0.2;
  }
  for (const z of [-1.05, 0.3, 1.65]) {
    for (let j = 0; j < 7; j++) box(-6.56, 0.35 + j * 0.13, z, 0.032, 0.025, 0.81, steel);
  }
  // Two opposing arrows on the centre island echo the reusable packaging cycle.
  const island = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.36, 0.091, 48), paints.get(coal + "-false"));
  island.position.set(0, 0.19, -0.17);
  root.add(island);
  for (let i = 0; i < 2; i++) {
    const ink = new THREE.MeshBasicMaterial({ color: i ? 0x53d6b0 : 0x5cb5e2 });
    const arc = new THREE.Mesh(new THREE.RingGeometry(0.735, 0.815, 40, 1, 0.3 + i * Math.PI, 2.51), ink);
    arc.rotation.x = -Math.PI / 2;
    arc.position.set(0, 0.24, -0.17);
    root.add(arc);
    const a = 2.81 + i * Math.PI;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 3), ink);
    head.position.set(0.775 * Math.cos(a), 0.255, -0.17 - 0.775 * Math.sin(a));
    head.rotation.x = -Math.PI / 2;
    head.rotation.z = a;
    head.scale.z = 0.1;
    root.add(head);
  }
  // A continuous one-way circuit with an edge strip on either side.
  const circuit = new THREE.CatmullRomCurve3(
    [
      [-4.44, -0.27],
      [-3.85, -1.74],
      [-1.8, -2.95],
      [0, -3.05],
      [1.8, -2.95],
      [3.82, -1.72],
      [4.41, -0.19],
      [3.72, 1.32],
      [1.99, 2.14],
      [0, 2.26],
      [-2.08, 2.1],
      [-3.8, 1.26],
    ].map(([x, z]) => new THREE.Vector3(x, 0.19, z)),
    true,
  );
  root.add(
    buildRoadRibbon(
      circuit,
      1.41,
      150,
      0.19,
      new THREE.MeshStandardMaterial({ color: 0x293749, roughness: 0.84 }),
    ),
  );
  for (const k of [-1, 1]) {
    const edge = [];
    for (let j = 0; j < 160; j++) {
      const p = circuit.getPointAt(j / 160),
        v = circuit.getTangentAt(j / 160);
      edge.push(p.add(new THREE.Vector3(0.68 * v.z * k, 0.018, -0.68 * v.x * k)));
    }
    const strip = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 180, 0.021, 5, true),
      new THREE.MeshBasicMaterial({ color: 0x6b8aaa }),
    );
    root.add(strip);
  }
  for (let j = 0; j < 40; j++) {
    const p = circuit.getPointAt(j / 40),
      v = circuit.getTangentAt(j / 40);
    const dash = box(p.x + v.z * 0.52, 0.21, p.z - v.x * 0.52, 0.049, 0.02, 0.34, p.z < 0 ? blue : mint, true);
    dash.rotation.y = Math.atan2(v.x, v.z);
  }
  const returnVan = trucks[2].mesh;
  const vehicles = [trucks[0].mesh, trucks[1].mesh, returnVan];
  for (const truck of vehicles) {
    const g = new THREE.Group();
    truck.add(g);
    const cab = truck === returnVan ? 0.5 : 0.66;
    box(0, 0.265, cab + 0.295, 0.81, 0.074, 0.102, steel, false, g);
    box(0, 0.4, cab + 0.304, 0.31, 0.12, 0.034, coal, false, g);
    for (const sign of [-1, 1]) {
      box(0.425 * sign, 0.678, cab, 0.03, 0.18, 0.36, coal, false, g);
      box(0.456 * sign, 0.66, cab + 0.21, 0.078, 0.14, 0.083, steel, false, g);
      box(0.42 * sign, 0.326, -0.325, 0.047, 0.064, truck === returnVan ? 0.73 : 1.21, steel, false, g);
      for (const rz of [-0.55, -0.195]) box(0.411 * sign, 0.62, rz, 0.03, 0.54, 0.032, steel, false, g);
    }
    const contact = pool(0, 0.013, 0, 1.52, 2.92, 0x000000, 0.82, g);
    contact.material.blending = THREE.NormalBlending;
    pool(0, 0.033, 1.52, 1.47, 2.3, 0xffedbc, 0.6, g);
    for (const x of [-0.24, 0.24]) star(x, 0.38, truck === returnVan ? 0.82 : 0.98, 0.41, 0xffefcd, 0.9, g);
    for (const x of [-0.396, 0.396])
      box(
        x,
        0.55,
        truck === returnVan ? 0.5 : 0.65,
        0.047,
        0.32,
        0.54,
        truck === returnVan ? mint : blue,
        false,
        g,
      );
  }
  const scan = pool(0, 0.214, -3.02, 3.5, 2.4, blue, 0.5);
  const line = box(0, 1, -3.01, 0.07, 0.039, 2.03, blue, true);
  box(0.295, 2.65, -2.95, 0.036, 0.086, 2.5, blue, true);
  const glint = star(0.32, 2.65, -2.97, 1.9, blue, 0.6);
  for (const z of [-4.15, -1.75]) {
    box(0, 1.44, z, 0.3, 0.065, 0.3, blue, true);
    box(0, 0.34, z, 0.43, 0.3, 0.43, steel);
  }
  // Forklift with a separate sliding carriage and raised pallet.
  const lift = new THREE.Group();
  root.add(lift);
  lift.position.set(-7.8, 0.18, 3.32);
  lift.rotation.y = Math.PI / 2;
  const carriage = new THREE.Group();
  lift.add(carriage);
  const block = (...args) => box(...args, false, lift);
  block(0, 0.32, 0, 0.7, 0.37, 1.04, gold);
  block(0, 0.57, -0.34, 0.71, 0.34, 0.42, gold);
  block(0, 0.79, 0, 0.53, 0.42, 0.38, coal);
  block(0, 1.23, -0.05, 0.79, 0.094, 0.86, gold);
  for (const x of [-0.31, 0.31]) {
    for (const z of [-0.36, 0.32]) {
      block(x, 0.87, z, 0.044, 0.65, 0.056, steel);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 12), paints.get(coal + "-false"));
      tire.rotation.z = Math.PI / 2;
      tire.position.set(x, 0.18, z);
      lift.add(tire);
    }
    block(x, 0.82, 0.54, 0.063, 1.51, 0.074, coal);
    box(0.69 * x, 0.02, 0.99, 0.094, 0.06, 0.9, steel, false, carriage);
  }
  const load = createPalletStack("crate", 2);
  load.position.set(0, 0.066, 0.99);
  carriage.add(load);
  box(0, 0.22, 0.62, 0.68, 0.4, 0.065, steel, false, carriage);
  box(0, 1.34, -0.25, 0.13, 0.12, 0.14, gold, true, lift);
  const warning = star(0, 1.36, -0.25, 0.63, gold, 0.94, lift);
  pool(-6.6, 0.153, 3.3, 5.8, 2.4, gold, 0.17);
  for (let i = 0; i < 2; i++) box(-6.64, 0.155, 2.67 + i * 1.33, 4.38, 0.015, 0.04, steel);
  // Lit floor markings, perimeter and a shallow base shadow.
  const shadow = pool(0, -0.78, 0.4, 39, 25, 0x000000, 0.96);
  shadow.material.blending = THREE.NormalBlending;
  for (const sx of [-1, 1]) {
    box(0, -0.12, sx * 7.91 + 0.25, 27.03, 0.032, 0.014, 0x4984a2, true);
    box(sx * 13.61, -0.12, 0.25, 0.016, 0.032, 15.83, 0x4984a2, true);
    for (let j = 0; j < 3; j++) {
      const x = sx * (6.2 + j * 2.21);
      box(x, 0.15, -5.51, 0.65, 0.018, 0.07, frost);
      pool(x, 0.16, -5.35, 3.4, 3, 0x709ddc, 0.24);
    }
  }
  // Batch static trim by material. Moving parts retain their own pivots.
  const groups = new Map();
  for (const obj of root.children) {
    if (obj.geometry !== cube || obj === line) continue;
    obj.updateMatrix();
    if (!groups.has(obj.material)) groups.set(obj.material, []);
    groups.get(obj.material).push(obj);
  }
  for (const [mat, items] of groups) {
    const geometry = mergeGeometries(items.map((o) => o.geometry.clone().applyMatrix4(o.matrix)));
    const batch = new THREE.Mesh(geometry, mat);
    batch.receiveShadow = true;
    root.remove(...items);
    root.add(batch);
  }
  lift.traverse((o) => {
    if (o.isMesh) o.userData.stationKey = "depo";
    if (o.isMesh) o.castShadow = true;
  });
  let lastTime = 0,
    distance = 0;
  const light = star(10.45, 3.22, 0.65, 1.44, 0xff5269, 0.6);
  const pt = new THREE.Vector3(),
    dir = new THREE.Vector3();
  function update(t, count, overdue) {
    light.visible = overdue > 0;
    const delta = t - lastTime;
    lastTime = t;
    if (count) distance += delta / 21;
    let pulse = 0;
    vehicles.forEach((truck, i) => {
      truck.visible = i < count;
      if (!truck.visible) return;
      const phase = (distance + i / 3 + 0.14) % 1;
      const u = phase - 0.033 * Math.sin(4 * Math.PI * phase);
      circuit.getPointAt(u, pt);
      circuit.getTangentAt(u, dir);
      for (const rim of truck.userData.wheels) rim.rotation.y = (u * circuit.getLength()) / 0.16;
      truck.position.copy(pt);
      truck.rotation.y = Math.atan2(dir.x, dir.z);
      if (pt.z < -2) pulse = Math.max(pulse, Math.max(0, 1 - Math.abs(pt.x) / 1.38));
    });
    line.position.y = 0.22 + 2.17 * pulse;
    scan.material.opacity = 0.13 + pulse * 0.72;
    glint.material.opacity = 0.23 + pulse * 0.68;
    scanSheet.material.opacity = 0.036 + pulse * 0.26;
    gantryLight.intensity = 2.4 + pulse * 8;
    light.material.opacity = 0.55 + 0.22 * Math.sin(t * 2.8);
    const a = t % 11,
      smooth = (x) => THREE.MathUtils.smoothstep(x, 0, 1);
    lift.position.x = -8.18 + 2.19 * (smooth((a - 1.6) / 3.4) - smooth((a - 7) / 3.6));
    carriage.position.y = 0.11 + 0.77 * (smooth(a / 1.7) - smooth((a - 5.2) / 1.6));
    warning.material.opacity = 0.62 + 0.3 * Math.sin(t * 6);
  }
  return { update, dispose: () => glowMap.dispose() };
}
