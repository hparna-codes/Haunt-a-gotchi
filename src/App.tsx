import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computePetState, isEngineError, MAX_HABITS, type PetEvent, type PetState } from './engine';
import { templateLine, type VoiceEvent } from './ai/dialogue';
import { Device, type DeviceControls } from './ui/Device';
import { Icon, type IconName } from './ui/icons';
import { Pet, type Reaction } from './ui/Pet';
import { HabitIcon, PixelSprite, type SpriteName } from './ui/sprites';
import { setMusicEnabled, setSoundEnabled, sfx } from './ui/sound';
import {
  buildMemory,
  countActiveCheckIns,
  effectiveNow,
  HABIT_PRESETS,
  loadSave,
  newId,
  todaysCheckIns,
  tzOffsetMinutes,
  writeSave,
  type HabitDef,
  type SaveData,
} from './ui/store';

type Stage = 'intro' | 'pick' | 'hatch' | 'name';
type Tab = 'pet' | 'graveyard';
type ToastKind = 'success' | 'info' | 'error' | 'ghost';
interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
}
type Notify = (kind: ToastKind, text: string) => void;
type Update = (fn: (s: SaveData) => SaveData) => void;

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [stage, setStage] = useState<Stage>('intro');
  const [tab, setTab] = useState<Tab>('pet');
  const [tick, setTick] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [ghostMode, setGhostMode] = useState(false);

  useEffect(() => writeSave(save), [save]);
  useEffect(() => setSoundEnabled(save.sound), [save.sound]);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Music needs a user gesture before browsers allow audio.
  useEffect(() => {
    if (!save.music) {
      setMusicEnabled(false);
      return;
    }
    const start = () => setMusicEnabled(true, ghostMode);
    if (navigator.userActivation?.hasBeenActive) {
      start();
      return;
    }
    window.addEventListener('pointerdown', start, { once: true });
    return () => window.removeEventListener('pointerdown', start);
  }, [save.music, ghostMode]);

  const update: Update = useCallback((fn) => setSave((s) => fn(s)), []);
  const notify: Notify = useCallback((kind, text) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-1), { id, kind, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800);
  }, []);

  const switchTab = (t: Tab) => {
    sfx.press();
    setTab(t);
  };
  const graveCount = save.graveyard.length;

  return (
    <div className={`app ${ghostMode ? 'app--ghost' : ''}`}>
      <div className="ambient" aria-hidden="true" />
      <header className="topbar">
        <div className="logo">
          <PixelSprite name="ghost" size={3} label="" className="logo__sprite" />
          <div>
            <h1>Haunt-a-Gotchi</h1>
            <p>Your habits are alive. Your ghost remembers.</p>
          </div>
        </div>
        <nav className="tabs" aria-label="Main">
          <button className={`tab ${tab === 'pet' ? 'is-active' : ''}`} onClick={() => switchTab('pet')}>
            <Icon name="paw" size={16} /> My Pet
          </button>
          <button
            className={`tab ${tab === 'graveyard' ? 'is-active' : ''} ${graveCount > 0 ? 'tab--haunted' : ''}`}
            onClick={() => switchTab('graveyard')}
          >
            <Icon name="tombstone" size={16} /> Graveyard
            {graveCount > 0 && <span className="badge">{graveCount}</span>}
          </button>
          <span className="tabs__sep" aria-hidden="true" />
          <ToggleButton
            on={save.sound}
            icon={save.sound ? 'volume' : 'volumeOff'}
            label="Sound effects"
            onClick={() => update((s) => ({ ...s, sound: !s.sound }))}
          />
          <ToggleButton
            on={save.music}
            icon="music"
            label="Ambient music"
            onClick={() => update((s) => ({ ...s, music: !s.music }))}
          />
        </nav>
      </header>

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
            <Icon name={t.kind === 'error' ? 'x' : t.kind === 'ghost' ? 'ghost' : t.kind === 'success' ? 'sparkles' : 'info'} size={16} />
            {t.text}
          </div>
        ))}
      </div>

      <main key={tab} className="view">
        {tab === 'graveyard' ? (
          <Graveyard save={save} onAdopt={() => switchTab('pet')} />
        ) : save.pet ? (
          <PetScreen save={save} update={update} tick={tick} notify={notify} onGhostChange={setGhostMode} />
        ) : (
          <Onboarding stage={stage} setStage={setStage} update={update} />
        )}
      </main>

      <footer className="foot">
        Inspired by 1990s virtual pets · original pixel art &amp; synth sounds · engine built spec-first with Kiro
      </footer>
    </div>
  );
}

function ToggleButton({ on, icon, label, onClick }: { on: boolean; icon: IconName; label: string; onClick: () => void }) {
  return (
    <button className={`tab tab--icon ${on ? 'is-on' : ''}`} aria-pressed={on} aria-label={label} title={label} onClick={onClick}>
      <Icon name={icon} size={16} />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Onboarding: intro → pick habits → hatch → name                      */
/* ------------------------------------------------------------------ */

function Onboarding({ stage, setStage, update }: { stage: Stage; setStage: (s: Stage) => void; update: Update }) {
  const [cursor, setCursor] = useState(0);
  const [picked, setPicked] = useState<HabitDef[]>([]);
  const [custom, setCustom] = useState('');
  const [hatchFrame, setHatchFrame] = useState<SpriteName>('egg');
  const [name, setName] = useState('');

  const options = HABIT_PRESETS;
  const togglePick = (h: HabitDef) => {
    setPicked((p) => {
      if (p.some((x) => x.id === h.id)) {
        sfx.undo();
        return p.filter((x) => x.id !== h.id);
      }
      if (p.length >= MAX_HABITS) {
        sfx.error();
        return p;
      }
      sfx.press();
      return [...p, h];
    });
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
          ['excited', 3000],
        ];
    const timers = steps.map(([frame, at]) =>
      window.setTimeout(() => {
        setHatchFrame(frame);
        if (frame === 'excited' || frame === 'happy') sfx.hatch();
        else sfx.shake();
      }, at),
    );
    const done = window.setTimeout(() => setStage('name'), reduce ? 400 : 3900);
    return () => [...timers, done].forEach((t) => window.clearTimeout(t));
  }, [stage, setStage]);

  const createPet = () => {
    const petName = name.trim() || 'Boo';
    const log: PetEvent[] = [{ type: 'PetCreated', ts: Date.now(), habitIds: picked.map((h) => h.id) }];
    sfx.hatch();
    update((s) => ({ ...s, timeOffsetMs: 0, pet: { name: petName, habits: picked, log, lives: { ghosted: 0, resurrected: 0 } } }));
  };

  let controls: DeviceControls = {};
  let screen: JSX.Element;

  if (stage === 'intro') {
    controls = { onConfirm: () => (sfx.press(), setStage('pick')), confirmLabel: 'Start a new life' };
    screen = (
      <div className="lcd-center screen-in">
        <PixelSprite name="egg" size={7} label="A mysterious egg" className="wobble" />
        <p className="lcd-text">Something is waiting...</p>
        <p className="lcd-hint blink-slow">PRESS OK TO BEGIN</p>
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
      <div className="lcd-center" key={current.id}>
        <p className="lcd-hint">PICK UP TO 3 HABITS  {picked.length}/3</p>
        <div className={`lcd-pick ${chosen ? 'lcd-pick--on' : ''} screen-in`}>
          <HabitIcon habitId={current.id} size={6} />
        </div>
        <p className="lcd-text">
          {chosen ? '> ' : ''}
          {current.label}
          {chosen ? ' <' : ''}
        </p>
        <p className="lcd-hint">{`< > BROWSE   OK ${chosen ? 'REMOVE' : 'CHOOSE'}`}</p>
      </div>
    );
  } else if (stage === 'hatch') {
    screen = (
      <div className="lcd-center">
        <PixelSprite
          name={hatchFrame}
          size={7}
          label="The egg is hatching"
          className={hatchFrame === 'excited' ? 'pop' : 'shake'}
        />
        <p className="lcd-text">{hatchFrame === 'excited' ? '!!!' : 'crack... crack...'}</p>
      </div>
    );
  } else {
    controls = { onConfirm: createPet, confirmLabel: 'Name your pet' };
    screen = (
      <div className="lcd-center screen-in">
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
          <div className="screen-in">
            <p className="eyebrow">A new life</p>
            <h2>Bring something back to life</h2>
            <p className="lead">
              Hatch a tiny creature and pick up to three real-life habits. Every check-in feeds it. Neglect it and it
              turns into a ghost — three full days in a row bring it back.
            </p>
            <ul className="steps">
              <li><Icon name="sprout" size={16} /> Pick 1–3 habits you actually want to keep</li>
              <li><Icon name="check" size={16} /> Check in each day to keep your pet thriving</li>
              <li><Icon name="ghost" size={16} /> Miss too long? Your ghost waits for you</li>
            </ul>
            <button className="btn btn--primary" onClick={() => (sfx.press(), setStage('pick'))}>
              <Icon name="sparkles" size={16} /> Start a new life
            </button>
          </div>
        )}

        {stage === 'pick' && (
          <div className="screen-in">
            <p className="eyebrow">Step 1 of 2</p>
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
                    <HabitIcon habitId={h.id} size={2} /> {h.label}
                    {on && <Icon name="check" size={14} />}
                  </button>
                );
              })}
              {picked
                .filter((p) => p.id.startsWith('custom-'))
                .map((h) => (
                  <button key={h.id} className="chip chip--on" aria-pressed onClick={() => togglePick(h)}>
                    <HabitIcon habitId={h.id} size={2} /> {h.label} <Icon name="x" size={14} />
                  </button>
                ))}
            </div>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                const label = custom.trim();
                if (!label || picked.length >= MAX_HABITS) return;
                togglePick({ id: `custom-${newId()}`, label: label.slice(0, 24), emoji: '' });
                setCustom('');
              }}
            >
              <input
                className="input"
                placeholder="Or add your own (e.g. Practice guitar)"
                value={custom}
                maxLength={24}
                onChange={(e) => setCustom(e.target.value)}
                aria-label="Custom habit name"
              />
              <button className="btn" disabled={!custom.trim() || picked.length >= MAX_HABITS}>
                <Icon name="plus" size={16} /> Add
              </button>
            </form>
            <div className="picked-meter" aria-label={`${picked.length} of 3 habits chosen`}>
              {[0, 1, 2].map((i) => (
                <span key={i} className={i < picked.length ? 'is-on' : ''} />
              ))}
            </div>
            <button className="btn btn--primary" disabled={picked.length === 0} onClick={() => (sfx.press(), setStage('hatch'))}>
              Hatch my egg
            </button>
          </div>
        )}

        {stage === 'hatch' && (
          <div className="screen-in">
            <p className="eyebrow">Something is happening</p>
            <h2>Hatching…</h2>
            <p className="lead">Your habits: {picked.map((p) => p.label).join(', ')}.</p>
            <button className="btn" onClick={() => setStage('name')}>
              Skip animation
            </button>
          </div>
        )}

        {stage === 'name' && (
          <form
            className="screen-in"
            onSubmit={(e) => {
              e.preventDefault();
              createPet();
            }}
          >
            <p className="eyebrow">Step 2 of 2</p>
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
  notify,
  onGhostChange,
}: {
  save: SaveData;
  update: Update;
  tick: number;
  notify: Notify;
  onGhostChange: (ghost: boolean) => void;
}) {
  const pet = save.pet!;
  const tz = tzOffsetMinutes();
  const [cursor, setCursor] = useState(0);
  const [event, setEvent] = useState<VoiceEvent>('hatch');
  const [eventHabitId, setEventHabitId] = useState<string | null>(null);
  const [reaction, setReaction] = useState<Reaction>(null);
  const [burst, setBurst] = useState<string | null>(null);
  const [litLantern, setLitLantern] = useState<number | null>(null);
  const busy = useRef(false);
  const reactionTimer = useRef<number>();

  const now = useMemo(
    () => effectiveNow(pet.log, save.timeOffsetMs),
    // `tick` re-reads the wall clock periodically.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pet.log, save.timeOffsetMs, tick],
  );
  const result = useMemo(() => computePetState(pet.log, now, tz), [pet.log, now, tz]);
  const checked = useMemo(() => todaysCheckIns(pet.log, now, tz), [pet.log, now, tz]);
  const memory = useMemo(() => buildMemory(pet, now, tz), [pet, now, tz]);

  const react = useCallback((r: Reaction, ms: number) => {
    window.clearTimeout(reactionTimer.current);
    setReaction(r);
    reactionTimer.current = window.setTimeout(() => setReaction(null), ms);
  }, []);
  useEffect(() => () => window.clearTimeout(reactionTimer.current), []);
  // Reaction lines fade back to idle chatter after a few seconds (or when time jumps).
  useEffect(() => {
    if (!event) return;
    const id = window.setTimeout(() => setEvent(null), 6000);
    return () => window.clearTimeout(id);
  }, [event, eventHabitId]);
  useEffect(() => setEvent((e) => (e === 'resurrected' || e === 'milestone' ? e : null)), [save.timeOffsetMs]);

  // Life transitions (ghost / resurrection) and ghost milestones.
  const alive = !isEngineError(result) && result.alive;
  const ghostStreak = !isEngineError(result) && !result.alive ? result.streak.currentStreak : 0;
  const prev = useRef<{ alive: boolean; streak: number } | null>(null);
  useEffect(() => {
    onGhostChange(!alive);
    const p = prev.current;
    prev.current = { alive, streak: ghostStreak };
    if (!p) return;
    if (p.alive && !alive) {
      sfx.ghost();
      setEvent(null);
      notify('ghost', `${pet.name} became a ghost. Three full days bring them back.`);
      update((s) => (s.pet ? { ...s, pet: { ...s.pet, lives: { ghosted: (s.pet.lives?.ghosted ?? 0) + 1, resurrected: s.pet.lives?.resurrected ?? 0 } } } : s));
    } else if (!p.alive && alive) {
      sfx.resurrect();
      setEvent('resurrected');
      react('celebrate', 3200);
      notify('success', `${pet.name} is alive again!`);
      update((s) => (s.pet ? { ...s, pet: { ...s.pet, lives: { ghosted: s.pet.lives?.ghosted ?? 0, resurrected: (s.pet.lives?.resurrected ?? 0) + 1 } } } : s));
    } else if (!alive && ghostStreak > p.streak) {
      sfx.milestone();
      setEvent('milestone');
      setLitLantern(ghostStreak - 1);
      window.setTimeout(() => setLitLantern(null), 1600);
      notify('ghost', `Lantern ${ghostStreak} of 3 lit.`);
    }
  }, [alive, ghostStreak, pet.name, notify, onGhostChange, react, update]);
  useEffect(() => () => onGhostChange(false), [onGhostChange]);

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
  const ghost = !state.alive;
  const habits = pet.habits.filter((h) => state.activeHabitIds.includes(h.id));
  const sel = habits[Math.min(cursor, habits.length - 1)]!;
  const doneCount = habits.filter((h) => checked.has(h.id)).length;

  const append = (ev: PetEvent): boolean => {
    const candidate = [...pet.log, ev];
    const check = computePetState(candidate, effectiveNow(candidate, save.timeOffsetMs), tz);
    if (isEngineError(check)) {
      sfx.error();
      notify('error', `That didn't work: ${check.reason}`);
      return false;
    }
    update((s) => (s.pet ? { ...s, pet: { ...s.pet, log: candidate } } : s));
    return true;
  };

  const toggleHabit = (h: HabitDef) => {
    if (busy.current) return; // guards double-clicks; the engine also rejects duplicate check-ins
    busy.current = true;
    window.setTimeout(() => (busy.current = false), 300);
    const ts = effectiveNow(pet.log, save.timeOffsetMs);
    const existing = checked.get(h.id);
    if (existing) {
      if (append({ type: 'Reversal', ts, reversesCheckInId: existing })) {
        sfx.undo();
        setEvent('undo');
        notify('info', `Undid "${h.label}".`);
      }
      return;
    }
    if (append({ type: 'CheckIn', ts, habitId: h.id, id: newId() })) {
      const all = doneCount + 1 === habits.length;
      if (all) sfx.allDone();
      else sfx.checkIn(habits.indexOf(h));
      setEvent(all ? 'allDone' : 'checkin');
      setEventHabitId(h.id);
      setBurst(h.id);
      window.setTimeout(() => setBurst(null), 900);
      if (!ghost) react('excited', 1800);
      notify('success', ghost ? `"${h.label}" counts toward bringing ${pet.name} back.` : all ? 'Every habit done today!' : `"${h.label}" done.`);
    }
  };

  const togglePause = () => {
    const ts = effectiveNow(pet.log, save.timeOffsetMs);
    if (append(state.paused ? { type: 'Resume', ts } : { type: 'Pause', ts })) {
      sfx.press();
      setEvent(state.paused ? 'resume' : 'pause');
      notify('info', state.paused ? 'Welcome back! Stats are moving again.' : 'Paused. Nothing drains while you are away.');
    }
  };

  const release = () => {
    if (!window.confirm(`Lay ${pet.name} to rest in the graveyard and start a new life?`)) return;
    sfx.ghost();
    update((s) => ({
      ...s,
      timeOffsetMs: 0,
      pet: null,
      graveyard: [
        {
          name: pet.name,
          habits: pet.habits,
          hatchedAt: pet.log[0]?.ts ?? now,
          endedAt: now,
          checkIns: countActiveCheckIns(pet.log),
          finalStats: state.stats,
          endedAsGhost: ghost,
        },
        ...s.graveyard,
      ],
    }));
  };

  const poke = () => {
    sfx.chirp();
    setEvent('poke');
    if (!ghost) react('excited', 900);
  };

  const line = templateLine({ name: pet.name, state, habits, checkedToday: [...checked.keys()], memory, event, eventHabitId });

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
            <span>{ghost ? `GHOST ${state.streak.currentStreak}/3` : state.paused ? 'PAUSED' : `HP ${Math.round(state.stats.health)}`}</span>
          </div>
          <button className="lcd-petbtn" onClick={poke} aria-label={`Pet ${pet.name}`}>
            <Pet state={state} reaction={reaction} name={pet.name} />
          </button>
          <p className="lcd-text lcd-speech" key={line.message}>
            {line.message}
          </p>
          <div className="lcd-habits">
            {habits.map((h) => (
              <span key={h.id} className={`lcd-chip ${checked.has(h.id) ? 'is-done' : ''} ${h.id === sel.id ? 'is-sel' : ''}`}>
                <HabitIcon habitId={h.id} size={2} />
              </span>
            ))}
            <span className="lcd-sel">{sel.label.toUpperCase()}</span>
          </div>
        </div>
      </Device>

      <section className="panel" aria-label="Pet status">
        {ghost ? (
          <div className="ghost-card">
            <p className="eyebrow eyebrow--ghost">Haunted</p>
            <h2>{pet.name} is a ghost — but remembers you</h2>
            <p className="lead">
              Complete <strong>every habit</strong> on 3 days in a row. Each full day lights a lantern; after the third,{' '}
              {pet.name} comes back at midnight.
            </p>
            <div className="lanterns" role="img" aria-label={`${state.streak.currentStreak} of 3 lanterns lit`}>
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className={`lantern ${i < state.streak.currentStreak ? 'is-lit' : ''} ${litLantern === i ? 'is-new' : ''}`}
                >
                  <span className="lantern__flame" />
                  <span className="lantern__label">Day {i + 1}</span>
                </div>
              ))}
            </div>
            <p className="muted">
              Today: {doneCount}/{habits.length} habits{doneCount === habits.length ? ' — this day will count at midnight.' : '.'}
            </p>
          </div>
        ) : (
          <div className="status">
            <ProgressRing done={doneCount} total={habits.length} />
            <Stats state={state} />
          </div>
        )}

        <h3>Today&apos;s habits</h3>
        <ul className="habits">
          {habits.map((h, i) => {
            const done = checked.has(h.id);
            return (
              <li key={h.id}>
                <button
                  className={`habit ${done ? 'habit--done' : ''} ${h.id === sel.id ? 'habit--sel' : ''} ${burst === h.id ? 'habit--burst' : ''}`}
                  aria-pressed={done}
                  aria-label={done ? `${h.label}: done. Click to undo.` : `Check in ${h.label}`}
                  onClick={() => (setCursor(i), toggleHabit(h))}
                >
                  <span className="habit__icon">
                    <HabitIcon habitId={h.id} size={3} />
                  </span>
                  <span className="habit__label">{h.label}</span>
                  <span className="habit__count">{memory.perHabit[h.id] ?? 0}×</span>
                  <span className="habit__state">
                    {done ? (
                      <>
                        <span className="habit__check">
                          <Icon name="check" size={14} />
                        </span>
                        <span className="habit__undo">
                          <Icon name="undo" size={14} /> Undo
                        </span>
                      </>
                    ) : (
                      'Check in'
                    )}
                  </span>
                  {burst === h.id && (
                    <span className="burst" aria-hidden="true">
                      {Array.from({ length: 8 }, (_, k) => (
                        <i key={k} style={{ '--k': k } as React.CSSProperties} />
                      ))}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="row">
          <button className="btn" onClick={togglePause} aria-pressed={state.paused}>
            <Icon name={state.paused ? 'play' : 'pause'} size={16} />
            {state.paused ? 'Resume' : 'Vacation mode'}
          </button>
          <button className="btn btn--quiet" onClick={release}>
            <Icon name="tombstone" size={16} /> Start a new life
          </button>
        </div>

        <TimeMachine offsetMs={save.timeOffsetMs} setOffset={(ms) => update((s) => ({ ...s, timeOffsetMs: ms }))} />
      </section>
    </div>
  );
}

function ProgressRing({ done, total }: { done: number; total: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const frac = total === 0 ? 0 : done / total;
  return (
    <div className={`ring ${frac === 1 ? 'ring--full' : ''}`} role="img" aria-label={`${done} of ${total} habits done today`}>
      <svg viewBox="0 0 84 84" width="84" height="84">
        <circle cx="42" cy="42" r={r} className="ring__track" />
        <circle cx="42" cy="42" r={r} className="ring__fill" strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />
      </svg>
      <div className="ring__text">
        <strong>
          {done}/{total}
        </strong>
        <span>today</span>
      </div>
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
      {state.streak.currentStreak > 0 && (
        <p className="streak">
          <Icon name="flame" size={14} /> {state.streak.currentStreak}-day full-habit streak
        </p>
      )}
    </div>
  );
}

/** Demo-only: moves the engine's query time forward to show decay, ghosts and resurrection without waiting days. */
function TimeMachine({ offsetMs, setOffset }: { offsetMs: number; setOffset: (ms: number) => void }) {
  const H = 3_600_000;
  const hours = Math.round(offsetMs / H);
  return (
    <details className="timemachine">
      <summary>
        <Icon name="hourglass" size={14} /> Demo time machine {hours > 0 ? <span className="pill">+{hours}h</span> : null}
      </summary>
      <p className="muted">
        The engine is a pure function of time, so we can ask it about the future. Check-ins you make are stamped at the
        shifted time.
      </p>
      <div className="row">
        {(
          [
            ['+1h', H],
            ['+6h', 6 * H],
            ['+1 day', 24 * H],
            ['+3 days', 72 * H],
          ] as const
        ).map(([label, ms]) => (
          <button key={label} className="btn btn--small" onClick={() => (sfx.press(), setOffset(offsetMs + ms))}>
            {label}
          </button>
        ))}
        <button className="btn btn--small btn--quiet" onClick={() => setOffset(0)} disabled={offsetMs === 0}>
          Real time
        </button>
      </div>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Graveyard                                                          */
/* ------------------------------------------------------------------ */

function Graveyard({ save, onAdopt }: { save: SaveData; onAdopt: () => void }) {
  if (save.graveyard.length === 0) {
    return (
      <div className="panel panel--center screen-in">
        <div className="empty-grave">
          <PixelSprite name="ghost" size={6} label="" className="float" />
          <div className="empty-grave__mist" aria-hidden="true" />
        </div>
        <h2>The graveyard is quiet</h2>
        <p className="muted">Pets you lay to rest are remembered here, with their whole story. Nobody has been laid to rest yet.</p>
        <button className="btn" onClick={onAdopt}>
          <Icon name="paw" size={16} /> Back to my pet
        </button>
      </div>
    );
  }
  const fmt = (ts: number) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return (
    <section className="graves" aria-label="Graveyard">
      {save.graveyard.map((g, i) => (
        <article key={i} className="grave screen-in" style={{ animationDelay: `${i * 60}ms` }}>
          <div className="grave__stone">
            <PixelSprite name={g.endedAsGhost ? 'ghost' : 'happy'} size={4} label="" />
            <h3>{g.name}</h3>
            <p className="grave__dates">
              {fmt(g.hatchedAt)} – {fmt(g.endedAt)}
            </p>
          </div>
          <div className="grave__habits">
            {g.habits.map((h) => (
              <span key={h.id} className="grave__habit">
                <HabitIcon habitId={h.id} size={2} /> {h.label}
              </span>
            ))}
          </div>
          <p className="muted">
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
