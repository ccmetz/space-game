// Run with the two CC0 inputs listed in src/character/ASSETS.md.
import { readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const [rigPath, facePath] = process.argv.slice(2);
const { scene, animations } = await new GLTFLoader().parseAsync(
  Uint8Array.from(readFileSync(rigPath)).buffer,
  '',
);
scene.updateMatrixWorld(true);
const head = scene.getObjectByName('Head');
const chest = scene.getObjectByName('spine_03');
const belt = scene.getObjectByName('pelvis');
const suit = scene.getObjectByName('Mannequin');
const paint = (color, name, metalness = 0) => {
  const mat = new T.MeshStandardMaterial({ color, metalness, roughness: 0.58 });
  mat.name = name;
  return mat;
};
const graphite = paint('#222b35', 'Gaskets', 0.22);
const shell = paint('#ffffff', 'Shell', 0.24);
const trim = paint('#c7c1ac', 'Ceramic', 0.35);
const brass = paint('#d98940', 'Tabs', 0.42);
const light = paint('#87edff', 'Status');
light.emissive.set('#3ed9fa');
const skin = paint('#ffffff', 'Skin');
skin.vertexColors = true;
const brow = paint('#ffffff', 'Brows');
const white = paint('#c8bdb2', 'Sclera');
const iris = paint('#384e48', 'Iris');
const pupil = paint('#151518', 'Pupil');
iris.roughness = 0.29;
pupil.roughness = 0.17;
white.roughness = 0.32;
const fabric = paint('#ffffff', 'Fabric', 0.08);
fabric.vertexColors = true;

// Retain the original finger and toe weights. Trim away the mannequin's helmet
// and tint the gloves, boots and flexible sections of the pressure suit.
for (const [i, mesh] of suit.children.entries()) {
  const g = mesh.geometry;
  const p = g.attributes.position;
  const indices = [];
  for (let k = 0; k < g.index.count; k += 3) {
    const triangle = Array.from(g.index.array.slice(k, k + 3));
    if (triangle.every((v) => p.getY(v) < 1.545)) indices.push(...triangle);
  }
  g.setIndex(indices);
  const colors = [];
  const uv = [];
  for (let v = 0; v < p.count; v++) {
    const x = Math.abs(p.getX(v)),
      y = p.getY(v),
      z = p.getZ(v);
    // Tuck the base layer inside the rigid sleeve and trouser sections.
    if (y > 0.16 && y < 0.91 && x < 0.25) {
      const axis = 0.089 * Math.sign(p.getX(v));
      p.setXYZ(v, axis + (p.getX(v) - axis) * 0.73, y, z * 0.72);
    } else if (x > 0.245 && x < 0.69) {
      p.setXYZ(v, p.getX(v), 1.44 + (y - 1.44) * 0.76, -0.065 + (z + 0.065) * 0.75);
    }
    const value = x > 0.68 || y < 0.22 ? 0.09 : y < 0.94 ? 0.38 : 0.95;
    const stripe = (x > 0.33 && x < 0.35) || (y > 0.24 && y < 0.26);
    const shade = stripe ? 1.5 : value * (0.95 + 0.05 * Math.sin((x + y) * 800));
    colors.push(shade, shade, shade);
    uv.push(x + z * 0.35, y + z * 0.5);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  mesh.material = i ? graphite : fabric;
}

// Fit the MakeHuman head in metres, keeping a short overlap under the collar.
const vertices = [],
  indices = [],
  colors = [],
  lookup = new Map();
let body = false;
for (const line of readFileSync(facePath, 'utf8').split('\n')) {
  if (line.startsWith('v ')) vertices.push(line.split(/\s+/).slice(1, 4).map(Number));
  if (line.startsWith('g ')) body = line.trim() === 'g body';
  if (!body || !line.startsWith('f ')) continue;
  const face = line
    .trim()
    .split(/\s+/)
    .slice(1)
    .map((s) => Number(s.split('/')[0]) - 1);
  if (face.some((v) => vertices[v][1] < 5.85 || Math.abs(vertices[v][0]) > 1)) continue;
  const mapped = face.map((v) => {
    if (!lookup.has(v)) lookup.set(v, lookup.size);
    return lookup.get(v);
  });
  for (let i = 2; i < mapped.length; i++) indices.push(mapped[0], mapped[i - 1], mapped[i]);
}
const positions = [];
const skinUV = [];
for (const v of lookup.keys()) {
  const [x, y, z] = vertices[v];
  positions.push(x * 0.109, 1.565 + (y - 6) * 0.108, (z - 0.48) * 0.109);
  skinUV.push(Math.atan2(x, z - 0.55) / (2 * Math.PI) + 0.5, (y - 5.85) / 2.65);
  const tint = new T.Color(1, 1, 1);
  if (z > 1.14) {
    const lip = Math.exp(-((x / 0.24) ** 4 + ((y - 6.58) / 0.095) ** 2));
    const socket = Math.exp(-(((Math.abs(x) - 0.31) / 0.23) ** 2 + ((y - 7.3) / 0.15) ** 2));
    // Warm the cheeks and nose, with a softer shadow under the lower lip.
    const cheek = Math.exp(-(((Math.abs(x) - 0.42) / 0.28) ** 2 + ((y - 6.98) / 0.24) ** 2));
    const nose = Math.exp(-((x / 0.16) ** 2 + ((y - 6.93) / 0.16) ** 2));
    const chin = Math.exp(-((x / 0.21) ** 2 + ((y - 6.41) / 0.07) ** 2));
    tint.lerp(new T.Color(1, 0.68, 0.63), 0.65 * cheek + 0.55 * nose);
    tint.lerp(new T.Color(0.79, 0.32, 0.36), lip).multiplyScalar(1 - 0.42 * socket - 0.19 * chin);
  }
  colors.push(...tint.toArray());
}
const face = new T.BufferGeometry();
face.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
face.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
face.setAttribute('uv', new T.Float32BufferAttribute(skinUV, 2));
face.setIndex(indices);
face.computeVertexNormals();
const batches = new Map();
// Author panels in the bind pose. Bake them into bone space so the straps,
// face and pack follow the animated spine and head without extra skin weights.
function add(bone, mat, geo, x = 0, y = 0, z = 0) {
  geo.translate(x, y, z).applyMatrix4(bone.matrixWorld.clone().invert());
  const key = bone.name + mat.name;
  if (!batches.has(key)) batches.set(key, { bone, mat, parts: [] });
  batches.get(key).parts.push(geo.index && mat !== skin ? geo.toNonIndexed() : geo);
}
add(head, skin, face);
function panel(bone, mat, x, y, z, w, h, d, angle = 0) {
  add(bone, mat, new RoundedBoxGeometry(w, h, d, 1, 0.014).rotateZ(angle), x, y, z);
}
for (const s of [-1, 1]) {
  const eye = (mat, r, d, z) =>
    add(head, mat, new T.SphereGeometry(1, 18, 12).scale(r, r, d), s * 0.0336, 1.7037, z);
  eye(white, 0.0154, 0.0154, 0.0836);
  eye(iris, 0.0064, 0.002, 0.0976);
  eye(pupil, 0.003, 0.001, 0.099);
  const curve = new T.CatmullRomCurve3(
    [
      [0.014, 1.719, 0.11],
      [0.033, 1.724, 0.104],
      [0.049, 1.724, 0.095],
      [0.059, 1.719, 0.085],
    ].map(([x, y, z]) => new T.Vector3(s * x, y, z)),
  );
  add(head, brow, new T.TubeGeometry(curve, 16, 0.0021, 6));
  panel(chest, graphite, s * 0.115, 1.352, 0.096, 0.048, 0.236, 0.028, -s * 0.16);
  panel(chest, trim, s * 0.12, 1.385, 0.112, 0.04, 0.045, 0.01, -s * 0.16);
  panel(chest, brass, s * 0.117, 1.367, 0.121, 0.024, 0.008, 0.006);
  panel(chest, graphite, s * 0.105, 1.327, -0.166, 0.047, 0.259, 0.07);
  panel(chest, trim, s * 0.105, 1.35, -0.175, 0.051, 0.158, 0.064);
  panel(chest, brass, s * 0.105, 1.275, -0.177, 0.052, 0.02, 0.067);
  panel(belt, graphite, s * 0.155, 1.001, -0.046, 0.066, 0.105, 0.124);
  panel(belt, shell, s * 0.162, 1.017, -0.047, 0.071, 0.054, 0.13);
}
panel(chest, graphite, 0, 1.33, -0.157, 0.205, 0.323, 0.103);
panel(chest, shell, 0, 1.345, -0.206, 0.17, 0.254, 0.054);
panel(chest, graphite, 0, 1.395, -0.234, 0.115, 0.063, 0.012);
panel(chest, light, 0, 1.395, -0.241, 0.081, 0.012, 0.005);
for (let i = 0; i < 6; i++)
  panel(chest, graphite, 0, 1.255 + i * 0.015, -0.234, 0.108, 0.007, 0.007);
panel(chest, graphite, 0, 1.325, 0.124, 0.156, 0.103, 0.034);
panel(chest, trim, 0, 1.325, 0.144, 0.136, 0.083, 0.012);
panel(chest, graphite, 0, 1.325, 0.152, 0.11, 0.051, 0.006);
panel(chest, light, -0.021, 1.332, 0.156, 0.051, 0.009, 0.004);
add(
  belt,
  graphite,
  new T.CylinderGeometry(0.162, 0.169, 0.069, 36).scale(1, 1, 0.88),
  0,
  1.01,
  -0.041,
);
panel(belt, trim, 0, 1.01, 0.133, 0.092, 0.058, 0.018);
for (const [y, r, mat] of [
  [1.502, 0.031, graphite],
  [1.525, 0.013, trim],
  [1.542, 0.012, graphite],
]) {
  add(chest, mat, new T.TorusGeometry(0.103, r, 10, 48).rotateX(Math.PI / 2), 0, y, -0.028);
}
// The flexible suit overlaps the hard shells at the waist, elbows and knees.
// Each row describes a cross section along the limb in the extended pose.
function sleeve(bone, mat, x, z, rows, side = 0) {
  const points = rows.map(([h, r]) => new T.Vector2(r, h));
  const geo = new T.LatheGeometry(points, 32);
  if (side) geo.rotateZ((-side * Math.PI) / 2).translate(0, 1.44, 0);
  else geo.scale(1, 1, bone === chest ? 0.89 : 1.12);
  add(bone, mat, geo, x, 0, z);
}
sleeve(head, graphite, 0, 0.003, [
  [1.47, 0.048],
  [1.54, 0.068],
  [1.56, 0.066],
  [1.58, 0.059],
  [1.586, 0.043],
]);
add(chest, graphite, new T.CylinderGeometry(0.092, 0.11, 0.092, 40), 0, 1.506, -0.025);
sleeve(scene.getObjectByName('spine_01'), graphite, 0, -0.035, [
  [0.97, 0.129],
  [1.02, 0.146],
  [1.08, 0.142],
  [1.09, 0.145],
  [1.12, 0.142],
  [1.13, 0.145],
  [1.19, 0.145],
  [1.24, 0.139],
]);
sleeve(chest, shell, 0, -0.038, [
  [1.164, 0.139],
  [1.181, 0.155],
  [1.21, 0.159],
  [1.27, 0.169],
  [1.35, 0.177],
  [1.4, 0.172],
  [1.44, 0.134],
]);
sleeve(belt, graphite, 0, -0.05, [
  [0.865, 0.074],
  [0.895, 0.128],
  [0.94, 0.153],
  [1.005, 0.141],
]);
for (const s of [-1, 1]) {
  const bone = (name) => scene.getObjectByName(name + (s === 1 ? '_l' : '_r'));
  const thigh = bone('thigh'),
    calf = bone('calf'),
    arm = bone('upperarm'),
    forearm = bone('lowerarm');
  sleeve(thigh, shell, s * 0.089, 0, [
    [0.525, 0.061],
    [0.563, 0.068],
    [0.59, 0.073],
    [0.598, 0.074],
    [0.61, 0.072],
    [0.66, 0.08],
    [0.715, 0.083],
    [0.85, 0.092],
    [0.89, 0.088],
    [0.93, 0.076],
  ]);
  sleeve(thigh, graphite, s * 0.089, 0, [
    [0.67, 0.082],
    [0.694, 0.085],
    [0.698, 0.082],
  ]);
  panel(thigh, graphite, s * 0.168, 0.735, 0, 0.058, 0.158, 0.132);
  panel(thigh, shell, s * 0.178, 0.737, 0.002, 0.053, 0.145, 0.125);
  panel(thigh, trim, s * 0.203, 0.76, 0, 0.009, 0.014, 0.085);
  sleeve(calf, graphite, s * 0.089, -0.014, [
    [0.075, 0.051],
    [0.136, 0.066],
    [0.203, 0.058],
    [0.21, 0.062],
    [0.23, 0.06],
    [0.237, 0.063],
    [0.27, 0.062],
    [0.36, 0.076],
    [0.415, 0.074],
    [0.49, 0.063],
    [0.525, 0.059],
  ]);
  sleeve(calf, shell, s * 0.089, -0.014, [
    [0.28, 0.064],
    [0.355, 0.078],
    [0.41, 0.077],
    [0.48, 0.066],
  ]);
  panel(calf, graphite, s * 0.089, 0.515, 0.062, 0.118, 0.143, 0.042);
  panel(calf, shell, s * 0.089, 0.52, 0.085, 0.096, 0.113, 0.018);
  sleeve(
    arm,
    shell,
    0,
    -0.065,
    [
      [0.175, 0.046],
      [0.213, 0.083],
      [0.246, 0.089],
      [0.28, 0.086],
      [0.31, 0.075],
      [0.345, 0.07],
      [0.4, 0.065],
      [0.455, 0.056],
    ],
    s,
  );
  sleeve(
    arm,
    trim,
    0,
    -0.065,
    [
      [0.313, 0.076],
      [0.333, 0.074],
    ],
    s,
  );
  sleeve(
    forearm,
    graphite,
    0,
    -0.065,
    [
      [0.45, 0.05],
      [0.5, 0.064],
      [0.58, 0.06],
      [0.685, 0.046],
      [0.7, 0.05],
      [0.725, 0.048],
      [0.75, 0.042],
    ],
    s,
  );
  sleeve(
    forearm,
    shell,
    0,
    -0.065,
    [
      [0.516, 0.066],
      [0.58, 0.062],
      [0.674, 0.05],
    ],
    s,
  );
  sleeve(
    forearm,
    brass,
    0,
    -0.065,
    [
      [0.69, 0.05],
      [0.701, 0.052],
    ],
    s,
  );
}
for (const { bone, mat, parts } of batches.values()) {
  const mesh = new T.Mesh(mergeVertices(mergeGeometries(parts)), mat);
  mesh.name = bone.name + '_' + mat.name;
  bone.add(mesh);
}
// Three's binary exporter uses the browser FileReader API to assemble blobs.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const clips = animations.filter((a) => ['Idle_Loop', 'Walk_Loop', 'Sprint_Loop'].includes(a.name));
// Bake a lower, rolling step into the walk. Each point gives ankle height,
// forward position and boot pitch. During stance the boot travels back at
// deck speed. The heel lifts before the toes leave the floor.
const step = new T.CatmullRomCurve3(
  [
    [0.115, 0.285, -0.19],
    [0.105, 0.194, -0.035],
    [0.104, 0.102, 0],
    [0.104, 0.011, 0],
    [0.104, -0.08, 0],
    [0.105, -0.171, 0.006],
    [0.122, -0.254, 0.12],
    [0.155, -0.312, 0.41],
    [0.189, -0.359, 0.69],
    [0.212, -0.391, 0.79],
    [0.225, -0.363, 0.77],
    [0.211, -0.243, 0.58],
    [0.167, -0.054, 0.23],
    [0.137, 0.136, -0.04],
    [0.128, 0.277, -0.2],
    [0.122, 0.327, -0.25],
  ].map((p) => new T.Vector3(...p)),
  true,
  'catmullrom',
);
const worldPosition = (bone) => bone.getWorldPosition(new T.Vector3());
const rotation = (bone) => bone.getWorldQuaternion(new T.Quaternion());
const legs = ['l', 'r'].map((side) => {
  const [hip, knee, ankle, toe] = ['thigh', 'calf', 'foot', 'ball'].map((name) =>
    scene.getObjectByName(name + '_' + side),
  );
  return { hip, knee, ankle, toe, flat: rotation(ankle), toeRest: toe.quaternion.clone() };
});

// Aim each segment in world space, then store the rotation relative to its parent.
function aim(bone, child, target) {
  const start = worldPosition(bone);
  const turn = new T.Quaternion().setFromUnitVectors(
    worldPosition(child).sub(start).normalize(),
    target.clone().sub(start).normalize(),
  );
  bone.quaternion.copy(rotation(bone.parent).invert().multiply(turn).multiply(rotation(bone)));
}
function walkPose(phase) {
  const height = 0.879 - 0.012 * Math.cos(phase * 4 * Math.PI);
  belt.position.add(
    new T.Vector3(0, height - worldPosition(belt).y, 0).applyQuaternion(
      rotation(belt.parent).invert(),
    ),
  );
  for (const [i, { hip, knee, ankle, toe, flat, toeRest }] of legs.entries()) {
    const p = step.getPoint((phase + i * 0.5) % 1);
    const foot = new T.Vector3(i === 0 ? 0.093 : -0.093, p.x, p.y);
    const origin = worldPosition(hip);
    const direction = foot.clone().sub(origin);
    const length = direction.length();
    direction.normalize();
    // Solve the triangle formed by thigh, shin and hip-to-ankle distance.
    // Keeping a little bend at full extension avoids a sharp knee snap.
    const thigh = knee.position.length(),
      shin = ankle.position.length();
    const along = (thigh * thigh - shin * shin + length * length) / (2 * length);
    const bend = Math.sqrt(Math.max(0.0004, thigh * thigh - along * along));
    const forward = new T.Vector3(0, 0, 1).addScaledVector(direction, -direction.z).normalize();
    const joint = origin.addScaledVector(direction, along).addScaledVector(forward, bend);
    aim(hip, knee, joint);
    aim(knee, ankle, foot);
    const pitch = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), p.z);
    ankle.quaternion.copy(rotation(knee).invert().multiply(pitch).multiply(flat));
    toe.quaternion.copy(toeRest);
    // Keep the toe pad flat as the heel rolls up off the deck.
    if (p.z > 0)
      toe.quaternion.copy(
        rotation(ankle)
          .invert()
          .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -p.z * 0.86))
          .multiply(rotation(toe)),
      );
  }
}
// Sample the actual soles once at export time. Lift only penetrating frames,
// preserving the flight phase of the sprint without doing skinning on the CPU in game.
const boots = suit.children[0];
const soles = [];
const rest = boots.geometry.attributes.position;
for (let i = 0; i < rest.count; i++) if (rest.getY(i) < 0.22) soles.push(i);
const point = new T.Vector3();
for (const clip of clips) {
  const mixer = new T.AnimationMixer(scene);
  const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  const track = clip.tracks.find((t) => t.name === 'pelvis.position');
  const times = [],
    values = [];
  const joints =
    clip.name === 'Walk_Loop'
      ? legs.flatMap(({ hip, knee, ankle, toe }) => [hip, knee, ankle, toe])
      : [];
  const rotations = joints.map(() => []);
  const frames = Math.round(clip.duration * 240);
  for (let i = 0; i <= frames; i++) {
    const time = (clip.duration * i) / frames;
    mixer.setTime(time);
    if (joints.length) {
      walkPose(i / frames);
      joints.forEach((bone, index) => rotations[index].push(...bone.quaternion.toArray()));
    }
    scene.updateMatrixWorld(true);
    let floor = 0;
    for (const index of soles) floor = Math.min(floor, boots.getVertexPosition(index, point).y);
    const corrected = belt.position.clone();
    const lift = new T.Vector3(0, -floor, 0).applyQuaternion(
      belt.parent.getWorldQuaternion(new T.Quaternion()).invert(),
    );
    corrected.add(lift);
    times.push(time);
    values.push(...corrected.toArray());
  }
  mixer.stopAllAction();
  joints.forEach((bone, index) => {
    const keys = clip.tracks.find((t) => t.name === bone.name + '.quaternion');
    keys.times = new Float32Array(times);
    keys.values = new Float32Array(rotations[index]);
  });
  track.times = new Float32Array(times);
  track.values = new Float32Array(values);
}
const out = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips });
writeFileSync('src/character/crew.glb', new Uint8Array(out));
