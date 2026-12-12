import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  berths,
  canStand,
  concourse,
  residential,
  createStation,
  interactionAt,
  promenade,
  roomAt,
  rooms,
  stationInteractions,
  stationSpawn,
} from './station.ts';
import { createGame } from '../game.ts';
import { createCharacter } from '../character/character.ts';
import { createRenderer } from '../graphics/renderer.ts';

const runtime = vi.hoisted(() => ({ frame: (_time: number) => {} }));
vi.mock('../graphics/renderer.ts', () => ({
  createRenderer: vi.fn<typeof createRenderer>(() => ({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    setAnimationLoop: (frame: (time: number) => void) => {
      runtime.frame = frame;
    },
    setPreview: () => {},
    render: () => {},
    resize: () => {},
    dispose: () => {},
  })),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('station exploration', () => {
  it('lets the player walk past crew without making them turn to follow', () => {
    vi.stubGlobal('window', { addEventListener: () => {} });
    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => null }),
      addEventListener: () => {},
    });
    const canvas = { addEventListener: () => {} } as unknown as HTMLCanvasElement;
    const station = createStation();
    const character = createCharacter(() => ({ getItem: () => null, setItem: () => {} }));
    const cleanup = station.start(canvas, character.getSnapshot());
    try {
      expect(station.getSnapshot().error).toBe('');
      const scene: THREE.Scene = vi.mocked(createRenderer).mock.results[0].value.scene;
      const crewModels = stationInteractions
        .filter((item) => item.id.startsWith('crew'))
        .map((npc) =>
          scene.children.find(
            (child) =>
              child.type === 'Group' && child.position.x === npc.x && child.position.z === npc.z,
          ),
        );
      expect(crewModels.every((model) => model != null)).toBe(true);
      runtime.frame(1000);
      const headings = crewModels.map((model) => model!.rotation.y);
      station.press('KeyW');
      station.press('ShiftLeft');
      const route = new Set<string>();
      for (let frame = 1; frame <= 180; frame++) {
        runtime.frame(1000 + frame * 50);
        route.add(station.getSnapshot().room);
      }
      expect([...route]).toEqual(['Your quarters', residential.name, concourse.name]);
      expect(station.getSnapshot().z).toBeGreaterThan(19);
      expect(station.getSnapshot().z).toBeLessThan(20);
      crewModels.forEach((model, index) => expect(model!.rotation.y).toBe(headings[index]));
    } finally {
      cleanup();
    }
  });

  it('keeps sideways movement straight during follow and cancels auto-run on pause', () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { createElement: () => ({ getContext: () => null }) }),
    );
    const station = createStation();
    const cleanup = station.start(
      new EventTarget() as HTMLCanvasElement,
      createCharacter().getSnapshot(),
    );
    let time = 1000;
    const advance = () => {
      for (let frame = 0; frame < 20; frame++) runtime.frame((time += 50));
    };
    try {
      runtime.frame(time);
      station.press('KeyD');
      advance();
      station.release('KeyD');
      const moved = station.getSnapshot();
      expect(moved.x).toBeGreaterThan(1);
      expect(moved.z).toBeCloseTo(stationSpawn.z);
      expect(moved.heading).toBeCloseTo(Math.PI * 0.5, 0);
      target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyC' }));
      advance();
      expect(station.getSnapshot().x).toBeGreaterThan(moved.x + 2);
      station.togglePause();
      advance();
      const stopped = station.getSnapshot().x;
      station.togglePause();
      advance();
      expect(station.getSnapshot().x).toBe(stopped);
    } finally {
      cleanup();
    }
  });

  it('follows Caps Lock on both key events and keeps other run bindings as toggles', () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { createElement: () => ({ getContext: () => null }) }),
    );
    const station = createStation();
    const cleanup = station.start(
      new EventTarget() as HTMLCanvasElement,
      createCharacter().getSnapshot(),
    );
    const key = (type: string, code: string, locked: boolean) =>
      target.dispatchEvent(
        Object.assign(new Event(type), {
          code,
          getModifierState: (name: string) => name === 'CapsLock' && locked,
        }),
      );
    try {
      key('keydown', 'CapsLock', true);
      expect(station.getSnapshot().running).toBe(true);
      key('keyup', 'CapsLock', false);
      expect(station.getSnapshot().running).toBe(false);

      key('keydown', 'KeyW', true);
      key('keyup', 'CapsLock', true);
      expect(station.getSnapshot().running).toBe(true);
      key('keydown', 'CapsLock', false);
      expect(station.getSnapshot().running).toBe(false);

      const { controls } = station.getSnapshot();
      station.setControls({ ...controls, bindings: { ...controls.bindings, run: 'KeyT' } });
      key('keydown', 'KeyT', false);
      key('keyup', 'KeyT', false);
      expect(station.getSnapshot().running).toBe(true);
      key('keydown', 'KeyT', false);
      expect(station.getSnapshot().running).toBe(false);
    } finally {
      cleanup();
    }
  });

  it('restores remapped controls, handles captured mouse motion and pauses on unlock', () => {
    let saved = '';
    vi.stubGlobal('localStorage', {
      getItem: () => saved || null,
      setItem: (_key: string, value: string) => {
        saved = value;
      },
    });
    const original = createStation();
    const settings = original.getSnapshot().controls;
    original.setControls({
      ...settings,
      mode: 'mouse',
      bindings: { ...settings.bindings, forward: 'KeyI' },
    });
    const station = createStation();
    const target = new EventTarget();
    const doc = Object.assign(new EventTarget(), {
      createElement: () => ({ getContext: () => null }),
      pointerLockElement: null as HTMLCanvasElement | null,
      exitPointerLock: () => {
        doc.pointerLockElement = null;
        doc.dispatchEvent(new Event('pointerlockchange'));
      },
    });
    const canvas = Object.assign(new EventTarget(), {
      requestPointerLock: () => {
        doc.pointerLockElement = canvas;
        doc.dispatchEvent(new Event('pointerlockchange'));
      },
    }) as unknown as HTMLCanvasElement;
    vi.stubGlobal('document', doc);
    vi.stubGlobal('window', target);
    const cleanup = station.start(canvas, createCharacter().getSnapshot());
    try {
      station.togglePause();
      station.togglePause();
      expect(station.getSnapshot().captured).toBe(true);
      canvas.dispatchEvent(Object.assign(new Event('mousemove'), { movementX: 100, movementY: 0 }));
      target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyI' }));
      for (let frame = 0; frame < 18; frame++) runtime.frame(1000 + frame * 50);
      expect(station.getSnapshot().heading).toBeCloseTo(Math.PI - 0.6);
      expect(station.getSnapshot().x).toBeGreaterThan(0.4);
      doc.exitPointerLock();
      expect(station.getSnapshot().paused).toBe(true);
      expect(station.getSnapshot().captured).toBe(false);
    } finally {
      cleanup();
    }
  });

  it('keeps drag look available when the browser refuses mouse capture', async () => {
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { createElement: () => ({ getContext: () => null }) }),
    );
    const station = createStation();
    const canvas = Object.assign(new EventTarget(), {
      requestPointerLock: () => Promise.reject(new Error('Capture denied')),
      setPointerCapture: () => {},
    }) as unknown as HTMLCanvasElement;
    const cleanup = station.start(canvas, createCharacter().getSnapshot());
    try {
      station.togglePause();
      station.setControls({ ...station.getSnapshot().controls, mode: 'mouse', sensitivity: 0.5 });
      station.togglePause();
      await Promise.resolve();
      expect(station.getSnapshot().captureFailed).toBe(true);
      const pointer = { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 0, clientY: 0 };
      canvas.dispatchEvent(Object.assign(new Event('pointerdown'), pointer));
      canvas.dispatchEvent(Object.assign(new Event('pointermove'), pointer, { clientX: 100 }));
      runtime.frame(1000);
      expect(station.getSnapshot().heading).toBeCloseTo(Math.PI - 0.3);
    } finally {
      cleanup();
    }
  });

  it('starts in the player’s quarters and connects every room through walkable doors', () => {
    const station = createStation();
    expect(station.getSnapshot().room).toBe('Your quarters');
    expect(roomAt(stationSpawn.x, stationSpawn.z).name).toBe('Your quarters');
    // Walk the floor in half-meter steps to catch sealed doors and isolated rooms.
    const queue = [[stationSpawn.x, stationSpawn.z]];
    const visited = new Set([`${stationSpawn.x},${stationSpawn.z}`]);
    const reachedRooms = new Set<string>();
    const crew = stationInteractions.filter((item) => item.id.startsWith('crew'));
    for (let index = 0; index < queue.length; index++) {
      const [x, z] = queue[index];
      reachedRooms.add(roomAt(x, z).name);
      for (const [dx, dz] of [
        [0.5, 0],
        [-0.5, 0],
        [0, 0.5],
        [0, -0.5],
      ]) {
        const nx = x + dx;
        const nz = z + dz;
        const key = `${nx},${nz}`;
        if (
          !visited.has(key) &&
          canStand(nx, nz) &&
          crew.every((npc) => Math.hypot(nx - npc.x, nz - npc.z) >= 0.8)
        ) {
          visited.add(key);
          queue.push([nx, nz]);
        }
      }
    }
    expect(reachedRooms).toEqual(
      new Set([
        ...rooms.map((room) => room.name),
        promenade.name,
        concourse.name,
        residential.name,
      ]),
    );
    for (const door of ['0,36', '0,-36', '36,0', '-36,0']) expect(visited.has(door)).toBe(true);
    expect(berths.length).toBeGreaterThanOrEqual(5);
    for (const berth of berths) {
      // From the west passage the ship noses face east, toward the promenade.
      expect(canStand(-berth.outward, berth.side)).toBe(false);
      expect(visited.has(`${6 - berth.outward},${berth.side}`)).toBe(true);
    }
    // The extra crew must leave the routes open and remain approachable for a chat.
    for (const item of stationInteractions) {
      expect(canStand(item.x, item.z)).toBe(true);
      expect(queue.some(([x, z]) => interactionAt(x, z)?.id === item.id)).toBe(true);
    }
  });

  it('blocks the hull, interior walls, and furniture while leaving doorways open', () => {
    for (const [x, z] of [
      [0, 0],
      [0, 18.8],
      [5, 27],
      [-3.55, 45.2],
      [20, 35],
      [11, 50],
      [0, 54.5],
      [0, -51.5],
      [54.5, 0],
      [-74.5, 0],
      [4.2, 46],
      [-53, 0],
    ]) {
      expect(canStand(x, z)).toBe(false);
    }
    expect(canStand(0, 19.5)).toBe(true);
    expect(canStand(0, 36)).toBe(true);
    expect(canStand(0, 40)).toBe(true);
    for (let angle = 0; angle < Math.PI * 2; angle += 0.02) {
      expect(canStand(Math.sin(angle) * 30, Math.cos(angle) * 30)).toBe(true);
    }
  });

  it('makes room interactions reachable and only offers nearby actions', () => {
    expect(interactionAt(stationSpawn.x, stationSpawn.z)).toBeUndefined();
    for (const item of stationInteractions.filter((item) => !item.id.startsWith('crew'))) {
      expect(canStand(item.x, item.z)).toBe(true);
      expect(interactionAt(item.x, item.z)?.id).toBe(item.id);
    }
    expect(interactionAt(-50, 5.8)?.board).toBe(true);
    expect(interactionAt(0, 30)?.board).not.toBe(true);
  });

  it('parks the fleet and boards the confirmed ship even with a different preview', () => {
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { createElement: () => ({ getContext: () => null }) }),
    );
    const game = createGame();
    game.selection.chooseShip('arrow');
    game.selection.choosePaint('crimson');
    game.selection.confirm();
    game.selection.chooseShip('atlas');
    const cleanup = game.station.start(
      new EventTarget() as HTMLCanvasElement,
      game.character.getSnapshot(),
    );
    try {
      expect(game.station.getSnapshot().error).toBe('');
      const scene: THREE.Scene = vi.mocked(createRenderer).mock.results[0].value.scene;
      for (const berth of berths) expect(scene.getObjectByName(berth.id)).toBeDefined();
      const player = scene.children.find(
        (child) =>
          child.type === 'Group' &&
          child.position.x === stationSpawn.x &&
          child.position.z === stationSpawn.z,
      );
      const terminal = stationInteractions.find((item) => item.board)!;
      player!.position.set(terminal.x, 0, terminal.z);
      runtime.frame(1000);
      expect(game.station.getSnapshot().nearby).toBe('Board Arrow · A01');
      game.station.interact();
      expect(game.location.getSnapshot().scene).toBe('flight');
      expect(game.selection.getConfirmed()).toEqual({ shipId: 'arrow', paintId: 'crimson' });
    } finally {
      cleanup();
    }
  });

  it('enters the station before flight and prevents boarding from the cabin', () => {
    const game = createGame();
    expect(game.location.getSnapshot().scene).toBe('station');
    game.boardShip();
    expect(game.location.getSnapshot().scene).toBe('station');
  });
});
