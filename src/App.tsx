import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computePetState, isEngineError, MAX_HABITS, type PetEvent, type PetState } from './engine';
import { templateLine, type VoiceContext, type VoiceLine } from './ai/dialogue';
import { Device, type DeviceControls } from './ui/Device';
import { PixelSprite, type SpriteName } from './ui/sprites';
import { setSoundEnabled, sfx } from './ui/sound';
import {
  countActiveCheckIns,
  effectiveNow,
  HABIT_PRESETS,
  loadSave,
  moodOf,
  newId,
  todaysCheckIns,
  tzOffsetMinutes,
  writeSave,
  type HabitDef,
  type SaveData,
} from './ui/store';

type Stage = 'intro' | 'pick' | 'hatch' | 'name';
type Tab = 'pet' | 'graveyard';

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [stage, setStage] = useState<Stage>('intro');
  const [tab, setTab] = useState<Tab>('pet');
  const [tick, setTick] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => writeSave(save), [save]);
  useEffect(() => setSoundEnabled(save.sound), [save.sound]);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const update = useCallback((fn: (s: SaveData) => SaveData) => setSave((s) => fn(s)), []);

  return (
    <div className={`app ${save.pet && !isGhost(save) ? '' : save.pet ? 'app--ghost' : ''}`}>
      <header className="topbar">
        <div className="logo">
          <PixelSprite name="ghost" size={3} label="" className="logo__sprite" />
          <div>
            <h1>Haunt-a-Gotchi</h1>
            <p>Your habits are alive. Your ghost remembers.</p>
          </div>
        </div>
        <nav className="tabs" aria-label="Main">
          <button className={tab === 'pet' ? 'is-active' : ''} onClick={() => setTab('pet')}>
            My Pet
          </button>
          <button className={tab === 'graveyard' ? 'is-active' : ''} onClick={() => setTab('graveyard')}>
            Graveyard ({save.graveyard.length})
          </button>
          <button
            className="tabs__sound"
            aria-pressed={save.sound}
            onClick={() => update((s) => ({ ...s, sound: !s.sound }))}
          >
            {save.sound ? '🔊 Sound on' : '🔇 Sound off'}
          </button>
        </nav>
      </header>

      {error && (
        <div className="toast" role="alert" onClick={() => setError(null)}>
          {error}
        </div>
      )}

      <main>
        {tab === 'graveyard' ? (
          <Graveyard save={save} />
        ) : save.pet ? (
          <PetScreen save={save} update={update} tick={tick} onError={setError} />
        ) : (
          <Onboarding stage={stage} setStage={setStage} update={update} />
        )}
      </main>

      <footer className="foot">
        Inspired by 1990s virtual pets · original art &amp; sounds · built with Kiro specs + a property-tested engine
      </footer>
    </div>
  );
}

function isGhost(save: SaveData): boolean {
  if (!save.pet) return false;
  const now = effectiveNow(save.pet.log, save.timeOffsetMs);
  const st = computePetState(save.pet.log, now, tzOffsetMinutes());
  return !isEngineError(st) && !st.alive;
}

/* ------------------------------------------------------------------ */
/* Onboarding: intro → pick habits → hatch → name                      */
/* ------------------------------------------------------------------ */

function Onboarding({
  stage,
  setStage,
  update,
}: {
  stage: Stage;
  setStage: (s: Stage) => void;
  update: (fn: (s: SaveData) => SaveData) => void;
}) {
  const [cursor, setCursor] = useState(0);
  const [picked, setPicked] = useState<HabitDef[]>([]);
  const [custom, setCustom] = useState('');
  const [hatchFrame, setHatchFrame] = useState<SpriteName>('egg');
  const [name, setName] = useState('');

  const options = HABIT_PRESETS;
  const togglePick = (h: HabitDef) => {
    sfx.click();
    setPicked((p) =>
      p.some((x) => x.id === h.id) ? p.filter((x) => x.id !== h.id) : p.length < MAX_HABITS ? [...p, h] : p,
    );
  };

  useEffect(() => {
    if (stage !== 'hatch') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const steps: [SpriteName, number][] = reduce
      ? [['happy', 300]]
      : [
          ['egg', 0],
          ['eggCrack1', 1400],
          ['eggCrack2', 2200],
          ['happy', 3000],
        ];
    const timers = steps.map(([frame, at]) =>
      window.setTimeout(() => {
        setHatchFrame(frame);
        if (frame === 'happy') sfx.hatch();
        else sfx.shake();
      }, at),
    );
    const done = window.setTimeout(() => setStage('name'), reduce ? 400 : 3600);
    return () => [...timers, done].forEach((t) => window.clearTimeout(t));
  }, [stage, setStage]);

  const createPet = () => {
    const petName = name.trim() || 'Boo';
    const ts = Date.now();
    const log: PetEvent[] = [{ type: 'PetCreated', ts, habitIds: picked.map((h) => h.id) }];
    sfx.checkIn();
    update((s) => ({ ...s, timeOffsetMs: 0, pet: { name: petName, habits: picked, log } }));
  };

  let controls: DeviceControls = {};
  let screen: JSX.Element;

  if (stage === 'intro') {
    controls = { onConfirm: () => (sfx.click(), setStage('pick')), confirmLabel: 'Start a new life' };
    screen = (
      <div className="lcd-center">
        <PixelSprite name="egg" size={7} label="A mysterious egg" className="wobble" />
        <p className="lcd-text">Something is waiting...</p>
        <p className="lcd-hint">Press ● to begin</p>
      </div>
    );
  } else if (stage === 'pick') {
    const current = options[cursor]!;
    const chosen = picked.some((p) => p.id === current.id);
    controls = {
      onLeft: () => (sfx.move(), setCursor((c) => (c + options.length - 1) % options.length)),
      onRight: () => (sfx.move(), setCursor((c) => (c + 1) % options.length)),
      onConfirm: () => togglePick(current),
      confirmLabel: chosen ? 'Remove habit' : 'Choose habit',
    };
    screen = (
      <div className="lcd-center">
        <p className="lcd-hint">PICK UP TO 3 HABITS</p>
        <div className="lcd-big">{current.emoji}</div>
        <p className="lcd-text">
          {chosen ? '▶ ' : ''}
          {current.label}
        </p>
        <p className="lcd-hint">
          ◀ ▶ browse · ● {chosen ? 'remove' : 'choose'} · {picked.length}/3
        </p>
      </div>
    );
  } else if (stage === 'hatch') {
    screen = (
      <div className="lcd-center">
        <PixelSprite
          name={hatchFrame}
          size={7}
          label="The egg is hatching"
          className={hatchFrame === 'happy' ? 'pop' : 'shake'}
        />
        <p className="lcd-text">{hatchFrame === 'happy' ? '!!!' : 'crack... crack...'}</p>
      </div>
    );
  } else {
    controls = { onConfirm: createPet, confirmLabel: 'Name your pet' };
    screen = (
      <div className="lcd-center">
        <PixelSprite name="happy" size={7} label="Your new pet" className="bob" />
        <p className="lcd-text">It's alive! Name me?</p>
      </div>
    );
  }

  return (
    <div className="layout">
      <Device ghost={false} controls={controls}>
        {screen}
      </Device>

      <section className="panel" aria-label="Setup">
        {stage === 'intro' && (
          <>
            <h2>Bring something back to life</h2>
            <p>
              Hatch a tiny creature and pick up to three real-life habits. Every check-in feeds it. Neglect it and it
              turns into a ghost — three good days in a row bring it back.
            </p>
            <button className="btn btn--primary" onClick={() => (sfx.click(), setStage('pick'))}>
              Start a new life
            </button>
          </>
        )}

        {stage === 'pick' && (
          <>
            <h2>Choose 1–3 habits</h2>
            <div className="chips">
              {options.map((h, i) => {
                const on = picked.some((p) => p.id === h.id);
                return (
                  <button
                    key={h.id}
                    className={`chip ${on ? 'chip--on' : ''} ${i === cursor ? 'chip--cursor' : ''}`}
                    aria-pressed={on}
                    onClick={() => (setCursor(i), togglePick(h))}
                  >
                    {h.emoji} {h.label}
                  </button>
                );
              })}
            </div>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                const label = custom.trim();
                if (!label || picked.length >= MAX_HABITS) return;
                togglePick({ id: `custom-${newId()}`, label: label.slice(0, 24), emoji: '⭐' });
                setCustom('');
              }}
            >
              <input
                className="input"
                placeholder="Custom habit (e.g. Practice guitar)"
                value={custom}
                maxLength={24}
                onChange={(e) => setCustom(e.target.value)}
                aria-label="Custom habit name"
              />
              <button className="btn" disabled={!custom.trim() || picked.length >= MAX_HABITS}>
                Add
              </button>
            </form>
            {picked.some((p) => p.id.startsWith('custom-')) && (
              <p className="muted">
                Custom: {picked.filter((p) => p.id.startsWith('custom-')).map((p) => p.label).join(', ')}
              </p>
            )}
            <button
              className="btn btn--primary"
              disabled={picked.length === 0}
              onClick={() => (sfx.click(), setStage('hatch'))}
            >
              Hatch my egg ({picked.length}/3)
            </button>
          </>
        )}

        {stage === 'hatch' && (
          <>
            <h2>Hatching…</h2>
            <button className="btn" onClick={() => setStage('name')}>
              Skip animation
            </button>
          </>
        )}

        {stage === 'name' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createPet();
            }}
          >
            <h2>Name your creature</h2>
            <input
              className="input"
              autoFocus
              placeholder="Boo"
              maxLength={12}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label="Pet name"
            />
            <button className="btn btn--primary">Welcome to the world</button>
          </form>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pet screen                                                         */
/* ------------------------------------------------------------------ */

function PetScreen({
  save,
  update,
  tick,
  onError,
}: {
  save: SaveData;
  update: (fn: (s: SaveData) => SaveData) => void;
  tick: number;
  onError: (msg: string | null) => void;
}) {
  const pet = save.pet!;
  const tz = tzOffsetMinutes();
  const [cursor, setCursor] = useState(0);
  const [lastEvent, setLastEvent] = useState<VoiceContext['lastEvent']>('hatch');
  const [lastHabitId, setLastHabitId] = useState<string | null>(null);

  const now = useMemo(
    () => effectiveNow(pet.log, save.timeOffsetMs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pet.log, save.timeOffsetMs, tick],
  );
  const result = useMemo(() => computePetState(pet.log, now, tz), [pet.log, now, tz]);
  const checked = useMemo(() => todaysCheckIns(pet.log, now, tz), [pet.log, now, tz]);

  // Ghost / resurrection transition sounds.
  const wasAlive = useRef<boolean | null>(null);
  const alive = !isEngineError(result) && result.alive;
  useEffect(() => {
    if (wasAlive.current !== null && wasAlive.current !== alive) {
      if (alive) sfx.resurrect();
      else sfx.ghost();
      setLastEvent(null);
    }
    wasAlive.current = alive;
  }, [alive]);

  if (isEngineError(result)) {
    return (
      <div className="panel">
        <h2>Something went wrong with this pet's history.</h2>
        <p className="muted">{result.reason}</p>
        <button className="btn" onClick={() => update((s) => ({ ...s, pet: null }))}>
          Start over
        </button>
      </div>
    );
  }
  const state: PetState = result;

  const append = (ev: PetEvent): boolean => {
    const candidate = [...pet.log, ev];
    const check = computePetState(candidate, effectiveNow(candidate, save.timeOffsetMs), tz);
    if (isEngineError(check)) {
      onError(`That didn't work: ${check.reason}`);
      return false;
    }
    onError(null);
    update((s) => (s.pet ? { ...s, pet: { ...s.pet, log: candidate } } : s));
    return true;
  };

  const toggleHabit = (h: HabitDef) => {
    const ts = effectiveNow(pet.log, save.timeOffsetMs);
    const existing = checked.get(h.id);
    if (existing) {
      if (append({ type: 'Reversal', ts, reversesCheckInId: existing })) {
        sfx.undo();
        setLastEvent('undo');
      }
    } else if (append({ type: 'CheckIn', ts, habitId: h.id, id: newId() })) {
      sfx.checkIn();
      setLastEvent('checkin');
      setLastHabitId(h.id);
    }
  };

  const togglePause = () => {
    const ts = effectiveNow(pet.log, save.timeOffsetMs);
    if (append(state.paused ? { type: 'Resume', ts } : { type: 'Pause', ts })) {
      sfx.click();
      setLastEvent(state.paused ? 'resume' : 'pause');
    }
  };

  const release = () => {
    if (!window.confirm(`Lay ${pet.name} to rest in the graveyard and start a new life?`)) return;
    const created = pet.log[0];
    update((s) => ({
      ...s,
      timeOffsetMs: 0,
      pet: null,
      graveyard: [
        {
          name: pet.name,
          habits: pet.habits,
          hatchedAt: created?.ts ?? now,
          endedAt: now,
          checkIns: countActiveCheckIns(pet.log),
          finalStats: state.stats,
          endedAsGhost: !state.alive,
        },
        ...s.graveyard,
      ],
    }));
  };

  const habits = pet.habits.filter((h) => state.activeHabitIds.includes(h.id));
  const sel = habits[Math.min(cursor, habits.length - 1)]!;
  const line: VoiceLine = templateLine({
    name: pet.name,
    state,
    habits,
    checkedToday: [...checked.keys()],
    totalCheckIns: countActiveCheckIns(pet.log),
    lastEvent,
    lastHabitId,
  });
  const mood = moodOf(state);
  const ghost = !state.alive;

  const controls: DeviceControls = {
    onLeft: () => (sfx.move(), setCursor((c) => (c + habits.length - 1) % habits.length)),
    onRight: () => (sfx.move(), setCursor((c) => (c + 1) % habits.length)),
    onConfirm: () => toggleHabit(sel),
    leftLabel: 'Previous habit',
    rightLabel: 'Next habit',
    confirmLabel: checked.has(sel.id) ? `Undo ${sel.label}` : `Check in ${sel.label}`,
  };

  return (
    <div className={`layout ${ghost ? 'layout--ghost' : ''}`}>
      <Device ghost={ghost} controls={controls}>
        <div className="lcd-pet">
          <div className="lcd-top">
            <span>{pet.name.toUpperCase()}</span>
            <span>{ghost ? `👻 ${state.streak.currentStreak}/3` : state.paused ? 'PAUSED' : `HP ${Math.round(state.stats.health)}`}</span>
          </div>
          <PixelSprite
            name={mood}
            size={7}
            label={`${pet.name} looks ${mood}`}
            className={ghost ? 'float' : state.paused ? '' : 'bob'}
          />
          <p className="lcd-text lcd-speech">{line.message}</p>
          <div className="lcd-habit">
            ◀ {sel.emoji} {sel.label} {checked.has(sel.id) ? '✓' : '·'} ▶
          </div>
        </div>
      </Device>

      <section className="panel" aria-label="Pet status">
        {ghost ? (
          <div className="ghost-card">
            <h2>{pet.name} became a ghost</h2>
            <p>
              Complete <strong>all your habits</strong> for 3 days in a row to bring {pet.name} back. Progress:{' '}
              <strong>{state.streak.currentStreak}/3</strong> days. Resurrection happens at midnight after the third
              full day.
            </p>
          </div>
        ) : (
          <Stats state={state} />
        )}

        <h3>Today&apos;s habits</h3>
        <ul className="habits">
          {habits.map((h, i) => {
            const done = checked.has(h.id);
            return (
              <li key={h.id}>
                <button
                  className={`habit ${done ? 'habit--done' : ''} ${h.id === sel.id ? 'habit--sel' : ''}`}
                  aria-pressed={done}
                  onClick={() => (setCursor(i), toggleHabit(h))}
                >
                  <span>
                    {h.emoji} {h.label}
                  </span>
                  <span>{done ? '✓ Done · undo' : 'Check in'}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="row">
          <button className="btn" onClick={togglePause} aria-pressed={state.paused}>
            {state.paused ? '▶ Resume' : '⏸ Pause (vacation mode)'}
          </button>
          <button className="btn btn--ghost" onClick={release}>
            Start a new life
          </button>
        </div>

        <TimeMachine
          offsetMs={save.timeOffsetMs}
          setOffset={(ms) => update((s) => ({ ...s, timeOffsetMs: ms }))}
        />
      </section>
    </div>
  );
}

function Stats({ state }: { state: PetState }) {
  const rows: [string, number][] = [
    ['Food', state.stats.hunger],
    ['Happiness', state.stats.happiness],
    ['Health', state.stats.health],
    ['Energy', state.stats.energy],
  ];
  return (
    <div className="stats">
      {rows.map(([label, v]) => (
        <div key={label} className="stat">
          <span>{label}</span>
          <div className="bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)}>
            <div className={`bar__fill ${v < 30 ? 'bar__fill--low' : ''}`} style={{ width: `${v}%` }} />
          </div>
          <span className="stat__num">{Math.round(v)}</span>
        </div>
      ))}
      {state.streak.currentStreak > 0 && <p className="muted">🔥 {state.streak.currentStreak}-day full-habit streak</p>}
    </div>
  );
}

/** Demo-only: moves the engine's query time forward to show decay, ghosts and resurrection without waiting days. */
function TimeMachine({ offsetMs, setOffset }: { offsetMs: number; setOffset: (ms: number) => void }) {
  const H = 3_600_000;
  const hours = Math.round(offsetMs / H);
  return (
    <details className="timemachine">
      <summary>⏳ Demo time machine {hours > 0 ? `(+${hours}h)` : ''}</summary>
      <p className="muted">
        The engine is a pure function of time, so we can ask it about the future. Check-ins you make are stamped at the
        shifted time.
      </p>
      <div className="row">
        {[
          ['+1h', H],
          ['+6h', 6 * H],
          ['+1 day', 24 * H],
          ['+3 days', 72 * H],
        ].map(([label, ms]) => (
          <button key={label} className="btn btn--small" onClick={() => setOffset(offsetMs + (ms as number))}>
            {label}
          </button>
        ))}
        <button className="btn btn--small" onClick={() => setOffset(0)} disabled={offsetMs === 0}>
          Real time
        </button>
      </div>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Graveyard                                                          */
/* ------------------------------------------------------------------ */

function Graveyard({ save }: { save: SaveData }) {
  if (save.graveyard.length === 0) {
    return (
      <div className="panel panel--center">
        <PixelSprite name="ghost" size={6} label="" className="float" />
        <h2>The graveyard is quiet</h2>
        <p className="muted">Pets you lay to rest will be remembered here, with their whole story.</p>
      </div>
    );
  }
  const fmt = (ts: number) => new Date(ts).toLocaleDateString();
  return (
    <section className="graves" aria-label="Graveyard">
      {save.graveyard.map((g, i) => (
        <article key={i} className="grave">
          <div className="grave__stone">
            <PixelSprite name={g.endedAsGhost ? 'ghost' : 'happy'} size={4} label="" />
            <h3>{g.name}</h3>
            <p className="grave__dates">
              {fmt(g.hatchedAt)} – {fmt(g.endedAt)}
            </p>
          </div>
          <p className="muted">{g.habits.map((h) => `${h.emoji} ${h.label}`).join(' · ')}</p>
          <p>
            {g.checkIns} check-ins · {g.endedAsGhost ? 'rested as a ghost' : 'retired happy'}
          </p>
          <p className="grave__epitaph">
            “{g.checkIns >= 10 ? `We did ${g.checkIns} good things together.` : g.checkIns > 0 ? 'Small steps still count.' : 'We barely met. Next time.'}”
          </p>
        </article>
      ))}
    </section>
  );
}
