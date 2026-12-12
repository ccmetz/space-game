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
import { shipTypes, paints, type ShipSelection } from '../ships/catalog.ts';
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
    description: 'Flight deck · Your ship is at A01',
    code: '01',
    width: 44,
    depth: 34,
    height: 12,
  },
  {
    name: 'Control room',
    angle: Math.PI,
    color: '#77d7ec',
    description: 'Navigation · Station operations',
    code: '02',
    width: 14,
    depth: 11,
    height: 4.8,
  },
  {
    name: 'Commons',
    angle: Math.PI / 2,
    color: '#9ac7a2',
    description: 'Mess hall · Meet the crew',
    code: '03',
    width: 16,
    depth: 14,
    height: 5,
  },
  {
    name: 'Your quarters',
    angle: 0,
    color: '#bba4e4',
    description: 'Private cabin · A place to call home',
    code: '04',
    width: 12,
    depth: 14,
    height: 4.6,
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
export const stationSpawn = { x: 0, z: 49.5 };
export const roomEntrance = 40;

// A01 always belongs to the player. Keep the two service lanes open between
// the central pad and the visiting ships, even with the widest wings fitted.
export const berths = [
  { id: 'A01', side: 0, outward: 52, visitor: null },
  { id: 'A02', side: -14, outward: 49, visitor: { shipId: 'atlas', paintId: 'cobalt' } },
  { id: 'A03', side: 14, outward: 49, visitor: { shipId: 'arrow', paintId: 'crimson' } },
  { id: 'A04', side: -14, outward: 65, visitor: { shipId: 'pathfinder', paintId: 'graphite' } },
  { id: 'A05', side: 14, outward: 65, visitor: { shipId: 'atlas', paintId: 'ivory' } },
] as const;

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
  berth?: (typeof berths)[number];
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
  berth?: (typeof berths)[number],
) {
  const angle = rooms[roomIndex].angle;
  furniture.push({ ...worldPoint(angle, side, outward), width, depth, height, kind, angle, berth });
}
furnish(3, 4.2, 46, 1.9, 2.7, 0.45, 'bed'); // Bed
furnish(3, -3.85, 51.8, 3.3, 1.2, 0.85, 'desk'); // Cabin desk
furnish(3, 4.95, 42.4, 1.15, 2.4, 2.4, 'locker'); // Locker
furnish(2, 0, 48.5, 5.4, 1.65, 0.8, 'table'); // Mess table
furnish(2, -6.65, 46, 1.6, 3, 2.2, 'supplies'); // Supplies
furnish(1, 0, 49.4, 10, 1.65, 1.05, 'console'); // Control consoles
furnish(1, 3.95, 44.7, 2.8, 2.8, 0.95, 'navigation'); // Navigation display
for (const berth of berths) furnish(0, berth.side, berth.outward, 10.6, 10, 2, 'ship', berth); // Parked ship
furnish(0, 6.8, 50, 0.8, 0.6, 1.4, 'terminal');
for (const side of [-1, 1]) {
  furnish(0, side * 4.8, 66, 2.8, 2, 1.5, 'cargo');
  furnish(0, side * 4.8, 68.2, 2.8, 2, 0.75, 'cargo');
  furnish(2, side * 5.5, 52.85, 2.8, 1.2, 0.55, 'banquette');
  furnish(2, side * 3.15, 52.85, 1.3, 1.2, 0.75, 'planter');
  furnish(3, side * 8, 27, 4, 1.4, 0.55, 'bench');
  furnish(3, side * 5, 27, 1.6, 1.4, 0.85, 'planter');
}
for (const side of [-1.85, 0, 1.85])
  for (const outward of [47, 50]) furnish(2, side, outward, 0.83, 0.7, 0.47, 'seat');
furnish(3, -3.55, 43, 3, 1.25, 0.52, 'sofa');
furnish(3, -3.55, 45.2, 2.35, 1.1, 0.45, 'coffee');
furnish(3, -5.25, 44.6, 0.8, 0.8, 0.85, 'planter');

function insideRoom(room: (typeof rooms)[number], side: number, outward: number) {
  return (
    Math.abs(side) <= room.width / 2 &&
    outward >= roomEntrance &&
    outward <= roomEntrance + room.depth
  );
}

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
      (Math.abs(side) <= 3 && outward >= 32 && outward <= roomEntrance + 0.2) ||
      insideRoom(room, side, outward)
    );
  });
}
export function roomAt(x: number, z: number) {
  if (inGallery(x, z) && Math.hypot(x, z) >= galleryRadius) return concourse;
  if (Math.abs(x) <= 3 && z >= 34 && z < roomEntrance) return residential;
  return (
    rooms.find((room) => {
      const { side, outward } = localPoint(room.angle, x, z);
      return insideRoom(room, side, outward);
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
    line: 'Your ship is on the center pad, A01. Follow the blue lights to the boarding terminal on the left.',
  },
  {
    name: 'Ivo · Navigator',
    heading: Math.PI,
    ...worldPoint(rooms[1].angle, -3.5, 46.8),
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
    ...worldPoint(rooms[2].angle, -4, 51.3),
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
    ...worldPoint(rooms[1].angle, 1, 47.75),
    heading: Math.PI,
    line: 'Air, water, power. Keep those three happy and a station starts to feel like a town.',
  },
  {
    name: 'Jules · Botanist',
    ...worldPoint(rooms[2].angle, -4, 48.5),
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
    ...worldPoint(0, 2.5, 46),
    dialogue:
      'You take a moment to rest. Your cabin is quiet, and the hum of the station feels like home.',
  },
  {
    id: 'desk',
    label: 'Read your welcome message',
    ...worldPoint(0, -3.85, 50.5),
    dialogue:
      'CREW SERVICES: Cabin 04 is yours. Explore the habitat ring, meet the crew, and report to Dock 01 when you’re ready to depart.',
  },
  {
    id: 'navigation',
    label: 'Inspect the star chart',
    ...worldPoint(Math.PI, 1.7, 44.7),
    dialogue:
      'NAVIGATION: Pelagos and the surrounding worlds await. Your ship’s navigation system can plot a jump after departure.',
  },
  {
    id: 'supplies',
    label: 'Use the refreshment dispenser',
    ...worldPoint(Math.PI / 2, -6.5, 43.6),
    dialogue: 'The dispenser serves a warm drink. A small comfort, a long way from home.',
  },
  {
    id: 'shuttle',
    label: 'Board your ship · A01',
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

export function createStation(
  onBoard: () => void = () => {},
  getShip: () => ShipSelection = () => ({ shipId: shipTypes[0].id, paintId: paints[0].id }),
) {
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
        const playerShip = getShip();
        const shipName = (selection: ShipSelection) =>
          shipTypes.find((type) => type.id === selection.shipId)!.name;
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
        const steel = '#34414b';
        const ivory = '#d9cdb9';
        const amber = '#ffbb71';
        const ice = '#96e3ff';
        rooms.forEach((room) => {
          const { angle: a, width, depth, height } = room;
          const half = width / 2;
          const mid = roomEntrance + depth / 2;
          const end = roomEntrance + depth;
          const hangar = room === rooms[0];
          const cabin = room === rooms[3];
          const commons = room === rooms[2];
          const lamp = commons ? '#ffd79f' : cabin ? '#ffe3c4' : '#c3e3ec';
          radialBox(a, 0, 36.8, -0.15, 6, 0.3, 7.2, '#65737a', false, false, 'deck');
          radialBox(
            a,
            0,
            mid,
            -0.15,
            width,
            0.3,
            depth,
            hangar ? '#414d56' : commons ? '#766656' : '#65737a',
            false,
            false,
            'deck',
          );
          radialBox(a, 0, 36.8, 4.5, 6.2, 0.25, 7.2, '#46535b', false, true);
          radialBox(
            a,
            0,
            mid,
            height,
            width + 0.2,
            0.3,
            depth + 0.2,
            hangar ? '#202b34' : '#414e57',
            false,
            true,
          );
          // Leave a wide doorway in each shared wall. The same rectangles build the walls
          // and block movement, so the openings you see are the openings you can walk through.
          for (const side of [-1, 1]) {
            radialBox(a, side * 3.1, 36.8, 2.2, 0.2, 4.4, 6.4, '#435b6c', false, true);
            radialBox(
              a,
              (side * (half + 3)) / 2,
              roomEntrance,
              height / 2,
              half - 3,
              height,
              0.25,
              '#78868c',
              false,
              true,
            );
            radialBox(
              a,
              side * half,
              mid,
              height / 2,
              0.25,
              height,
              depth,
              hangar ? '#384753' : '#64747d',
              false,
              true,
            );
            radialBox(a, side * 2.9, 35, 2.1, 0.12, 4.2, 0.15, room.color, true);
            radialBox(a, side * (half - 0.2), mid, 0.18, 0.16, 0.32, depth - 0.2, steel);
            for (let r = 42; r < end; r += hangar ? 5 : 3) {
              radialBox(a, side * (half - 0.21), r, height / 2, 0.24, height, 0.35, steel);
              radialBox(a, side * (half - 0.35), r, 2.4, 0.06, 1.7, 0.15, room.color, true);
            }
            radialBox(a, side * (half - 0.25), mid, height - 0.85, 0.2, 0.24, depth, steel);
            radialBox(a, side * (half - 0.36), mid, height - 0.92, 0.04, 0.055, depth, lamp, true);
            if (!cabin) {
              radialBox(a, side * 2.6, mid, 0.012, 0.05, 0.018, depth - 0.8, room.color);
              radialBox(a, side * half * 0.62, mid, height - 0.3, 0.3, 0.2, depth, steel);
              radialBox(
                a,
                side * half * 0.62,
                mid,
                height - 0.42,
                0.15,
                0.05,
                depth - 0.7,
                lamp,
                true,
              );
            }
          }
          // Observation glass fills the upper wall. A solid sill and header
          // hide the floor and roof edges from the other side of the ring.
          const sill = hangar ? 0.65 : 1.05;
          const lintel = hangar ? 2.5 : 1;
          radialBox(a, 0, end, sill / 2, width, sill, 0.3, steel, false, true);
          radialBox(a, 0, end, height - lintel / 2, width, lintel, 0.3, steel, false, true);
          radialBox(
            a,
            0,
            end,
            (height + sill - lintel) / 2,
            width,
            height - sill - lintel,
            0.12,
            '#354b5c',
            false,
            true,
          ).material = glass;
          for (let x = -half; x <= half; x += hangar ? 14 : width / 5)
            radialBox(a, x, end - 0.1, height / 2, hangar ? 0.65 : 0.13, height, 0.24, steel);
          radialBox(a, 0, end - 0.18, sill, width, 0.05, 0.08, room.color, true);
          radialBox(
            a,
            0,
            roomEntrance,
            (height + 3.6) / 2,
            6,
            height - 3.6,
            0.25,
            steel,
            false,
            true,
          );
          radialBox(a, 0, 35, 4.25, 6, 0.12, 0.15, room.color, true);
          if (commons) {
            for (const side of [-1, 1]) {
              for (let i = 0; i < 22; i++)
                radialBox(
                  a,
                  side * 7.8,
                  48 + i * 0.25,
                  2.25,
                  0.12,
                  3.6,
                  0.12,
                  '#926143',
                  false,
                  false,
                  'alloy',
                );
              radialBox(a, side * 7.65, 50.62, 3.94, 0.12, 0.05, 5.5, amber, true);
            }
          }
          if (!hangar && !cabin)
            for (const outward of [mid - 3, mid, mid + 3]) {
              radialBox(a, 0, outward, height - 0.25, width * 0.57, 0.2, 0.65, steel);
              radialBox(a, 0, outward, height - 0.36, width * 0.54, 0.06, 0.27, lamp, true);
            }
          const lightPosition = worldPoint(a, 0, mid);
          const roomLight = new THREE.PointLight(
            lamp,
            hangar ? 370 : cabin ? 22 : 34,
            hangar ? 36 : 16,
            2,
          );
          roomLight.position.set(lightPosition.x, height - (hangar ? 3 : 1), lightPosition.z);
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
          const back = worldPoint(a, 0, end - 0.24);
          sign(
            hangar ? 'WAYFARER   /   FLIGHT DECK  01' : `WAYFARER / ${room.name.toUpperCase()}`,
            back.x,
            height - lintel / 2,
            back.z,
            a + Math.PI,
            room.color,
            hangar ? 13 : 5.2,
          );
          const exit = worldPoint(a, 0, 40.2);
          sign(
            cabin ? 'CENTRAL CONCOURSE   ↑' : '← ORBITAL PROMENADE →',
            exit.x,
            4.03,
            exit.z,
            a,
            '#a9e8f3',
            4.8,
          );
        });

        // Runways sit beneath a travelling bridge crane. The side galleries
        // and their supports leave the full width of each service lane clear.
        const dock = rooms[0].angle;
        for (const side of [-1, 1]) {
          for (const y of [5.6, 9.6]) {
            radialBox(dock, side * 20.95, 57, y, 2.1, 0.52, 33.6, steel);
            radialBox(dock, side * 19.86, 57, y, 0.08, 0.12, 33.4, amber, true);
            for (let r = 41; r < 74; r += 2) {
              radialBox(dock, side * 20, r, y + 0.78, 0.065, 1.05, 0.065, ivory);
            }
            for (const rail of [0.8, 1.3])
              radialBox(dock, side * 20, 57, y + rail, 0.07, 0.06, 33, ivory);
          }
          for (const r of [43, 51, 59, 67, 72]) {
            radialBox(dock, side * 11, r, 11.38, 22, 0.85, 0.5, '#526473');
            radialBox(dock, side * 11, r, 10.88, 15, 0.14, 0.32, '#e1f6ff', true);
            radialBox(dock, side * 19.65, r, 9.43, 5.6, 0.4, 0.6, '#83919b').rotateZ(
              (-side * Math.PI) / 4,
            );
          }
          radialBox(dock, side * 7, 57, 10.4, 0.48, 0.6, 33.6, '#bc7538');
          for (let r = 42; r < 73; r += 2)
            radialBox(dock, side * 7, r, 0.024, 0.18, 0.02, 1.15, side > 0 ? ice : amber, true);
          for (const r of [48, 65]) {
            const p = worldPoint(dock, side * 14, r);
            const light = new THREE.PointLight(r === 48 ? '#ffcd98' : '#9fceff', 115, 17);
            light.position.set(p.x, 7, p.z);
            renderer.scene.add(light);
          }
        }
        // The blue route turns left at the threshold and stops at the boarding kiosk.
        for (let i = 0; i < 6; i++) {
          for (const side of [-1, 1]) {
            radialBox(
              dock,
              0.5 + i * 1.04,
              43.25 + side * 0.16,
              0.026,
              0.36,
              0.022,
              0.07,
              ice,
              true,
            ).rotation.y += side * 0.66;
          }
        }
        const crane = new THREE.Group();
        crane.rotation.y = dock;
        renderer.scene.add(crane);
        const girder = (x: number, y: number, w: number, h: number, d: number, color: string) => {
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            material(color, false, 'alloy'),
          );
          mesh.position.set(x, y, 0);
          crane.add(mesh);
        };
        girder(0, 9.8, 15, 0.54, 1.1, '#c98835');
        girder(-2, 9.2, 2, 0.8, 1.6, steel);
        for (const x of [-2.58, -1.42]) girder(x, 8.1, 0.055, 1.7, 0.055, ivory);
        girder(-2, 7.21, 1.55, 0.25, 0.5, '#c98835');
        const chart = new THREE.Group();
        const chartPosition = worldPoint(rooms[1].angle, 3.95, 44.7);
        chart.position.set(chartPosition.x, 1.94, chartPosition.z);
        chart.rotation.z = 0.25;
        renderer.scene.add(chart);
        // A miniature system turns above the navigation table.
        for (const orbit of [0.42, 0.72, 1.06]) {
          const path = new THREE.Mesh(
            new THREE.TorusGeometry(orbit, 0.006, 6, 64),
            material(ice, true),
          );
          path.rotation.x = Math.PI / 2;
          chart.add(path);
          const globe = new THREE.Mesh(
            new THREE.SphereGeometry(orbit * 0.11, 18, 12),
            material(orbit === 0.72 ? amber : ice, true),
          );
          globe.position.set(orbit * Math.cos(orbit * 7), 0, orbit * Math.sin(orbit * 7));
          chart.add(globe);
        }
        chart.add(
          new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 16), material('#ffdab2', true)),
        );
        let stationTime = 0;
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
          box(side * 4.5, 2.2, 40.2, 2.9, 4.4, 0.26, steel);
          for (let i = 0; i < 11; i++)
            box(
              side * (3.12 + i * 0.26),
              2.25,
              40.4,
              0.14,
              4.15,
              0.18,
              '#ab7750',
              false,
              0,
              false,
              'alloy',
            );
          box(side * 4.5, 0.28, 40.53, 2.85, 0.055, 0.06, amber, true);
          for (const z of [42, 46, 50, 53]) {
            const length = z === 53 ? 1.8 : 3.8;
            rounded(side * 5.76, 2.22, z, 0.25, 3.35, length, ivory, 0.1);
            box(side * 5.62, 1.12, z, 0.05, 0.09, length, steel);
            box(side * 5.61, 3.75, z, 0.06, 0.055, length - 0.3, amber, true);
          }
          box(side * 3.8, 4.2, 47, 4.3, 0.42, 13.8, steel);
          for (let i = 0; i < 11; i++)
            box(side * 3.8, 3.95, 40.8 + i * 1.24, 4.1, 0.12, 1.15, ivory);
          box(side * 1.63, 3.94, 47, 0.085, 0.12, 13.7, amber, true);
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
        box(-3.55, 0.017, 44, 4.15, 0.03, 4.8, '#935632', false, 0, false, 'fabric');
        for (const x of [-5.45, -1.65]) box(x, 0.035, 44, 0.04, 0.01, 4.7, ivory);
        rounded(-4.5, 2.35, 40.64, 2.52, 1.48, 0.21, steel, 0.1);
        box(-4.5, 2.35, 40.76, 2.36, 1.28, 0.04, ice, false, 0, false, 'display');
        sign('04   /   RESIDENTIAL', 4.45, 3.12, 40.6, 0, '#ffce91', 2.7);
        // A single shadow-casting fixture covers the cabin. Smaller lamps only add local light.
        const pendant = new THREE.SpotLight('#ffdfba', 63, 12, 1.15, 0.65);
        pendant.position.set(-3.5, 3.66, 45.2);
        pendant.target.position.set(-3.5, 0, 45.2);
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
        const parkedHulls: THREE.Object3D[] = [];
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
                  z - 0.48,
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
            prop(0, 0, 0.26, 1.9, 0.5, 0.74, steel);
            rounded(item.x, 0.55, item.z, 2.35, 0.12, 1.1, '#c6a480', 0.06);
            prop(-0.6, 0, 0.64, 0.75, 0.06, 0.49, steel).rotation.y = 0.24;
            const cup = new THREE.Mesh(
              new THREE.CylinderGeometry(0.095, 0.08, 0.2, 24),
              material(ivory, false),
            );
            cup.position.set(item.x + 0.65, 0.71, item.z);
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
          } else if (item.berth) {
            // A parked shuttle sits inside its collision footprint, leaving a path around it.
            const berth = item.berth;
            const selection = berth.visitor ?? playerShip;
            const beacon = berth.visitor ? amber : ice;
            const ship = createShip();
            ship.setSelection(selection);
            ship.object.name = berth.id;
            ship.object.rotation.y = a;
            ship.object.scale.setScalar(0.75);
            ship.object.position.set(
              item.x,
              selection.shipId === 'pathfinder' ? 1.93 : 1.48,
              item.z,
            );
            // Center the nose and engine housings over the pad. Keep only the
            // visible hull in camera tests so unused variants never block the view.
            ship.object.translateZ(selection.shipId === 'pathfinder' ? 1.15 : 0.97);
            ship.object.traverseVisible((child) => {
              const mesh = child as THREE.Mesh;
              if (mesh.isMesh) parkedHulls.push(mesh);
            });
            renderer.scene.add(ship.object);
            prop(0, 0, 0.038, 11.7, 0.065, 11.4, '#35434b', false, 'deck');
            const apron = new THREE.Mesh(
              new THREE.RingGeometry(5.15, 5.28, 8, 1, Math.PI / 8),
              material(berth.visitor ? '#da9e5f' : '#71c4db', false, 'alloy'),
            );
            apron.rotation.x = -Math.PI / 2;
            apron.position.set(item.x, 0.076, item.z);
            renderer.scene.add(apron);
            shade.position.y = 0.085;
            for (const side of [-1, 1]) {
              prop(side * 5.65, 0, 0.08, 0.09, 0.02, 11, beacon, true);
              prop(0, side * 5.45, 0.08, 11, 0.02, 0.085, beacon);
              for (const corner of [-1, 1]) {
                prop(side * 4.95, corner * 5, 0.1, 1.15, 0.06, 0.16, beacon, true);
                for (let stripe = 0; stripe < 6; stripe++)
                  prop(
                    side * (3.6 + stripe * 0.28),
                    corner * 4.5,
                    0.082,
                    0.14,
                    0.02,
                    0.55,
                    '#e3ae65',
                  ).rotation.y += 0.42;
              }
              prop(side * 0.62, 1.45, 0.24, 0.58, 0.36, 1.5, steel);
              prop(side * 0.62, 1.45, 0.89, 0.25, 1.24, 0.34, '#a0a6a8');
            }
            // Recessed work lamps and guide marks make the approach to each pad readable.
            for (const x of [-4.8, 4.8]) {
              prop(x, -5.16, 0.17, 0.48, 0.2, 0.46, steel);
              prop(x, -5.17, 0.29, 0.38, 0.05, 0.33, beacon, true);
            }
            prop(0, -0.84, 0.8, 0.26, 1.5, 0.4, '#929ca1');
            prop(0, -0.84, 0.18, 0.64, 0.25, 1.15, steel);
            const label = worldPoint(a, berth.side, berth.outward - 5.95);
            const title = berth.visitor
              ? shipName(selection)
              : 'YOUR SHIP · ' + shipName(selection);
            sign(
              `${berth.id}   /   ${title.toUpperCase()}`,
              label.x,
              4.55,
              label.z,
              a + Math.PI,
              beacon,
              6.6,
            );
            prop(0, -5.86, 4.55, 6.75, 1.16, 0.14, steel);
            for (const side of [-1, 1]) prop(side * 2.8, -5.86, 8.25, 0.075, 6.4, 0.08, steel);
          } else if (item.kind === 'cargo') {
            box(
              item.x,
              item.height / 2,
              item.z,
              item.width,
              item.height,
              item.depth,
              '#956039',
              false,
              a,
              true,
            );
            for (const x of [-1.25, 0, 1.25])
              prop(x, 0, item.height / 2, 0.11, item.height + 0.06, item.depth + 0.06, steel);
            prop(-0.6, -1.03, item.height * 0.6, 0.54, 0.24, 0.04, ivory);
          } else if (item.kind === 'terminal') {
            box(item.x, 0.66, item.z, 0.62, 1.32, 0.54, steel, false, a, true);
            prop(0, 0, 1.44, 0.88, 0.55, 0.28, steel).rotateX(0.28);
            prop(0, -0.15, 1.48, 0.76, 0.41, 0.035, ice, false, 'display').rotateX(0.28);
            prop(0, -0.29, 0.87, 0.46, 0.08, 0.04, ice, true);
            prop(0, 0.25, 1.35, 0.1, 2.7, 0.1, steel);
            sign('A01  /  BOARD', item.x, 2.56, item.z, a + Math.PI, ice, 2.35);
          } else if (item.kind === 'banquette') {
            prop(0, 0, 0.26, item.width, 0.52, item.depth, steel);
            prop(0, 0, 0.63, item.width, 0.22, item.depth, '#ab6846', false, 'fabric');
            prop(0, 0.48, 1.11, item.width, 0.8, 0.27, '#ab6846', false, 'fabric');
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
              prop(0, 0.43, 1.26, 0.12, 0.74, 0.14, steel);
              prop(0, 0.35, 1.58, 1.76, 0.94, 0.15, steel);
              prop(0, 0.26, 1.58, 1.64, 0.82, 0.04, ice, false, 'display');
            }
            if (item.kind === 'bed') {
              rounded(item.x, 0.56, item.z, 1.87, 0.26, 2.63, ivory, 0.13, 'fabric');
              rounded(item.x, 0.78, item.z + 1.25, 1.9, 1.56, 0.21, steel, 0.1);
              prop(0, 1.13, 1.34, 1.63, 0.045, 0.08, amber, true);
              rounded(item.x, 0.72, item.z - 0.42, 1.89, 0.16, 1.84, '#4d747a', 0.075, 'fabric');
              for (const side of [-1, 1])
                rounded(
                  item.x + side * 0.43,
                  0.77,
                  item.z + 0.82,
                  0.8,
                  0.22,
                  0.56,
                  ivory,
                  0.1,
                  'fabric',
                );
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
            if (item.kind === 'seat') {
              const back = center.outward < 48.5 ? -1 : 1;
              prop(0, back * 0.32, 0.83, 0.82, 0.68, 0.1, '#6c817e', false, 'fabric');
            }
            if (item.kind === 'table') {
              // Leave trays and cups at occupied places under the pendant lights.
              for (const x of [-1.85, 0, 1.85]) {
                const z = x === 0 ? 0.36 : -0.36;
                prop(x, z, 0.9, 0.75, 0.045, 0.48, steel);
                prop(x + 0.27, z, 1.02, 0.14, 0.2, 0.14, ivory);
                prop(x, 0, 3.89, 0.045, 1.93, 0.045, steel);
                prop(x, 0, 2.94, 1.18, 0.18, 0.55, steel);
                prop(x, 0, 2.83, 1.08, 0.05, 0.45, amber, true);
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
              for (const offset of [-0.5, 0.5])
                prop(offset, -1.21, 1.3, 0.045, 2.35, 0.025, '#283942');
              prop(0.35, -1.24, 1.4, 0.08, 0.45, 0.08, '#b6bdb8');
            }
            if (item.kind === 'supplies') {
              prop(0, -1.52, 1.63, 1.35, 0.72, 0.05, ice, false, 'display');
              prop(0, -1.53, 0.88, 1.24, 0.55, 0.08, steel);
              prop(0, -1.65, 0.61, 1.34, 0.07, 0.35, ivory);
              prop(0, -1.57, 1.1, 1.05, 0.04, 0.06, '#a6d59a', true);
              sign('GALLEY   /   03', item.x - 1.58, 2.01, item.z, a + Math.PI, '#a6d59a', 1.46);
            }
            if (item.kind === 'locker')
              for (const offset of [-0.8, 0, 0.8])
                prop(-0.6, offset, 1.7, 0.04, 0.4, 0.12, '#9be7e3', true);
          }
        });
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
        const moon = createPlanet(new THREE.Vector3(-139, -20, -29), 35, '#514d62', '#c5a88f', 1);
        renderer.scene.add(moon.object);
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
        cameraBlockers.push(...parkedHulls);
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
            stationTime += dt;
            crane.position.x = -59 - 9 * Math.sin(stationTime * 0.12);
            chart.rotation.y += dt * 0.27;
            transit.rotation.y += dt * 0.18;
            shuttle.update(dt, time, 0.55, false);
            spindle.rotation.y += dt * 0.065;
            planet.update(dt);
            moon.update(dt);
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
              nearby: nearest?.board
                ? `Board ${shipName(playerShip)} · A01`
                : (nearest?.label ?? ''),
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
