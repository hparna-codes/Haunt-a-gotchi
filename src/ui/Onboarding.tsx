import { useEffect, useState } from 'react';
import { MAX_HABITS, type PetEvent } from '../engine';
import { Device, type DeviceControls } from './Device';
import { Icon } from './icons';
import { HabitIcon, PixelSprite, type SpriteName } from './sprites';
import { sfx } from './sound';
import { HABIT_PRESETS, newId, type HabitDef } from './store';
import type { Update } from './usePet';

export type Stage = 'intro' | 'pick' | 'hatch' | 'name';

export function Onboarding({ stage, setStage, update }: { stage: Stage; setStage: (s: Stage) => void; update: Update }) {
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

