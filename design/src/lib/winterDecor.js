import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Snow and fairy lights each use a single draw call. Only the time uniform changes.
function particles(positions, colors, time, snow) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  if (!snow) geometry.setAttribute("tint", new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { time, pixelRatio: { value: 1 } },
    transparent: true,
    depthWrite: false,
    defines: snow ? { SNOW: 1 } : {},
    vertexShader: `
      uniform float time, pixelRatio;
      varying vec4 glow;
      #ifndef SNOW
        attribute vec3 tint;
      #endif
      void main() {
        vec3 p = position;
        float seed = fract(float(gl_VertexID) * 0.618034);
        float zoom = clamp(projectionMatrix[1][1] * 8.5, 0.75, 2.0);
        #ifdef SNOW
          p.y = mod(p.y - time * (0.65 + seed * 0.85), 12.0);
          p.x += sin(time * 0.74 + position.z) * 0.5 - p.y * 0.12;
          p.z += 0.24 * cos(time * 0.85 + position.x);
          float fade = smoothstep(0.15, 0.55, p.y) * (1.0 - smoothstep(9.0, 12.0, p.y));
          glow = vec4(0.82, 0.93, 1.0, fade * (0.38 + seed * 0.52));
          gl_PointSize = (1.25 + seed * 2.35) * pixelRatio * zoom;
        #else
          float wave = sin(1.8 * time + seed * 6.28);
          glow = vec4(tint, 0.88 + 0.12 * wave);
          gl_PointSize = (10.0 + 1.3 * wave) * pixelRatio * zoom;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      varying vec4 glow;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        #ifdef SNOW
          float mask = 1.0 - smoothstep(0.25, 1.0, d);
        #else
          float mask = 0.8 * (1.0 - smoothstep(0.12, 0.36, d)) + 0.4 * pow(max(0.0, 1.0-d), 2.0);
        #endif
        gl_FragColor = vec4(glow.rgb, glow.a * mask);
        #include <colorspace_fragment>
      }`,
  });
  const cloud = new THREE.Points(geometry, material);
  cloud.raycast = () => {};
  // Keep small viewports clear without changing the scene's camera or pixel ratio.
  let lastHeight = 0;
  cloud.onBeforeRender = (renderer) => {
    const height = renderer.domElement.height;
    if (lastHeight === height) return;
    lastHeight = height;
    const ratio = renderer.getPixelRatio();
    const scale = Math.min(1, height / (ratio * 480));
    material.uniforms.pixelRatio.value = ratio * Math.max(snow ? 0.68 : 0.48, scale);
    if (snow) geometry.setDrawRange(0, Math.floor(geometry.attributes.position.count * scale));
  };
  return cloud;
}

export function addWinterDecor(scene, roofs, trees, trucks) {
  const group = new THREE.Group();
  scene.add(group);
  const time = { value: 0 };
  const flakes = [],
    lights = [],
    colors = [],
    parts = [];
  const ice = 0xc6e2f5,
    red = 0xe5394d,
    gold = 0xffc552;
  function bulb(x, y, z, index) {
    lights.push(x, y, z);
    colors.push(...new THREE.Color([0xffdc87, 0xff566d, 0xffeeac, 0x50ffcf][index % 4]).toArray());
  }
  function part(geometry, color, x, y, z, rotation) {
    if (geometry.index) geometry = geometry.toNonIndexed();
    const rgb = new THREE.Color(color);
    const attribute = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
    for (let i = 0; i < attribute.count; i++) attribute.setXYZ(i, rgb.r, rgb.g, rgb.b);
    geometry.setAttribute("color", attribute);
    if (rotation) geometry.applyQuaternion(rotation);
    parts.push(geometry.translate(x, y, z));
  }
  for (const roof of roofs) {
    const { width, height, depth } = roof.geometry.parameters;
    const center = roof.localToWorld(new THREE.Vector3(0, height / 2 + 0.023, 0));
    part(
      new THREE.BoxGeometry(width, 0.05, depth),
      ice,
      ...center,
      roof.getWorldQuaternion(new THREE.Quaternion()),
    );
    if (width < 4.5) continue;
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      const y = center.y - 0.09 - 0.17 * Math.abs(Math.sin(u * 2 * Math.PI));
      bulb(center.x + (u - 0.5) * width, y, center.z + depth / 2 + 0.065, i);
      bulb(center.x + width / 2 + 0.065, y, center.z + (u - 0.5) * depth, i);
    }
  }
  // Snow caps follow the existing pines, with two taller Christmas trees at the entrance.
  for (const [x, z, s] of trees) {
    part(new THREE.ConeGeometry(0.22 * s, 0.47 * s, 8), ice, x, 0.13 + 1.23 * s, z);
  }
  for (const x of [-10.28, 8.6]) {
    const z = 5.35;
    part(new THREE.CylinderGeometry(0.1, 0.13, 0.55, 8), 0x704338, x, 0.4, z);
    for (let i = 0; i < 3; i++) {
      const r = 0.98 - i * 0.21,
        y = 0.54 + i * 0.61;
      part(new THREE.ConeGeometry(r, 1.36, 10), 0x087354, x, y + 0.68, z);
      part(new THREE.ConeGeometry(r * 0.82, 1.13, 10), ice, x, y + 0.86, z);
      for (let j = 0; j < 18; j++) {
        const a = (j * Math.PI) / 9;
        bulb(x + Math.cos(a) * r * 0.94, y + 0.13 + Math.sin(3 * a) * 0.045, z + Math.sin(a) * r * 0.94, j + i);
      }
    }
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5,
        r = i % 2 ? 0.115 : 0.27;
      star[i ? "lineTo" : "moveTo"](Math.sin(a) * r, Math.cos(a) * r);
    }
    part(new THREE.ExtrudeGeometry(star, { depth: 0.065, bevelEnabled: false }).rotateY(0.48), gold, x, 3.28, z);
  }
  // One small snowman and a pair of wrapped parcels, clear of the loading bays.
  for (const [y, r] of [
    [0.55, 0.48],
    [1.18, 0.34],
  ]) {
    part(new THREE.SphereGeometry(r, 14, 10), 0xe6f7ff, -9.1, y, 5.6);
  }
  part(new THREE.CylinderGeometry(0.34, 0.38, 0.14, 14), red, -9.1, 0.93, 5.6);
  part(new THREE.ConeGeometry(0.075, 0.26, 8).rotateX(Math.PI / 2), 0xff8927, -9.1, 1.17, 6);
  for (const x of [-9.21, -8.99]) part(new THREE.SphereGeometry(0.04, 8, 6), 0x142533, x, 1.29, 5.91);
  for (const [x, z, color] of [
    [6.35, 5.5, red],
    [6.95, 6.25, 0x088c89],
  ]) {
    part(new THREE.BoxGeometry(0.62, 0.54, 0.58), color, x, 0.4, z);
    part(new THREE.BoxGeometry(0.1, 0.56, 0.6), gold, x, 0.4, z);
    part(new THREE.BoxGeometry(0.64, 0.56, 0.09), gold, x, 0.4, z);
  }
  const decor = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true }));
  decor.raycast = () => {};
  decor.receiveShadow = true;
  group.add(decor, particles(lights, colors, time, false));
  for (let i = 0; i < 1050; i++)
    flakes.push(Math.random() * 42 - 20, Math.random() * 12, Math.random() * 25 - 11);
  group.add(particles(flakes, null, time, true));
  const ribbons = trucks.map(({ mesh }) => {
    const ribbon = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.09, 0.16),
      new THREE.MeshBasicMaterial({ color: red }),
    );
    ribbon.position.set(0, 0.95, -0.32);
    ribbon.raycast = () => {};
    mesh.add(ribbon);
    return ribbon;
  });
  const originalFog = scene.fog;
  const winterFog = new THREE.FogExp2(0x486382, 0.015);

  let previous;
  return (enabled, elapsed) => {
    if (enabled !== previous) {
      group.visible = enabled;
      for (const ribbon of ribbons) ribbon.visible = enabled;
      scene.fog = enabled ? winterFog : originalFog;

      previous = enabled;
    }
    if (enabled) time.value = elapsed;
  };
}
