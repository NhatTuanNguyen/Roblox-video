import * as THREE from 'three';

export type LimbShape = {
  joint: number;
  length: number;
  top: number;
  width: number;
  depth: number;
  lowerWidth: number;
  lowerDepth: number;
  bend: number;
  bevel: number;
};

// A single watertight sleeve/trouser mesh. Rings follow a curved centerline
// around the anatomical pivot instead of rendering independently floating boxes.
export type ContinuousLimb = {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  shape: LimbShape;
  rings: number[];
  lastAngle: number;
};
const cornerSteps = 4;
const sides = 4 * cornerSteps;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function limbCenter(s: number, shape: LimbShape, angle: number) {
  const j = shape.joint, b = shape.bend;
  if (s <= j - b) return { y: -s, z: 0, rotation: 0, bendT: 0 };
  if (s >= j + b) {
    const d = s - j;
    return { y: -j - d * Math.cos(angle), z: -d * Math.sin(angle), rotation: angle, bendT: 1 };
  }
  const t = (s - (j - b)) / (2 * b), u = 1 - t;
  // Quadratic fillet is tangent to both rigid bones. The pivot remains the
  // actual elbow/knee used by the motion IK and held-prop transformations.
  const y = -j + b * (u * u - t * t * Math.cos(angle));
  const z = -b * t * t * Math.sin(angle);
  const rotation = Math.atan2(t * Math.sin(angle), u + t * Math.cos(angle));
  return { y, z, rotation, bendT: t };
}

export function createContinuousLimb(
  parent: THREE.Object3D,
  shape: LimbShape,
  mat: THREE.Material,
): ContinuousLimb {
  const { top, length, joint, bend } = shape;
  const rings = [...new Set([
    -top, -top + .025, 0,
    joint - bend,
    ...Array.from({ length: 9 }, (_, i) => joint - bend + i * bend / 4),
    length - .025, length,
  ].map(s => clamp(s, -top, length)))].sort((a, b) => a - b);
  const geometry = new THREE.BufferGeometry();
  const count = rings.length * sides;
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((count + 2) * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const indices: number[] = [];
  for (let k = 0; k < rings.length - 1; k++) {
    for (let n = 0; n < sides; n++) {
      const a = k * sides + n, b = k * sides + (n + 1) % sides;
      const c = a + sides, d = b + sides;
      indices.push(a, b, c, b, d, c);
    }
  }
  // Close both ends; cuffs overlap the hand/shoe rather than exposing a hole.
  for (let n = 0; n < sides; n++) {
    const next = (n + 1) % sides, base = count - sides;
    indices.push(count, next, n, count + 1, base + n, base + next);
  }
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = 'continuous-limb';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  parent.add(mesh);
  const limb = { mesh, shape, rings, lastAngle: NaN };
  updateContinuousLimb(limb, 0);
  return limb;
}

export function updateContinuousLimb(limb: ContinuousLimb, angle: number) {
  // Poses are deterministic and only bend around local X; retain the original
  // shoulder, hip, wrist and ankle transforms for props, shoes and IK.
  if (Math.abs(angle - limb.lastAngle) < 1e-6) return;
  limb.lastAngle = angle;
  const { mesh, shape, rings } = limb;
  const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let k = 0; k < rings.length; k++) {
    const s = rings[k], center = limbCenter(s, shape, angle);
    const lower = clamp((s - (shape.joint - shape.bend)) / (2 * shape.bend), 0, 1);
    // Slightly compress the inner fold on a deep bend, instead of exposing
    // two independent bevels or letting a sharp miter stick through itself.
    const fold = 1 - .12 * Math.min(1, Math.abs(angle) / 1.65) * Math.sin(Math.PI * center.bendT) ** 2;
    const end = k === 0 || k === rings.length - 1 ? .79 : 1;
    const xh = lerp(shape.width, shape.lowerWidth, lower) * .5 * end;
    const zh = lerp(shape.depth, shape.lowerDepth, lower) * .5 * fold * end;
    const r = Math.min(shape.bevel, xh * .8, zh * .8);
    // The inner side must stay inside the local curvature radius. Otherwise
    // a deep crouch can fold the mesh through itself and leave a dark notch.
    const t = center.bendT, u = 1 - t;
    const sine = Math.abs(Math.sin(angle));
    const radius = sine > 1e-5
      ? 2 * shape.bend * Math.hypot(u + t * Math.cos(angle), t * Math.sin(angle)) ** 3 / sine
      : Infinity;
    const innerScale = t > 0 && t < 1 ? Math.min(1, .88 * radius / zh) : 1;
    for (let n = 0; n < sides; n++) {
      const corner = Math.floor(n / cornerSteps), q = n % cornerSteps;
      const theta = corner * Math.PI / 2 + q * Math.PI / (2 * (cornerSteps - 1));
      const sx = corner === 0 || corner === 3 ? 1 : -1;
      const sz = corner < 2 ? 1 : -1;
      const x = sx * (xh - r) + Math.cos(theta) * r;
      let z = sz * (zh - r) + Math.sin(theta) * r;
      if (z * angle < 0) z *= innerScale;
      pos.setXYZ(k * sides + n, x, center.y - z * Math.sin(center.rotation), center.z + z * Math.cos(center.rotation));
    }
  }
  const top = limbCenter(rings[0], shape, angle), bottom = limbCenter(rings[rings.length - 1], shape, angle);
  pos.setXYZ(rings.length * sides, 0, top.y, top.z);
  pos.setXYZ(rings.length * sides + 1, 0, bottom.y, bottom.z);
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}
