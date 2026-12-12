import {
  actions,
  bindable,
  defaultControls,
  keyLabel,
  stationActions,
  stationKey,
  type StationAction,
  type StationControls,
} from '../station/controls.ts';
import { useState, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import type { Game } from '../game.ts';
import {
  promenade,
  rooms,
  residential,
  concourse,
  galleryAngle,
  galleryRadius,
  roomEntrance,
} from '../station/station.ts';

export function Station({ game, themeSelector }: { game: Game; themeSelector: ReactNode }) {
  const state = useSyncExternalStore(game.station.subscribe, game.station.getSnapshot);
  const character = useSyncExternalStore(game.character.subscribe, game.character.getSnapshot);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) return game.station.start(canvas.current, game.character.getSnapshot());
  }, [game]);
  const { bindings, mode } = state.controls;
  const key = (action: StationAction) => keyLabel(bindings[action]);
  const room =
    [...rooms, residential, concourse].find((item) => item.name === state.room) ?? promenade;
  const arcX = galleryRadius * Math.sin(galleryAngle);
  const arcZ = galleryRadius * Math.cos(galleryAngle);
  return (
    <main className="station-app">
      <canvas
        ref={canvas}
        className="station-canvas"
        aria-label="Third-person space station with a circular promenade and branching rooms"
      />
      <div inert={state.paused}>
        <header className="station-header">
          <div>
            <span className="eyebrow">STARBOUND / WAYFARER STATION</span>
            <h1>{room.name}</h1>
            <p>{room.description}</p>
          </div>
          <div className="station-actions">
            {themeSelector}
            <button onClick={game.station.togglePause}>Pause / Controls</button>
          </div>
        </header>
        <aside hidden={!state.mapVisible} className="station-map" aria-label="Station directory">
          <span className="eyebrow">HABITAT RING / DECK 01</span>
          <svg viewBox="0 0 160 160" aria-label={`You are in ${state.room}`}>
            <circle
              cx="80"
              cy="80"
              r="30"
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              opacity="0.3"
            />
            <path
              d={`M ${80 - arcX} ${80 + arcZ} A ${galleryRadius} ${galleryRadius} 0 0 0 ${80 + arcX} ${80 + arcZ} L ${80 + 26 * Math.sin(galleryAngle)} ${80 + 26 * Math.cos(galleryAngle)} A 26 26 0 0 1 ${80 - 26 * Math.sin(galleryAngle)} ${80 + 26 * Math.cos(galleryAngle)} Z`}
              fill="currentColor"
              opacity="0.3"
            />
            {rooms.map((item) => {
              const center = roomEntrance + item.depth / 2;
              const x = 80 + Math.sin(item.angle) * center;
              const y = 80 + Math.cos(item.angle) * center;
              return (
                <g key={item.code}>
                  <path
                    d={`M ${80 + Math.sin(item.angle) * 33} ${80 + Math.cos(item.angle) * 33} L ${x} ${y}`}
                    stroke="currentColor"
                    strokeWidth="6"
                    opacity="0.3"
                  />
                  <rect
                    x={x - item.width / 2}
                    y={y - item.depth / 2}
                    width={item.width}
                    height={item.depth}
                    transform={`rotate(${(-item.angle * 180) / Math.PI} ${x} ${y})`}
                    rx="3"
                    fill={state.room === item.name ? item.color : '#243e52'}
                    stroke={item.color}
                  />
                  <text
                    x={x}
                    y={y + 3}
                    textAnchor="middle"
                    fontSize="8"
                    fill={state.room === item.name ? '#102030' : '#e2edf2'}
                  >
                    {item.code}
                  </text>
                </g>
              );
            })}
            <g
              transform={`translate(${80 + state.x} ${80 + state.z}) rotate(${(-state.heading * 180) / Math.PI})`}
            >
              <path
                d="M 0 5 L -3 -3 L 0 -1 L 3 -3 Z"
                fill="#ffffff"
                stroke="#73d4e8"
                strokeWidth="1"
              />
            </g>
          </svg>
          <div className="station-directory">
            {rooms.map((item) => (
              <span
                key={item.code}
                aria-current={state.room === item.name ? 'location' : undefined}
              >
                {item.code} · {item.name}
              </span>
            ))}
          </div>
        </aside>
        <section className="station-status" aria-label="Station controls">
          <p>Welcome aboard, {character.name}.</p>
          <p className="station-hint">
            {[bindings.forward, bindings.left, bindings.back, bindings.right]
              .map(keyLabel)
              .join(' ')}{' '}
            move · {key('sprint')} sprint · {key('autoRun')} auto-run · {key('interact')} interact ·{' '}
            {key('map')} map · Esc pause
          </p>
          <p className="station-hint">
            {state.captured
              ? 'Mouse look active'
              : state.captureFailed
                ? 'Mouse capture unavailable. Drag to look.'
                : mode === 'mouse'
                  ? 'Click the scene to capture the mouse'
                  : 'Auto-follow · Drag to look'}{' '}
            · {key('center')} recenter
            {state.autoRun ? ' · Auto-running' : state.running ? ' · Run enabled' : ''}
          </p>
          {!character.saved && (
            <p role="status">Your character could not be saved and is available for this visit.</p>
          )}
          {!state.ready && <p role="status">Entering the station…</p>}
          {state.nearby && (
            <button disabled={state.paused} onClick={game.station.interact}>
              {state.nearby} [{key('interact')}]
            </button>
          )}
          {state.dialogue && (
            <p role="status" className="station-dialogue">
              {state.dialogue}
            </p>
          )}
        </section>
        <div className="station-walk" aria-label="Touch walking controls">
          {[
            [bindings.forward, '↑', 'Walk forward'],
            [bindings.left, '←', 'Walk left'],
            [bindings.back, '↓', 'Walk backward'],
            [bindings.right, '→', 'Walk right'],
            [bindings.turnLeft, '↶', 'Turn camera left'],
            [bindings.turnRight, '↷', 'Turn camera right'],
          ].map(([key, symbol, label]) => (
            <button
              key={key}
              aria-label={label}
              onPointerDown={(event) => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                game.station.press(key);
              }}
              onPointerUp={() => game.station.release(key)}
              onPointerCancel={() => game.station.release(key)}
              onLostPointerCapture={() => game.station.release(key)}
            >
              {symbol}
            </button>
          ))}
        </div>
      </div>
      {state.paused && <StationPause game={game} />}
      {state.error && (
        <div id="error" role="alert">
          {state.error}
        </div>
      )}
    </main>
  );
}
function StationPause({ game }: { game: Game }) {
  const station = game.station;
  const { controls, controlsSaved } = useSyncExternalStore(station.subscribe, station.getSnapshot);
  const [listening, setListening] = useState<StationAction>();
  const [notice, setNotice] = useState('');
  const { turnLeft, turnRight, up, down } = controls.bindings;
  const resume = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    resume.current?.focus();
  }, []);
  const change = (settings: Partial<StationControls>) =>
    station.setControls({ ...controls, ...settings });
  return (
    <div className="station-pause" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="station-settings">
        <header>
          <div>
            <span className="eyebrow">WAYFARER / CONTROLS</span>
            <h2 id="pause-title">Station paused</h2>
          </div>
          <button className="resume-station" ref={resume} onClick={station.togglePause}>
            Resume exploring
          </button>
        </header>
        <div className="station-options">
          <fieldset>
            <legend>Camera</legend>
            <div className="camera-modes">
              <button
                aria-pressed={controls.mode === 'follow'}
                onClick={() => change({ mode: 'follow' })}
              >
                <strong>Auto-follow</strong>
                <span>
                  Drag or use {[turnLeft, turnRight, up, down].map(keyLabel).join(' / ')} to look.
                  The camera settles behind you as you move.
                </span>
              </button>
              <button
                aria-pressed={controls.mode === 'mouse'}
                onClick={() => change({ mode: 'mouse' })}
              >
                <strong>Mouse look</strong>
                <span>
                  Resume to capture the mouse. Move it to look around. Esc releases it and pauses.
                </span>
              </button>
            </div>
            <label className="look-speed">
              Sensitivity
              <input
                type="range"
                min="0.25"
                max="2.5"
                step="0.05"
                value={controls.sensitivity}
                onChange={(event) => change({ sensitivity: event.currentTarget.valueAsNumber })}
              />
              <output>{Math.round(controls.sensitivity * 100)}%</output>
            </label>
            <label>
              <input
                type="checkbox"
                checked={controls.inverted}
                onChange={(event) => change({ inverted: event.currentTarget.checked })}
              />{' '}
              Invert vertical look
            </label>
          </fieldset>
          <details>
            <summary>Key bindings</summary>
            <p>
              Choose a key, then press its replacement. Occupied keys swap. Esc cancels. Middle
              click also recenters the camera.
            </p>
            <div className="binding-list">
              {actions.map((action) => (
                <button
                  key={action}
                  aria-pressed={listening === action}
                  onClick={(event) => {
                    event.currentTarget.focus();
                    setNotice('');
                    setListening(action);
                  }}
                  onBlur={() => setListening(undefined)}
                  onKeyDown={(event) => {
                    if (listening !== action || event.code === 'Tab') return;
                    event.stopPropagation();
                    event.preventDefault();
                    if (event.repeat) return;
                    if (event.code === 'Escape') {
                      setListening(undefined);
                      setNotice('');
                      return;
                    }
                    const code = stationKey(event.code);
                    if (!bindable(code) || event.ctrlKey || event.altKey || event.metaKey) {
                      setNotice('Choose a letter, number, arrow or another single key.');
                      return;
                    }
                    // Swap occupied keys so every action still has a unique binding.
                    const bindings = { ...controls.bindings };
                    const other = actions.find((name) => bindings[name] === code);
                    if (other) bindings[other] = bindings[action];
                    bindings[action] = code;
                    change({ bindings });
                    setListening(undefined);
                    setNotice(
                      other && other !== action
                        ? `${stationActions[other]} moved to ${keyLabel(bindings[other])}.`
                        : '',
                    );
                  }}
                >
                  {action === 'run' && controls.bindings.run === 'CapsLock'
                    ? 'On to run, off to walk'
                    : stationActions[action]}
                  <kbd>
                    {listening === action ? 'Press key' : keyLabel(controls.bindings[action])}
                  </kbd>
                </button>
              ))}
            </div>
            <p role="status">{notice}</p>
          </details>
          <p>
            {controlsSaved
              ? 'Changes save automatically on this device.'
              : 'Storage unavailable. Changes apply for this session.'}
          </p>
          <footer>
            <button
              onClick={() => {
                station.setControls(defaultControls);
                setNotice('');
              }}
            >
              Reset controls
            </button>
            <button onClick={game.character.edit}>Edit character</button>
          </footer>
        </div>
      </div>
    </div>
  );
}
