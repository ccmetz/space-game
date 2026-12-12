import {
  actions,
  controlStorageKey,
  readControls,
  stationKey,
  type StationControls,
  type StationAction,
} from './controls.ts';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createShip } from '../ships/ship.ts';
import { createPlanet } from '../worlds/planets.ts';
import {
  type Character,
  suitColors,
  skinTones,
  hairColors,
  hairStyles,
} from '../character/character.ts';
import { characterSpeeds, createCrewMember, type CharacterAppearance } from '../character/model.ts';
import { createRenderer } from '../graphics/renderer.ts';
import { createStore } from '../state.ts';

export const promenade = {
  name: 'Orbital promenade',
  description: 'Habitat ring · Follow the illuminated signs',
};
export const rooms = [
  {
    name: 'Docking bay',
    angle: -Math.PI / 2,
    color: '#edba77',
    description: 'Flight deck · Ships ready for departure',
    code: '01',
  },
  {
    name: 'Control room',
    angle: Math.PI,
    color: '#77d7ec',
    description: 'Navigation · Station operations',
    code: '02',
  },
  {
    name: 'Commons',
    angle: Math.PI / 2,
    color: '#9ac7a2',
    description: 'Mess hall · Meet the crew',
    code: '03',
  },
  {
    name: 'Your quarters',
    angle: 0,
    color: '#bba4e4',
    description: 'Private cabin · A place to call home',
    code: '04',
  },
] as const;
export const concourse = {
  name: 'Central concourse',
  description: 'Observation gallery · Habitat ring',
};
export const residential = {
  name: 'Residential corridor',
  description: 'Cabin 04 · Concourse access',
};
export const galleryRadius = 19;
export const galleryAngle = Math.PI / 4;
const innerRadius = 26;
const outerRadius = 34;
export const stationSpawn = { x: 0, z: 56 };

// Each room uses the same outward-facing coordinates. This keeps its passage,
// furnishings, walls, and signs aligned wherever it attaches to the ring.
function worldPoint(angle: number, side: number, outward: number) {
  return {
    x: Math.sin(angle) * outward + Math.cos(angle) * side,
    z: Math.cos(angle) * outward - Math.sin(angle) * side,
  };
}
function localPoint(angle: number, x: number, z: number) {
  return {
    side: Math.cos(angle) * x - Math.sin(angle) * z,
    outward: Math.sin(angle) * x + Math.cos(angle) * z,
  };
}
interface Obstacle {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  kind: string;
  angle: number;
}
const furniture: Obstacle[] = [];
function furnish(
  roomIndex: number,
  side: number,
  outward: number,
  width: number,
  depth: number,
  height: number,
  kind: string,
) {
  const angle = rooms[roomIndex].angle;
  furniture.push({ ...worldPoint(angle, side, outward), width, depth, height, kind, angle });
}
furnish(3, 6, 53, 3, 5, 0.65, 'bed'); // Bed
furnish(3, -6, 55, 5, 1.8, 1.1, 'desk'); // Cabin desk
furnish(3, 8, 44, 1.5, 3, 2.6, 'locker'); // Locker
furnish(2, 0, 52, 6, 2.5, 1, 'table'); // Mess table
furnish(2, -8, 46, 2, 4, 2, 'supplies'); // Supplies
furnish(1, 0, 56, 10, 2, 1.2, 'console'); // Control consoles
furnish(1, 5, 47, 3, 3, 1, 'navigation'); // Navigation display
furnish(0, 0, 53, 8, 9, 2, 'ship'); // Parked ship
for (const side of [-2, 2])
  for (const outward of [49.5, 54.5]) furnish(2, side, outward, 1.1, 0.8, 0.6, 'seat');

for (const side of [-1, 1]) {
  furnish(3, side * 8, 27, 4, 1.4, 0.55, 'bench');
  furnish(3, side * 5, 27, 1.6, 1.4, 0.85, 'planter');
}
furnish(3, -6, 45, 5, 1.8, 0.52, 'sofa');
furnish(3, -6, 48, 3, 1.4, 0.45, 'coffee');
furnish(3, -9, 45, 1, 1, 0.85, 'planter');

function inGallery(x: number, z: number) {
  return Math.abs(Math.atan2(x, z)) <= galleryAngle && Math.hypot(x, z) <= outerRadius;
}

function insideFloor(x: number, z: number) {
  const radius = Math.hypot(x, z);
  if (radius >= galleryRadius && inGallery(x, z)) return true;
  if (radius >= innerRadius && radius <= outerRadius) return true;
  return rooms.some((room) => {
    const { side, outward } = localPoint(room.angle, x, z);
    return (
      (Math.abs(side) <= 3 && outward >= 32 && outward <= 40.2) ||
      (Math.abs(side) <= 11 && outward >= 40 && outward <= 62)
    );
  });
}
export function roomAt(x: number, z: number) {
  if (inGallery(x, z) && Math.hypot(x, z) >= galleryRadius) return concourse;
  if (Math.abs(x) <= 3 && z >= 34 && z < 40) return residential;
  return (
    rooms.find((room) => {
      const { side, outward } = localPoint(room.angle, x, z);
      return Math.abs(side) <= 11 && outward >= 40 && outward <= 62;
    }) ?? promenade
  );
}
export function canStand(x: number, z: number) {
  // Check the player's footprint against the union of corridor, passages, and rooms.
  // Checking each area separately would leave invisible barriers at their joins.
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    if (!insideFloor(x + Math.cos(angle) * 0.4, z + Math.sin(angle) * 0.4)) return false;
  }
  return !furniture.some((item) => {
    const local = localPoint(item.angle, x - item.x, z - item.z);
    return (
      Math.abs(local.side) < item.width / 2 + 0.4 && Math.abs(local.outward) < item.depth / 2 + 0.4
    );
  });
}

export interface StationInteraction {
  id: string;
  label: string;
  x: number;
  z: number;
  dialogue: string;
  board?: boolean;
}
const crew = [
  {
    name: 'Mara · Dockmaster',
    heading: -Math.PI / 2,
    ...worldPoint(rooms[0].angle, -5, 46),
    line: 'Your shuttle is ready. The boarding terminal beside the ship will take you to flight preparation.',
  },
  {
    name: 'Ivo · Navigator',
    heading: Math.PI,
    ...worldPoint(rooms[1].angle, -4, 52),
    line: 'Wayfarer is a home between worlds. Check the navigation table before heading into the unknown.',
  },
  {
    name: 'Ren · Engineer',
    heading: Math.PI / 2,
    ...worldPoint(rooms[2].angle, 5, 46),
    line: 'One continuous loop. Quarters, commons, control, docks. Take either direction; you’ll always find your way back.',
  },
  {
    name: 'Sol · Crew',
    heading: -Math.PI / 2,
    ...worldPoint(rooms[2].angle, -4, 53),
    line: 'Grab something from the dispenser. Watching the stars from the promenade never gets old.',
  },
  {
    name: 'Ada · Surveyor',
    heading: (-3 * Math.PI) / 4,
    ...worldPoint(Math.PI / 4, 0, 28),
    line: 'I’ve been watching that planet all morning. Someday we’ll set foot down there.',
  },
  {
    name: 'Tess · Technician',
    heading: (3 * Math.PI) / 4,
    ...worldPoint(-Math.PI / 4, 0, 32),
    line: 'The observation glass is rated for micrometeorites. You can enjoy the view.',
  },
  {
    name: 'Niko · Flight technician',
    ...worldPoint(rooms[0].angle, 6.5, 56),
    heading: Math.PI,
    line: 'Coolant lines are holding steady. We inspect every shuttle before clearing it for departure.',
  },
  {
    name: 'Lena · Operations',
    ...worldPoint(rooms[1].angle, 3, 54),
    heading: Math.PI,
    line: 'Air, water, power. Keep those three happy and a station starts to feel like a town.',
  },
  {
    name: 'Jules · Botanist',
    ...worldPoint(rooms[2].angle, -4, 50.5),
    heading: Math.PI / 2,
    line: 'Sol keeps asking when the next hydroponics harvest is ready. Another two days, if the grow lights behave.',
  },
  {
    name: 'Oren · Cargo pilot',
    ...worldPoint((-3 * Math.PI) / 4, 0, 28),
    heading: Math.PI / 4,
    line: 'Between deliveries I come here for the quiet. Best view on the whole station.',
  },
];
export const stationInteractions: StationInteraction[] = [
  ...crew.map((npc, index) => ({
    id: `crew-${index}`,
    label: `Talk to ${npc.name}`,
    x: npc.x,
    z: npc.z,
    dialogue: `${npc.name}: ${npc.line}`,
  })),
  {
    id: 'bunk',
    label: 'Rest in your bunk',
    ...worldPoint(0, 3.7, 53),
    dialogue:
      'You take a moment to rest. Your cabin is quiet, and the hum of the station feels like home.',
  },
  {
    id: 'desk',
    label: 'Read your welcome message',
    ...worldPoint(0, -6, 53),
    dialogue:
      'CREW SERVICES: Cabin 04 is yours. Explore the habitat ring, meet the crew, and report to Dock 01 when you’re ready to depart.',
  },
  {
    id: 'navigation',
    label: 'Inspect the star chart',
    ...worldPoint(Math.PI, 2.5, 47),
    dialogue:
      'NAVIGATION: Pelagos and the surrounding worlds await. Your ship’s navigation system can plot a jump after departure.',
  },
  {
    id: 'supplies',
    label: 'Use the refreshment dispenser',
    ...worldPoint(Math.PI / 2, -6, 46),
    dialogue: 'The dispenser serves a warm drink. A small comfort, a long way from home.',
  },
  {
    id: 'shuttle',
    label: 'Board shuttle',
    ...worldPoint(-Math.PI / 2, 5.8, 50),
    dialogue: '',
    board: true,
  },
];
export function interactionAt(x: number, z: number) {
  // A nearby prompt must also be reachable on this side of the wall. Sample the
  // line to the interaction so crew in an adjacent compartment cannot talk through walls.
  return stationInteractions
    .filter((item) => {
      const distance = Math.hypot(item.x - x, item.z - z);
      if (distance > 2.6) return false;
      for (let t = 0; t <= 1; t += 0.1) {
        if (!insideFloor(x + (item.x - x) * t, z + (item.z - z) * t)) return false;
      }
      return true;
    })
    .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
}

export function createStation(onBoard: () => void = () => {}) {
  let controls = readControls();
  let capture = () => {};
  let releaseMouse = () => {};
  const store = createStore({
    controls,
    controlsSaved: true,
    captured: false,
    captureFailed: false,
    running: false,
    autoRun: false,
    mapVisible: true,
    room: 'Your quarters',
    paused: false,
    ready: false,
    error: '',
    nearby: '',
    dialogue: '',
    canBoard: false,
    x: stationSpawn.x,
    z: stationSpawn.z,
    heading: Math.PI,
  });
  const keys = new Set<string>();
  let interact = () => {};
  let turn = (_x: number, _y: number) => {};
  function pause(paused: boolean) {
    keys.clear();
    store.update({ paused, autoRun: false });
    if (paused) releaseMouse();
    else capture();
  }
  function press(key: string) {
    if (store.getSnapshot().paused) return;
    const code = stationKey(key);
    if (code === controls.bindings.forward || code === controls.bindings.back)
      store.update({ autoRun: false });
    keys.add(code);
  }
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    press,
    release: (key: string) => keys.delete(stationKey(key)),
    setControls(next: StationControls) {
      keys.clear();
      if (next.bindings.run !== controls.bindings.run) store.update({ running: false });
      controls = next;
      let controlsSaved = true;
      try {
        localStorage.setItem(controlStorageKey, JSON.stringify(next));
      } catch {
        controlsSaved = false;
      }
      store.update({ controls, controlsSaved, captureFailed: false, autoRun: false });
      if (controls.mode === 'follow') releaseMouse();
    },
    look: (x: number, y: number) => turn(x, y),
    togglePause: () => pause(!store.getSnapshot().paused),
    interact: () => interact(),
    start(canvas: HTMLCanvasElement, character: Readonly<Character>) {
      store.update({
        captured: false,
        captureFailed: false,
        autoRun: false,
        running: false,
        room: 'Your quarters',
        paused: false,
        ready: false,
        error: '',
        nearby: '',
        dialogue: '',
        canBoard: false,
        x: stationSpawn.x,
        z: stationSpawn.z,
        heading: Math.PI,
      });
      keys.clear();
      const events = new AbortController();
      const textures: THREE.Texture[] = [];
      const disposeCharacters: (() => void)[] = [];
      let graphics: ReturnType<typeof createRenderer> | undefined;
      const cleanup = () => {
        events.abort();
        releaseMouse();
        releaseMouse = capture = () => {};
        keys.clear();
        interact = () => {};
        turn = () => {};
        textures.forEach((texture) => texture.dispose());
        disposeCharacters.forEach((dispose) => dispose());
        graphics?.dispose();
      };
      try {
        const renderer = createRenderer(canvas, 'station');
        graphics = renderer;
        renderer.scene.background = new THREE.Color('#030912');
        renderer.scene.fog = new THREE.Fog('#0a1725', 45, 150);
        renderer.camera.fov = 67;
        renderer.camera.near = 0.08;
        renderer.camera.updateProjectionMatrix();
        const cameraBlockers: THREE.Object3D[] = [];
        type Finish = 'deck' | 'panel' | 'alloy' | 'fabric' | 'display';
        const surfaceMaps = new Map<
          Finish,
          {
            map: THREE.DataTexture;
            bumpMap: THREE.DataTexture;
            roughnessMap: THREE.DataTexture;
          }
        >();
        // Build small, seamless material tiles once. The same seams, fasteners, and
        // scuffs affect color, surface depth, and how the light catches each panel.
        for (const finish of ['deck', 'panel', 'alloy', 'fabric'] as const) {
          const size = 256;
          const color = new Uint8Array(size * size * 4);
          const height = new Uint8Array(color.length);
          const roughness = new Uint8Array(color.length);
          for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
              const index = (y * size + x) * 4;
              const grain = (Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1;
              const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
              const bolt = Math.hypot(
                Math.min(Math.abs(x - 13), Math.abs(x - 243)),
                Math.min(Math.abs(y - 13), Math.abs(y - 243)),
              );
              let shade = 224 + grain * 9;
              let depth = 130 + grain * 4;
              let matte = 180 + grain * 15;
              if (finish === 'deck' || finish === 'panel') {
                if (edge < 3) {
                  shade = 65;
                  depth = 70;
                  matte = 230;
                } else if (edge < 6) {
                  shade = 180;
                  depth = 115;
                }
                if (bolt < 3.5) {
                  shade = bolt < 2 ? 100 : 205;
                  depth = bolt < 2 ? 95 : 155;
                  matte = 125;
                }
                // Raised tread stays away from panel edges; fine scratches break
                // up the broad highlights without making the whole floor noisy.
                if (finish === 'deck' && edge > 24 && (x + y) % 32 < 3) {
                  shade -= 24;
                  depth += 18;
                }
                if (y % 73 === 18 && x > 45 && x < 95) {
                  shade += 12;
                  matte -= 40;
                }
              } else if (finish === 'alloy') {
                shade += Math.sin(y * 2.4) * 9;
                matte = 115 + grain * 20;
              } else {
                const weave = (x % 4 < 2 ? 1 : -1) * (y % 4 < 2 ? 1 : -1);
                shade += weave * 12;
                depth += weave * 15;
                matte = 240;
              }
              for (let channel = 0; channel < 3; channel++) {
                color[index + channel] = shade;
                height[index + channel] = depth;
                roughness[index + channel] = matte;
              }
              color[index + 3] = height[index + 3] = roughness[index + 3] = 255;
            }
          }
          const makeMap = (pixels: Uint8Array, colored = false) => {
            const texture = new THREE.DataTexture(pixels, size, size);
            texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
            texture.magFilter = THREE.LinearFilter;
            texture.minFilter = THREE.LinearMipmapLinearFilter;
            texture.generateMipmaps = true;
            texture.anisotropy = 4;
            if (colored) texture.colorSpace = THREE.SRGBColorSpace;
            texture.needsUpdate = true;
            textures.push(texture);
            return texture;
          };
          surfaceMaps.set(finish, {
            map: makeMap(color, true),
            bumpMap: makeMap(height),
            roughnessMap: makeMap(roughness),
          });
        }
        const materialCache = new Map<string, THREE.MeshStandardMaterial>();
        const material = (color: string, glow: boolean, finish: Finish = 'panel') => {
          if (finish === 'display') return displayMaterial;
          const key = `${color}-${glow}-${finish}`;
          let result = materialCache.get(key);
          if (!result) {
            result = new THREE.MeshStandardMaterial({
              color,
              ...(!glow ? surfaceMaps.get(finish) : {}),
              bumpScale: finish === 'deck' ? 0.025 : 0.012,
              roughness: finish === 'fabric' ? 1 : 0.85,
              metalness: finish === 'fabric' ? 0 : finish === 'alloy' ? 0.65 : 0.35,
              emissive: glow ? color : '#000000',
              emissiveIntensity: glow ? 1.2 : 0,
              side: THREE.DoubleSide,
            });
            materialCache.set(key, result);
          }
          return result;
        };
        const displayMaterial = new THREE.MeshStandardMaterial({
          color: '#b7d8dc',
          emissive: '#88bcc5',
          emissiveIntensity: 0.45,
          roughness: 0.3,
          metalness: 0.1,
        });
        const displayCanvas = document.createElement('canvas');
        displayCanvas.width = 1024;
        displayCanvas.height = 512;
        const displayContext = displayCanvas.getContext('2d');
        if (displayContext) {
          const ctx = displayContext;
          ctx.fillStyle = '#0b1820';
          ctx.fillRect(0, 0, 1024, 512);
          ctx.fillStyle = '#8dbbc4';
          ctx.font = '24px monospace';
          ctx.fillText('WAYFARER / SYSTEM MONITOR', 36, 48);
          ctx.fillStyle = '#42616b';
          ctx.fillRect(36, 68, 952, 2);
          for (let row = 0; row < 3; row++) {
            const y = 125 + row * 120;
            ctx.fillStyle = '#76919a';
            ctx.font = '20px monospace';
            ctx.fillText(['LIFE SUPPORT', 'POWER GRID', 'DOCK TELEMETRY'][row], 36, y);
            ctx.fillStyle = '#b4d5cf';
            ctx.font = '30px monospace';
            ctx.fillText(['101.3 kPa', '98.4 %', 'LINK ACTIVE'][row], 36, y + 44);
            ctx.strokeStyle = '#67a9ad';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let x = 330; x < 980; x += 4) {
              const wave = Math.sin(x * 0.025 + row * 2) * Math.sin(x * 0.006) * 22;
              if (x === 330) ctx.moveTo(x, y + 20 + wave);
              else ctx.lineTo(x, y + 20 + wave);
            }
            ctx.stroke();
            ctx.fillStyle = '#27414c';
            ctx.fillRect(330, y + 57, 650, 1);
          }
          const texture = new THREE.CanvasTexture(displayCanvas);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = 4;
          textures.push(texture);
          displayMaterial.map = displayMaterial.emissiveMap = texture;
        }
        const panels: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>[] = [];
        const box = (
          x: number,
          y: number,
          z: number,
          w: number,
          h: number,
          d: number,
          color: string,
          glow = false,
          angle = 0,
          solid = false,
          finish: Finish = 'panel',
        ) => {
          const geometry = new THREE.BoxGeometry(w, h, d);
          const uv = geometry.getAttribute('uv');
          const tileSize = finish === 'fabric' ? 0.5 : finish === 'alloy' ? 1 : 2;
          const faces = [
            [d, h],
            [d, h],
            [w, d],
            [w, d],
            [w, h],
            [w, h],
          ];
          // Box faces have different sizes. Scale each face separately so a two
          // meter plate stays two meters wide on a wall, floor, or long corridor.
          for (let face = 0; finish !== 'display' && face < faces.length; face++) {
            const [width, height] = faces[face];
            for (let vertex = face * 4; vertex < face * 4 + 4; vertex++) {
              uv.setXY(
                vertex,
                (uv.getX(vertex) * width) / tileSize,
                (uv.getY(vertex) * height) / tileSize,
              );
            }
          }
          const mesh = new THREE.Mesh(geometry, material(color, glow, finish));
          mesh.position.set(x, y, z);
          mesh.rotation.y = angle;
          panels.push(mesh);
          if (solid) cameraBlockers.push(mesh);
          return mesh;
        };
        const radialBox = (
          angle: number,
          side: number,
          outward: number,
          y: number,
          w: number,
          h: number,
          d: number,
          color: string,
          glow = false,
          solid = false,
          finish: Finish = 'panel',
        ) => {
          const p = worldPoint(angle, side, outward);
          return box(p.x, y, p.z, w, h, d, color, glow, angle, solid, finish);
        };
        const sign = (
          text: string,
          x: number,
          y: number,
          z: number,
          angle: number,
          color = '#a9e8f3',
          width = 4,
        ) => {
          const surface = document.createElement('canvas');
          surface.width = 1024;
          surface.height = 160;
          const ctx = surface.getContext('2d');
          if (!ctx) return;
          ctx.fillStyle = '#0c1e2d';
          ctx.fillRect(0, 0, 1024, 160);
          ctx.fillStyle = color;
          ctx.fillRect(0, 150, 1024, 6);
          ctx.font = '500 50px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, 512, 80, 970);
          const texture = new THREE.CanvasTexture(surface);
          texture.colorSpace = THREE.SRGBColorSpace;
          textures.push(texture);
          const mesh = new THREE.Mesh(
            new THREE.PlaneGeometry(width, width / 6.4),
            new THREE.MeshBasicMaterial({ map: texture }),
          );
          mesh.position.set(x, y, z);
          mesh.rotation.y = angle;
          renderer.scene.add(mesh);
        };
        const ring = (radius: number, tube: number, y: number, color: string) => {
          const mesh = new THREE.Mesh(
            new THREE.TorusGeometry(radius, tube, 6, 160),
            material(color, true),
          );
          mesh.rotation.x = Math.PI / 2;
          mesh.position.y = y;
          renderer.scene.add(mesh);
        };
        const deck = new THREE.RingGeometry(innerRadius, outerRadius, 192);
        const deckPositions = deck.getAttribute('position');
        const deckUV = deck.getAttribute('uv');
        // Project deck tiles onto the ring instead of stretching one tile around it.
        for (let vertex = 0; vertex < deckPositions.count; vertex++) {
          deckUV.setXY(vertex, deckPositions.getX(vertex) / 2, deckPositions.getY(vertex) / 2);
        }
        const floor = new THREE.Mesh(deck, material('#65737a', false, 'deck'));
        floor.rotation.x = -Math.PI / 2;
        renderer.scene.add(floor);
        // Floor lanes lead to the doors; low walls keep the cutaway view readable.
        // The new enclosed promenade keeps those lanes, with full-height glass above its low inner wall.
        ring(27, 0.035, 0.025, '#73c9de');
        ring(33, 0.035, 0.025, '#73c9de');
        const glass = new THREE.MeshStandardMaterial({
          color: '#36566d',
          transparent: true,
          opacity: 0.22,
          metalness: 0.45,
          roughness: 0.15,
          side: THREE.DoubleSide,
        });
        // RingGeometry starts on +X, while station angles start on +Z.
        const gallery = new THREE.Mesh(
          new THREE.RingGeometry(
            galleryRadius,
            innerRadius,
            48,
            1,
            -Math.PI / 2 - galleryAngle,
            galleryAngle * 2,
          ),
          material('#a9b3b5', false, 'deck'),
        );
        const vertices = gallery.geometry.getAttribute('position');
        for (let i = 0; i < vertices.count; i++)
          gallery.geometry.getAttribute('uv').setXY(i, vertices.getX(i) / 2, vertices.getY(i) / 2);
        gallery.rotation.x = -Math.PI / 2;
        renderer.scene.add(gallery);
        const count = 128;
        for (let i = 0; i < count; i++) {
          const angle = ((i + 0.5) / count) * Math.PI * 2;
          const doorway = rooms.some(
            (room) =>
              Math.abs(Math.sin(angle - room.angle) * outerRadius) < 3.1 &&
              Math.cos(angle - room.angle) > 0,
          );
          const segment = (Math.PI * 2) / count;
          if (Math.cos(angle) > Math.cos(galleryAngle)) {
            // A second tier of service windows looks out over the public deck.
            const span = 34 * segment + 0.04;
            if (!doorway) radialBox(angle, 0, 34, 2.4, span, 4.8, 0.26, '#647582', false, true);
            radialBox(angle, 0, 34, 8.4, span, 7.2, 0.3, '#273846', false, true);
            radialBox(angle, 0, 32.6, 5.3, span, 0.75, 3.2, '#526877');
            radialBox(angle, 0, 31, 5.14, span, 0.09, 0.1, '#ffd298', true);
            radialBox(angle, 0, 32, 7.4, span - 0.16, 3.45, 0.18, '#152a38');
            for (const y of [6.2, 8.8])
              radialBox(
                angle,
                0,
                31.88,
                y,
                span - 0.3,
                0.09,
                0.08,
                i % 3 ? '#98dbf8' : '#ffbe73',
                true,
              );
            radialBox(angle, 0, 26.5, 12, span, 0.32, 15.3, '#283947', false, true);
            radialBox(angle, 0, 19, 0.48, 19 * segment + 0.02, 0.96, 0.2, '#455762', false, true);
            radialBox(angle, 0, 19.12, 1, 19 * segment + 0.02, 0.065, 0.07, '#92e8ff', true);
            radialBox(angle, 0, 19, 6.4, 19 * segment, 11, 0.08, '#354b5c', false, true).material =
              glass;
            if (i % 4 === 0) {
              radialBox(angle, 0, 19.15, 6, 0.18, 12, 0.35, '#354658');
              radialBox(angle, 0, 26.5, 11.5, 0.34, 0.65, 15, '#84949b');
              radialBox(angle, 0, 26.5, 11.15, 0.14, 0.08, 9, '#c8efff', true);
              radialBox(angle, 0, 20.5, 10.35, 0.33, 0.42, 4.4, '#84949b').rotateX(-Math.PI / 4);
            }
            continue;
          }
          radialBox(angle, 0, 26, 0.55, 26 * segment + 0.08, 1.1, 0.18, '#354b5c', false, true);
          const window = radialBox(
            angle,
            0,
            26,
            2.35,
            26 * segment + 0.08,
            2.5,
            0.12,
            '#354b5c',
            false,
            true,
          );
          window.material = glass;
          if (!doorway)
            radialBox(
              angle,
              0,
              34,
              1.8,
              34 * segment + 0.1,
              3.6,
              0.25,
              i % 4 === 0 ? '#79858a' : '#5f7079',
              false,
              true,
            );
          // Sloping ceiling panels form the tube's arch, with ribs marking its curve.
          for (const side of [-1, 1]) {
            const roof = radialBox(
              angle,
              0,
              30 + side * 3,
              4.2,
              34 * segment + 0.1,
              0.18,
              2.35,
              '#46535b',
              false,
              true,
            );
            roof.rotateX((side * Math.PI) / 5);
          }
          radialBox(angle, 0, 30, 4.9, 34 * segment + 0.1, 0.2, 4.1, '#1b2c3a', false, true);
          if (i % 8 === 0) {
            for (const radius of [26.2, 33.8])
              if (!(doorway && radius > 30))
                radialBox(angle, 0, radius, 1.8, 0.18, 3.6, 0.22, '#607789');
            radialBox(angle, 0, 30, 4.75, 0.14, 0.06, 3.8, '#d0e9ec', true);
            radialBox(angle, 0, 30, 0.012, 0.06, 0.02, 8, '#566b7a');
          }
        }
        // Close the ends above the existing promenade openings.
        for (const side of [-1, 1]) {
          const a = side * galleryAngle;
          radialBox(a, 0, 22.5, 6, 0.26, 12, 7, '#485963', false, true);
          radialBox(a, 0, 30, 8.4, 0.26, 7.2, 8, '#485963', false, true);
          const direction = worldPoint(a, -side * 0.17, 30);
          sign(
            side === 1 ? '03   /   COMMONS' : '01   /   DOCKS',
            direction.x,
            5.45,
            direction.z,
            a - (side * Math.PI) / 2,
            '#ffcc8a',
            5,
          );
        }
        rooms.forEach((room) => {
          const a = room.angle;
          radialBox(a, 0, 36.8, -0.15, 6, 0.3, 7.2, '#65737a', false, false, 'deck');
          radialBox(a, 0, 51, -0.15, 22, 0.3, 22, '#65737a', false, false, 'deck');
          radialBox(a, 0, 36.8, 4.5, 6.2, 0.25, 7.2, '#46535b', false, true);
          radialBox(a, 0, 51, 5.8, 22.2, 0.3, 22.2, '#414e57', false, true);
          // Leave a wide doorway in each shared wall. The same rectangles build the walls
          // and block movement, so the openings you see are the openings you can walk through.
          for (const side of [-1, 1]) {
            radialBox(a, side * 3.1, 36.8, 2.2, 0.2, 4.4, 6.4, '#435b6c', false, true);
            radialBox(a, side * 7, 40, 2.9, 8, 5.8, 0.25, '#78868c', false, true);
            radialBox(a, side * 11, 51, 2.9, 0.25, 5.8, 22, '#64747d', false, true);
            radialBox(a, side * 2.9, 35, 2.1, 0.12, 4.2, 0.15, room.color, true);
            radialBox(a, side * 9.5, 51, 0.025, 0.05, 0.03, 20, room.color, true);
            for (const r of [44, 50, 57])
              radialBox(a, side * 10.8, r, 2.4, 0.12, 3.5, 0.5, '#61768a');
            radialBox(a, side * 10.78, 54, 1.35, 0.12, 1.1, 2.4, '#25323a');
            for (let slat = 0; slat < 7; slat++)
              radialBox(
                a,
                side * 10.68,
                54,
                0.92 + slat * 0.14,
                0.12,
                0.045,
                2.15,
                '#7a8587',
                false,
                false,
                'alloy',
              );
            radialBox(a, side * 8, 51, 5.42, 0.12, 0.14, 21, '#87918d', false, false, 'alloy');
            radialBox(a, side * 10.8, 51, 0.18, 0.16, 0.32, 21.8, '#35434c');
          }
          if (a === 0) {
            for (const y of [0.55, 5.25]) box(0, y, 62, 22, 1.1, 0.25, '#43515b', false, 0, true);
            box(0, 2.9, 62, 22, 3.6, 0.1, '#354b5c', false, 0, true).material = glass;
            for (let x = -10; x <= 10; x += 2.5) box(x, 2.9, 61.9, 0.12, 3.7, 0.22, '#293741');
          } else radialBox(a, 0, 62, 2.9, 22, 5.8, 0.25, '#78868c', false, true);
          radialBox(a, 0, 40, 5.1, 6, 1.4, 0.25, '#78868c', false, true);
          radialBox(a, 0, 35, 4.25, 6, 0.12, 0.15, room.color, true);
          for (const outward of [44, 51, 58])
            radialBox(a, 0, outward, 5.6, 12, 0.08, 0.3, '#c3e3ec', true);
          const lightPosition = worldPoint(a, 0, 51);
          const roomLight = new THREE.PointLight(
            a === 0 ? '#ffd5a4' : '#e5eeeb',
            a === 0 ? 52 : 32,
            18,
            2,
          );
          roomLight.position.set(lightPosition.x, 4.8, lightPosition.z);
          renderer.scene.add(roomLight);
          const entrance = worldPoint(a, 0, 34.3);
          sign(
            `${room.code} / ${room.name.toUpperCase()}`,
            entrance.x,
            3.6,
            entrance.z,
            a + Math.PI,
            room.color,
            5.4,
          );
          const back = worldPoint(a, 0, 61.7);
          sign(
            `WAYFARER / ${room.name.toUpperCase()}`,
            back.x,
            3.8,
            back.z,
            a + Math.PI,
            room.color,
            9,
          );
          const exit = worldPoint(a, 0, 40.2);
          sign(
            a === 0 ? 'CENTRAL CONCOURSE   ↑' : '← ORBITAL PROMENADE →',
            exit.x,
            4.8,
            exit.z,
            a,
            '#a9e8f3',
            5.5,
          );
        });
        const steel = '#34414b';
        const ivory = '#d9cdb9';
        const amber = '#ffbb71';
        const ice = '#96e3ff';
        const rounded = (
          x: number,
          y: number,
          z: number,
          w: number,
          h: number,
          d: number,
          color: string,
          radius: number,
          finish: Finish = 'alloy',
        ) => {
          const mesh = new THREE.Mesh(
            new RoundedBoxGeometry(w, h, d, 2, radius),
            material(color, false, finish),
          );
          mesh.position.set(x, y, z);
          mesh.castShadow = mesh.receiveShadow = true;
          renderer.scene.add(mesh);
          return mesh;
        };
        // Warm acoustic slats frame a recessed seating area opposite the bunk.
        for (const side of [-1, 1]) {
          box(side * 7, 2.8, 40.2, 7.65, 5.4, 0.26, steel);
          for (let i = 0; i < 28; i++)
            box(
              side * (3.45 + i * 0.26),
              2.85,
              40.4,
              0.15,
              5.25,
              0.18,
              '#ab7750',
              false,
              0,
              false,
              'alloy',
            );
          box(side * 7, 0.28, 40.53, 7.65, 0.055, 0.06, amber, true);
          for (const z of [43, 48, 53, 58]) {
            rounded(side * 10.72, 2.9, z, 0.26, 4.6, 4.8, ivory, 0.1);
            box(side * 10.56, 1.12, z, 0.05, 0.09, 4.75, steel);
            box(side * 10.55, 4.86, z, 0.06, 0.055, 3.8, amber, true);
          }
          box(side * 6, 5.18, 51, 7.5, 0.65, 20, steel);
          for (let i = 0; i < 15; i++) box(side * 6, 4.8, 41.7 + i * 1.32, 7.3, 0.14, 1.22, ivory);
          box(side * 2.33, 4.78, 51, 0.085, 0.12, 19.7, amber, true);
          // Flush utility cabinets and twin conduits run between pressure frames.
          for (let bay = 0; bay < 3; bay++) {
            const z = 35 + bay * 2;
            rounded(side * 2.92, 2.05, z, 0.22, 2.85, 1.84, '#89989e', 0.1);
            box(side * 2.79, 2.06, z, 0.05, 0.19, 1.76, steel);
            box(side * 2.75, 2.06, z, 0.04, 0.065, 0.52, ice, true);
            for (let i = 0; i < 6; i++)
              box(side * 2.79, 0.94 + i * 0.085, z, 0.045, 0.045, 1.42, steel);
          }
          for (const x of [1.86, 2.16]) {
            const pipe = new THREE.Mesh(
              new THREE.CylinderGeometry(0.105, 0.105, 6, 16),
              material('#b18a60', false, 'alloy'),
            );
            pipe.rotation.x = Math.PI / 2;
            pipe.position.set(side * x, 4.05, 37);
            renderer.scene.add(pipe);
          }
          box(side * 2.69, 0.26, 37, 0.09, 0.08, 6, ice, true);
          box(side * 1.55, 0.013, 37, 0.085, 0.02, 6, amber, true);
        }
        for (const z of [34, 36, 38, 40]) {
          for (const side of [-1, 1]) {
            box(side * 2.74, 1.73, z, 0.26, 3.46, 0.3, steel, false, 0, true);
            box(side * 2.37, 3.59, z, 0.32, 1.39, 0.32, steel).rotation.z = (side * Math.PI) / 4;
            box(side * 2.58, 2.18, z, 0.06, 1.6, 0.18, '#ccf5ff', true);
          }
          box(0, 4.12, z, 4.3, 0.38, 0.38, steel, false, 0, true);
          box(0, 3.91, z, 3.3, 0.045, 0.18, '#ccf5ff', true);
        }
        for (let i = 0; i < 15; i++)
          box(0, 0.009, 34.2 + i * 0.4, 2.8, 0.014, 0.365, steel, false, 0, false, 'alloy');
        box(-6, 0.017, 46.5, 6.5, 0.03, 5.8, '#935632', false, 0, false, 'fabric');
        for (const x of [-9, -3]) box(x, 0.035, 46.5, 0.06, 0.01, 5.7, ivory);
        rounded(-6, 2.68, 40.64, 5.3, 2.6, 0.21, steel, 0.1);
        box(-6, 2.68, 40.76, 5.06, 2.36, 0.04, ice, false, 0, false, 'display');
        sign('04    /    RESIDENTIAL', 6.8, 2.8, 40.6, 0, '#ffce91', 5);
        // A single shadow-casting fixture covers the cabin. Smaller lamps only add local light.
        const pendant = new THREE.SpotLight('#ffdfba', 185, 18, 1.15, 0.65);
        pendant.position.set(-5, 4.6, 47);
        pendant.target.position.set(-4, 0, 47);
        pendant.castShadow = true;
        pendant.shadow.mapSize.set(1024, 1024);
        pendant.shadow.normalBias = 0.025;
        renderer.scene.add(pendant, pendant.target);
        const lamp = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 0.85, 0.24, 48),
          material(amber, true),
        );
        lamp.position.copy(pendant.position);
        renderer.scene.add(lamp);
        const passageLight = new THREE.PointLight('#a2deff', 22, 7);
        passageLight.position.set(0, 3.6, 37);
        const skylight = new THREE.PointLight('#bce6ff', 160, 21);
        skylight.position.set(0, 7, 24);
        renderer.scene.add(passageLight, skylight);
        // Fade out the edges of contact shadows so furniture still feels grounded
        // outside the pendant's shadow map. The shuttle uses the same falloff for its engines.
        const pixels = new Uint8Array(64 * 64 * 4).fill(255);
        for (let i = 0; i < 64 * 64; i++) {
          const distance = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32;
          pixels[i * 4 + 3] = Math.round(255 * Math.max(0, 1 - distance * distance) ** 2);
        }
        const falloff = new THREE.DataTexture(pixels, 64, 64);
        falloff.magFilter = THREE.LinearFilter;
        falloff.needsUpdate = true;
        textures.push(falloff);
        const contact = new THREE.MeshBasicMaterial({
          map: falloff,
          color: '#080f14',
          opacity: 0.78,
          transparent: true,
          depthWrite: false,
        });
        furniture.forEach((item) => {
          const shade = new THREE.Mesh(
            new THREE.PlaneGeometry(item.width * 1.85 + 0.6, item.depth * 1.85 + 0.6),
            contact,
          );
          shade.rotation.set(-Math.PI / 2, item.angle, 0, 'YXZ');
          shade.position.set(item.x, 0.045, item.z);
          renderer.scene.add(shade);
          const a = item.angle;
          const center = localPoint(a, item.x, item.z);
          const prop = (
            side: number,
            outward: number,
            y: number,
            w: number,
            h: number,
            d: number,
            color: string,
            glow = false,
            finish: Finish = 'alloy',
          ) =>
            radialBox(
              a,
              center.side + side,
              center.outward + outward,
              y,
              w,
              h,
              d,
              color,
              glow,
              false,
              finish,
            );
          if (item.kind === 'bench' || item.kind === 'sofa') {
            const sofa = item.kind === 'sofa';
            const upholstery = sofa ? '#b5653d' : '#3a6169';
            const { x, z, width, depth } = item;
            box(x, 0.19, z, width - 0.4, 0.38, depth - 0.4, steel, false, 0, true);
            rounded(x, 0.46, z, width, 0.22, depth, ivory, 0.11);
            for (const side of [-1, 1]) {
              rounded(
                x + (side * width) / 4,
                0.67,
                z,
                width / 2 - 0.05,
                0.24,
                depth - 0.14,
                upholstery,
                0.11,
                'fabric',
              );
              if (sofa)
                rounded(
                  x + (side * width) / 4,
                  1.04,
                  z - 0.67,
                  width / 2 - 0.06,
                  0.99,
                  0.39,
                  upholstery,
                  0.19,
                  'fabric',
                ).rotation.x = -0.14;
            }
            prop(0, depth / 2 - 0.18, 0.25, width - 0.5, 0.04, 0.06, amber, true);
          } else if (item.kind === 'coffee') {
            prop(0, 0, 0.26, 2.45, 0.5, 0.88, steel);
            rounded(item.x, 0.55, item.z, 3, 0.12, 1.4, '#c6a480', 0.06);
            prop(-0.6, 0, 0.64, 0.75, 0.06, 0.49, steel).rotation.y = 0.24;
            const cup = new THREE.Mesh(
              new THREE.CylinderGeometry(0.095, 0.08, 0.2, 24),
              material(ivory, false),
            );
            cup.position.set(-5.25, 0.71, 48);
            renderer.scene.add(cup);
          } else if (item.kind === 'planter') {
            const { x, z, width, depth } = item;
            rounded(x, 0.45, z, width, 0.9, depth, ivory, 0.13);
            prop(0, 0, 0.9, width - 0.16, 0.035, depth - 0.16, '#2b241e');
            // Fan the leaves out from one root, with the tallest growth in the middle.
            for (let i = 0; i < 23; i++) {
              const angle = i * 2.4;
              const spread = i / 23;
              const leaf = new THREE.Mesh(
                new THREE.SphereGeometry(1, 9, 8),
                material(i % 2 ? '#508465' : '#81994a', false, 'fabric'),
              );
              leaf.scale.set(0.13, 0.8 - spread * 0.32, 0.035);
              leaf.rotation.set(0, angle, spread * 1.15, 'YXZ');
              leaf.position.set(x, 0.86, z);
              leaf.translateY(leaf.scale.y);
              renderer.scene.add(leaf);
            }
          } else if (item.kind === 'ship') {
            // A parked shuttle sits inside its collision footprint, leaving a path around it.
            box(item.x, 1.4, item.z, 3, 2, 8, '#aebdc8', false, a, true);
            prop(0, 0, 1.2, 7.8, 0.35, 4, '#607e98');
            prop(0, -1, 2.5, 2.2, 0.7, 3, '#4b98b4');
            for (const side of [-1, 1]) {
              prop(side * 1.8, 2.8, 1.5, 1, 1, 2, '#526a80');
              prop(side * 1.8, 3.85, 1.5, 0.7, 0.7, 0.1, '#6ee3fa', true);
              prop(side * 2.5, 0, 0.4, 0.25, 0.8, 3, '#354559');
            }
          } else {
            box(
              item.x,
              item.height / 2,
              item.z,
              item.width,
              item.height,
              item.depth,
              item.kind === 'bed' ? '#443e39' : '#496071',
              false,
              a,
              true,
              item.kind === 'bed' || item.kind === 'seat' ? 'fabric' : 'alloy',
            );
            if (item.kind === 'desk') {
              prop(0, 0.72, 1.85, 0.14, 1.5, 0.14, steel);
              prop(0, 0.63, 2.14, 2.85, 1.45, 0.15, steel);
              prop(0, 0.54, 2.14, 2.72, 1.32, 0.04, ice, false, 'display');
              for (const side of [-1, 1])
                prop(side * 2.15, -0.91, 0.54, 0.035, 0.91, 0.035, amber, true);
            }
            if (item.kind === 'bed') {
              rounded(item.x, 0.8, item.z, 2.88, 0.36, 4.85, ivory, 0.16, 'fabric');
              rounded(item.x, 1.15, item.z + 2.35, 3, 2.25, 0.32, steel, 0.15);
              prop(0, 2.16, 2, 2.65, 0.055, 0.08, amber, true);
              rounded(6, 1, 52.3, 2.91, 0.19, 3.4, '#4d747a', 0.09, 'fabric');
              for (const x of [5.35, 6.65])
                rounded(x, 1.09, 54.55, 1.23, 0.32, 0.88, ivory, 0.16, 'fabric');
            }
            if (['desk', 'console', 'navigation'].includes(item.kind)) {
              prop(0, 0, item.height + 0.05, item.width * 0.9, 0.1, item.depth * 0.85, '#263741');
              prop(
                0,
                0,
                item.height + 0.11,
                item.width * 0.72,
                0.025,
                item.depth * 0.6,
                '#b7d8dc',
                false,
                'display',
              );
              if (item.kind === 'console')
                for (const side of [-3, 0, 3]) {
                  const housing = prop(side, 0.55, 1.9, 2.4, 1.2, 0.22, '#283942');
                  housing.rotateX(-0.3);
                  const screen = prop(
                    side,
                    0.41,
                    1.9,
                    2.15,
                    0.95,
                    0.025,
                    '#b7d8dc',
                    false,
                    'display',
                  );
                  screen.rotateX(-0.3);
                }
            }
            if (item.kind === 'table' || item.kind === 'seat') {
              prop(
                0,
                0,
                item.height + 0.03,
                item.width * 0.95,
                0.08,
                item.depth * 0.95,
                item.kind === 'seat' ? '#87978b' : '#a49e89',
                false,
                item.kind === 'seat' ? 'fabric' : 'alloy',
              );
            }
            if (item.kind === 'locker') {
              for (const offset of [-0.65, 0.65])
                prop(offset, -1.51, 1.3, 0.045, 2.35, 0.025, '#283942');
              prop(0.35, -1.54, 1.4, 0.08, 0.45, 0.08, '#b6bdb8');
            }
            if (item.kind === 'supplies') prop(0, -2.02, 1.25, 1.5, 1, 0.04, '#a6d59a', true);
            if (item.kind === 'locker')
              for (const offset of [-0.8, 0, 0.8])
                prop(-0.77, offset, 1.7, 0.04, 0.4, 0.12, '#9be7e3', true);
          }
        });
        const boarding = worldPoint(-Math.PI / 2, 6.8, 50);
        box(boarding.x, 0.7, boarding.z, 0.5, 1.4, 0.5, '#4d6c80');
        box(boarding.x, 1.5, boarding.z, 0.8, 0.25, 0.8, '#7bdddc', true);

        const stars = new Float32Array(1800);
        for (let i = 0; i < stars.length; i += 3) {
          const angle = i * 2.39996;
          const y = Math.sin(i * 12.9898) * 140;
          stars[i] = Math.sin(angle) * 180;
          stars[i + 1] = y;
          stars[i + 2] = Math.cos(angle) * 180;
        }
        const starGeometry = new THREE.BufferGeometry();
        starGeometry.setAttribute('position', new THREE.BufferAttribute(stars, 3));
        renderer.scene.add(
          new THREE.Points(
            starGeometry,
            new THREE.PointsMaterial({ color: '#c6e1ff', size: 0.35, fog: false }),
          ),
        );
        const planet = createPlanet(new THREE.Vector3(-43, 44, -110), 54, '#175598', '#53b9c6', 0);
        renderer.scene.add(planet.object);
        const shuttle = createShip((color, size, opacity = 1) => {
          const sprite = new THREE.Sprite(
            new THREE.SpriteMaterial({
              color,
              map: falloff,
              opacity,
              transparent: true,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            }),
          );
          sprite.scale.setScalar(size);
          return sprite;
        });
        shuttle.setSelection({ shipId: 'atlas', paintId: 'ivory' });
        shuttle.object.scale.setScalar(0.36);
        shuttle.object.position.set(0, 4.2, 12);
        shuttle.object.rotation.y = -Math.PI / 2;
        const transit = new THREE.Group();
        transit.rotation.y = -1.15;
        transit.add(shuttle.object);
        renderer.scene.add(transit);
        // The spindle sits in the vacuum between the observation decks.
        const spindle = new THREE.Group();
        renderer.scene.add(spindle);
        for (const y of [-13, -7, -1, 5, 11]) {
          const collar = new THREE.Mesh(
            new THREE.CylinderGeometry(4.8, 3.4, 5.9, 48),
            material('#496074', false, 'alloy'),
          );
          collar.position.y = y;
          spindle.add(collar);
          ring(4.73, 0.07, y + 2.7, ice);
          for (let i = 0; i < 16; i++) {
            const p = worldPoint((i * Math.PI) / 8, 0, 4.48);
            const fin = new THREE.Mesh(
              new THREE.BoxGeometry(0.38, 4.8, 0.76),
              material('#a2acaa', false, 'alloy'),
            );
            fin.position.set(p.x, y, p.z);
            fin.rotation.y = (i * Math.PI) / 8;
            spindle.add(fin);
          }
        }
        // Build each static section once. Grouping by finish and sector keeps the
        // hundreds of panel details cheap to draw and lets offscreen sections drop out.
        const blockers = new Set(cameraBlockers);
        cameraBlockers.length = 0;
        const batches = new Map<string, typeof panels>();
        for (const panel of panels) {
          const { x, z } = panel.position;
          const sector = Math.floor((Math.atan2(x, z) * 4) / Math.PI);
          const key = [
            panel.material.uuid,
            sector,
            Math.hypot(x, z) > 39,
            blockers.has(panel),
          ].join('/');
          const batch = batches.get(key) ?? [];
          panel.updateMatrix();
          panel.geometry.applyMatrix4(panel.matrix);
          batch.push(panel);
          batches.set(key, batch);
        }
        for (const batch of batches.values()) {
          const geometry = mergeGeometries(batch.map((panel) => panel.geometry));
          const mesh = new THREE.Mesh(geometry, batch[0].material);
          mesh.receiveShadow = true;
          mesh.castShadow = blockers.has(batch[0]);
          if (mesh.castShadow) cameraBlockers.push(mesh);
          renderer.scene.add(mesh);
          batch.forEach((panel) => panel.geometry.dispose());
        }
        panels.length = 0;
        batches.clear();
        blockers.clear();
        const person = (x: number, z: number, appearance: CharacterAppearance) => {
          const model = createCrewMember(appearance);
          const shadow = new THREE.Mesh(
            new THREE.PlaneGeometry(1.55, 1.55),
            new THREE.MeshBasicMaterial({
              map: falloff,
              color: '#07111c',
              transparent: true,
              opacity: 0.7,
              depthWrite: false,
            }),
          );
          shadow.rotation.x = -Math.PI / 2;
          shadow.position.y = 0.018;

          model.group.add(shadow);
          // Characters own their fabric/skin textures as well as their meshes.
          // Remove them before the scene cleanup so each resource is freed once.
          disposeCharacters.push(() => {
            model.group.removeFromParent();
            model.dispose();
            shadow.geometry.dispose();
            shadow.material.dispose();
          });
          model.group.position.set(x, 0, z);
          renderer.scene.add(model.group);
          return model;
        };
        const player = person(stationSpawn.x, stationSpawn.z, character);
        player.group.rotation.y = Math.PI;
        const models = crew.map((npc, index) => {
          const model = person(npc.x, npc.z, {
            skin: skinTones[index % skinTones.length].id,
            hair: hairColors[index % hairColors.length].id,
            hairstyle: hairStyles[(index * 2) % hairStyles.length].id,
            suit: suitColors[index % suitColors.length].id,
          });
          // Crew stay focused on their workstation, companion, or the view.
          // Offset their idle poses so the whole station doesn't breathe in sync.
          model.group.rotation.y = npc.heading;
          for (let frame = 0; frame < index * 7; frame++) model.animate(0.05, 0);
          return model;
        });
        crew.forEach((npc) =>
          sign(npc.name, npc.x, 2.65, npc.z, Math.atan2(-npc.x, -npc.z), '#d0e2ea', 2.6),
        );
        const marker = new THREE.Mesh(
          new THREE.RingGeometry(0.5, 0.56, 32),
          new THREE.MeshBasicMaterial({ color: '#bdeef3', side: THREE.DoubleSide }),
        );
        marker.rotation.x = -Math.PI / 2;
        marker.position.y = 0.035;
        marker.visible = false;
        renderer.scene.add(marker);
        let nearest: StationInteraction | undefined;
        interact = () => {
          if (store.getSnapshot().paused || !nearest) return;
          if (nearest.board) onBoard();
          else store.update({ dialogue: nearest.dialogue });
        };
        let yaw = Math.PI;
        let pitch = 0.035;
        let movementYaw = yaw;
        let lastForward = 0;
        let lastSide = 0;
        let followDelay = 0;
        const options = { signal: events.signal };
        let drag: { id: number; x: number; y: number } | undefined;
        const captured = () => document.pointerLockElement === canvas;
        const unavailable = () => {
          if (!events.signal.aborted && controls.mode === 'mouse')
            store.update({ captureFailed: true });
        };
        // Browsers require a click or key press for pointer lock. Some return
        // a promise and others report denial only through pointerlockerror.
        capture = () => {
          if (controls.mode !== 'mouse' || captured() || store.getSnapshot().paused) return;
          if (!canvas.requestPointerLock) return unavailable();
          try {
            canvas.requestPointerLock()?.catch(unavailable);
          } catch {
            unavailable();
          }
        };
        releaseMouse = () => {
          drag = undefined;
          if (captured()) document.exitPointerLock();
        };
        document.addEventListener('pointerlockerror', unavailable, options);
        document.addEventListener(
          'pointerlockchange',
          () => {
            if (captured()) {
              if (store.getSnapshot().paused || controls.mode !== 'mouse') return releaseMouse();
              store.update({ captured: true, captureFailed: false });
            } else if (store.getSnapshot().captured) {
              // Escape can be swallowed by the browser when it unlocks the mouse.
              store.update({ captured: false });
              pause(true);
            }
          },
          options,
        );
        const center = () => {
          yaw = player.group.rotation.y;
          pitch = 0.035;
          followDelay = 0;
        };
        turn = (x, y) => {
          if (store.getSnapshot().paused) return;
          yaw -= x * 0.006 * controls.sensitivity;
          pitch = THREE.MathUtils.clamp(
            pitch + y * 0.004 * controls.sensitivity * (controls.inverted ? -1 : 1),
            -0.38,
            0.85,
          );
          // Dragging lets laptop players glance around while continuing along
          // the same path. Arrow keys and captured mouse movement steer directly.
          if (!drag || controls.mode === 'mouse') movementYaw = yaw;
          followDelay = 0.85;
        };
        canvas.addEventListener(
          'pointerdown',
          (event) => {
            if (store.getSnapshot().paused) return;
            if (event.button === 1) {
              event.preventDefault();
              center();
              return;
            }
            if (captured() || event.button !== 0) return;
            if (
              controls.mode === 'mouse' &&
              event.pointerType === 'mouse' &&
              !store.getSnapshot().captureFailed
            ) {
              capture();
              return;
            }
            drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
            canvas.setPointerCapture(event.pointerId);
          },
          options,
        );
        canvas.addEventListener(
          'mousemove',
          (event) => {
            if (captured()) turn(event.movementX, event.movementY);
          },
          options,
        );
        canvas.addEventListener(
          'pointermove',
          (event) => {
            if (captured()) return;
            if (!drag || event.pointerId !== drag.id) return;
            turn(event.clientX - drag.x, event.clientY - drag.y);
            drag.x = event.clientX;
            drag.y = event.clientY;
          },
          options,
        );
        for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
          canvas.addEventListener(
            name,
            () => {
              drag = undefined;
            },
            options,
          );
        canvas.addEventListener('contextmenu', (event) => event.preventDefault(), options);
        // Some keyboards send keydown when Caps Lock turns on and keyup when
        // it turns off. Other keys also tell us if it changed outside the game.
        const syncCapsLock = (event: KeyboardEvent) => {
          if (controls.bindings.run !== 'CapsLock') return;
          const running = event.getModifierState?.('CapsLock');
          if (running != null && running !== store.getSnapshot().running) store.update({ running });
        };
        window.addEventListener(
          'keydown',
          (event) => {
            syncCapsLock(event);
            if (event.defaultPrevented || event.metaKey || event.altKey || event.ctrlKey) return;
            const code = stationKey(event.code);
            const action = actions.find((name) => controls.bindings[name] === code);
            const target = event.target as HTMLElement | null;
            if (
              event.code !== 'Escape' &&
              target?.closest?.('input, select, textarea, [contenteditable]')
            )
              return;
            if (event.code === 'Escape' || action === 'pause') {
              event.preventDefault();
              if (!event.repeat) pause(!store.getSnapshot().paused);
              return;
            }
            if (!action || store.getSnapshot().paused) return;
            if (action === 'run' && code === 'CapsLock') return;
            if (target?.closest?.('button') && (code === 'Space' || code === 'Enter')) return;
            event.preventDefault();
            if (event.repeat) return;
            const state = store.getSnapshot();
            switch (action) {
              case 'interact':
                interact();
                break;
              case 'center':
                center();
                break;
              case 'autoRun':
                store.update({ autoRun: !state.autoRun });
                break;
              case 'run':
                store.update({ running: !state.running });
                break;
              case 'map':
                store.update({ mapVisible: !state.mapVisible });
                break;
              default:
                press(code);
            }
          },
          options,
        );
        window.addEventListener(
          'keyup',
          (event) => {
            syncCapsLock(event);
            keys.delete(stationKey(event.code));
          },
          options,
        );
        window.addEventListener(
          'blur',
          () => {
            drag = undefined;
            pause(true);
          },
          options,
        );
        document.addEventListener(
          'visibilitychange',
          () => {
            if (document.hidden) pause(true);
          },
          options,
        );
        window.addEventListener('resize', renderer.resize, options);
        canvas.addEventListener(
          'webglcontextlost',
          (event) => {
            event.preventDefault();
            pause(true);
            store.update({ error: 'Graphics interrupted. Reload to return to the station.' });
          },
          options,
        );
        // A saved mouse preference can take effect immediately after registration.
        // Wait until the mount settles so a Strict Mode remount cannot capture twice.
        if (controls.mode === 'mouse' && window.navigator?.userActivation?.isActive) {
          queueMicrotask(() => {
            if (!events.signal.aborted) capture();
          });
        }
        renderer.scene.updateMatrixWorld(true);
        const held = (action: StationAction) => keys.has(controls.bindings[action]);
        let pace = 0;
        let previous = 0;
        let publishElapsed = 0;
        const lookAt = new THREE.Vector3();
        const desiredCamera = new THREE.Vector3();
        const cameraDirection = new THREE.Vector3();
        const ray = new THREE.Raycaster();
        renderer.setAnimationLoop((time) => {
          const dt = previous ? Math.min((time - previous) / 1000, 0.05) : 0;
          previous = time;
          if (!store.getSnapshot().paused) {
            const horizontal = Number(held('turnRight')) - Number(held('turnLeft'));
            const vertical = Number(held('down')) - Number(held('up'));
            if (horizontal || vertical) turn(horizontal * dt * 290, vertical * dt * 260);
            followDelay = Math.max(0, followDelay - dt);
            const { autoRun, running } = store.getSnapshot();
            const forward = Number(held('forward') || autoRun) - Number(held('back'));
            const side = Number(held('right')) - Number(held('left'));
            // Keep a held direction fixed while the follow camera swings round.
            // Recomputing it from the camera every frame makes strafing go in circles.
            if (forward !== lastForward || side !== lastSide || controls.mode === 'mouse')
              movementYaw = yaw;
            lastForward = forward;
            lastSide = side;
            const length = Math.hypot(forward, side) || 1;
            const x = (Math.sin(movementYaw) * forward - Math.cos(movementYaw) * side) / length;
            const z = (Math.cos(movementYaw) * forward + Math.sin(movementYaw) * side) / length;
            // Ease up to speed on the first few steps. Release stops movement
            // immediately so the player can still line up with a nearby terminal.
            const targetPace =
              autoRun || running || held('sprint') ? characterSpeeds.run : characterSpeeds.walk;
            pace = forward || side ? THREE.MathUtils.damp(pace, targetPace, 11, dt) : 0;
            const distance = dt * pace;
            const position = player.group.position;
            const previousX = position.x;
            const previousZ = position.z;
            const clear = (px: number, pz: number) =>
              canStand(px, pz) && !crew.some((npc) => Math.hypot(px - npc.x, pz - npc.z) < 0.8);
            // Resolve each axis separately so walking into a wall slides along it.
            // Small steps also prevent running through narrow objects after a slow frame.
            const steps = Math.max(1, Math.ceil(distance / 0.12));
            for (let i = 0; i < steps; i++) {
              if (clear(position.x + (x * distance) / steps, position.z)) {
                position.x += (x * distance) / steps;
              }
              if (clear(position.x, position.z + (z * distance) / steps)) {
                position.z += (z * distance) / steps;
              }
            }
            if (forward || side) {
              const target = Math.atan2(x, z);
              player.group.rotation.y +=
                Math.atan2(
                  Math.sin(target - player.group.rotation.y),
                  Math.cos(target - player.group.rotation.y),
                ) * Math.min(1, dt * 12);
            }
            const traveled = Math.hypot(position.x - previousX, position.z - previousZ);
            if (controls.mode === 'follow' && traveled > 0 && !drag && followDelay === 0) {
              const difference = player.group.rotation.y - yaw;
              yaw +=
                Math.atan2(Math.sin(difference), Math.cos(difference)) * (1 - Math.exp(-4 * dt));
              pitch = THREE.MathUtils.damp(pitch, 0.035, 3, dt);
            }
            transit.rotation.y += dt * 0.18;
            shuttle.update(dt, time, 0.55, false);
            spindle.rotation.y += dt * 0.065;
            planet.update(dt);
            player.animate(dt, dt > 0 ? traveled / dt : 0);
            models.forEach((model) => model.animate(dt, 0));
          }
          const position = player.group.position;
          const nextInteraction = interactionAt(position.x, position.z);
          if (nearest?.id !== nextInteraction?.id) store.update({ dialogue: '' });
          nearest = nextInteraction;
          marker.visible = nearest != null;
          if (nearest) marker.position.set(nearest.x, 0.035, nearest.z);
          publishElapsed += dt;
          if (publishElapsed > 0.1 || !store.getSnapshot().ready) {
            publishElapsed = 0;
            store.update({
              room: roomAt(position.x, position.z).name,
              nearby: nearest?.label ?? '',
              canBoard: nearest?.board ?? false,
              x: position.x,
              z: position.z,
              heading: yaw,
            });
          }
          lookAt.set(position.x, 1.36, position.z);
          desiredCamera.set(
            position.x - Math.sin(yaw) * Math.cos(pitch) * 4.15,
            1.36 + Math.sin(pitch) * 4.15,
            position.z - Math.cos(yaw) * Math.cos(pitch) * 4.15,
          );
          // Pull the camera in before it reaches a wall, ceiling, or furnishing.
          // The extra clearance keeps the near plane from peeking outside the station.
          cameraDirection.subVectors(desiredCamera, lookAt).normalize();
          ray.set(lookAt, cameraDirection);
          ray.far = 4.45;
          const hit = ray.intersectObjects(cameraBlockers, false)[0];
          if (hit && hit.distance < ray.far)
            desiredCamera
              .copy(lookAt)
              .addScaledVector(cameraDirection, Math.max(0.25, hit.distance - 0.3));
          renderer.camera.position.copy(desiredCamera);
          renderer.camera.lookAt(lookAt);
          player.group.visible = renderer.camera.position.distanceTo(lookAt) > 0.65;
          renderer.render();
          store.update({ ready: true });
        });
      } catch (error) {
        cleanup();
        store.update({
          ready: true,
          error: `Unable to open the station. WebGL 2 is required. ${String(error)}`,
        });
      }
      return cleanup;
    },
  };
}
