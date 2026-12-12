export const stationActions = {
  forward: 'Forward',
  back: 'Backward',
  left: 'Move left',
  right: 'Move right',
  up: 'Look up',
  down: 'Look down',
  turnLeft: 'Look left',
  turnRight: 'Look right',
  sprint: 'Hold to sprint',
  autoRun: 'Auto-run',
  run: 'Toggle walk / run',
  center: 'Recenter camera',
  interact: 'Interact',
  map: 'Show / hide map',
  pause: 'Pause / resume',
};

export type StationAction = keyof typeof stationActions;
export const actions = Object.keys(stationActions) as StationAction[];
export interface StationControls {
  mode: 'follow' | 'mouse';
  sensitivity: number;
  inverted: boolean;
  bindings: Record<StationAction, string>;
}

export const defaultControls: StationControls = {
  mode: 'follow',
  sensitivity: 1,
  inverted: false,
  bindings: {
    forward: 'KeyW',
    back: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    up: 'ArrowUp',
    down: 'ArrowDown',
    turnLeft: 'ArrowLeft',
    turnRight: 'ArrowRight',
    sprint: 'Shift',
    autoRun: 'KeyC',
    run: 'CapsLock',
    center: 'KeyR',
    interact: 'KeyE',
    map: 'KeyM',
    pause: 'KeyP',
  },
};

export function keyLabel(code: string) {
  return code
    .replace(/^(Key|Digit)/, '')
    .replace('Arrow', '')
    .replace('CapsLock', 'Caps Lock');
}

export function stationKey(code: string) {
  return code === 'ShiftLeft' || code === 'ShiftRight' ? 'Shift' : code;
}

// Keep Escape available to release the mouse and close menus. Ignore shortcuts
// and keys that a browser or the OS might intercept before the game sees them.
export function bindable(code: string) {
  return /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Shift|CapsLock|Space|Enter|Backspace|BracketLeft|BracketRight|Comma|Period|Slash|Semicolon|Quote|Minus|Equal|Backquote|Backslash)$/.test(
    code,
  );
}

export const controlStorageKey = 'starbound.station.controls.v1';

export function readControls(): StationControls {
  try {
    const saved: Partial<StationControls> = JSON.parse(
      localStorage.getItem(controlStorageKey) ?? '{}',
    );
    const bindings = { ...defaultControls.bindings };
    for (const action of actions) {
      const code = saved.bindings?.[action];
      if (!code || String(code) !== code || !bindable(code)) return defaultControls;
      bindings[action] = code;
    }
    // Discard conflicting bindings as a set so no action becomes unreachable.
    if (new Set(Object.values(bindings)).size !== actions.length) return defaultControls;
    const sensitivity = Number(saved.sensitivity);
    return {
      mode: saved.mode === 'mouse' ? 'mouse' : 'follow',
      inverted: saved.inverted === true,
      sensitivity: sensitivity >= 0.25 && sensitivity <= 2.5 ? sensitivity : 1,
      bindings,
    };
  } catch {
    return defaultControls;
  }
}
