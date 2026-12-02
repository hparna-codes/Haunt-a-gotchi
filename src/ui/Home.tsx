import type { PetState } from '../engine';
import { Icon } from './icons';
import { Pet, expressionOf } from './Pet';
import { Scene } from './Scene';
import { HabitIcon, PixelSprite } from './sprites';
import { sfx } from './sound';
import { COINS_PER_CHECKIN } from './shop';
import { tzOffsetMinutes, type SaveData } from './store';
import type { PetController } from './usePet';

const MOOD_LABEL: Record<string, string> = {
  happy: 'Happy',
  hopeful: 'Hopeful',
  sleepy: 'Sleepy',
  sassy: 'Cheeky',
  spooky: 'Spooky',
};

function localHour(now: number): number {
  const d = new Date(now + tzOffsetMinutes() * 60_000);
  return d.getUTCHours();
}
function localMonth(now: number): number {
  return new Date(now + tzOffsetMinutes() * 60_000).getUTCMonth();
}

const ago = (at: number) => {
  const s = Math.round((Date.now() - at) / 1000);
  return s < 10 ? 'Just now' : s < 60 ? `${s}s ago` : `${Math.round(s / 60)}m ago`;
};

export function Home({ c, save }: { c: PetController; save: SaveData }) {
  const { state, pet, memory } = c;
  const ghost = !state.alive;
  const expr = expressionOf(state, c.reaction);
  const walking = expr === 'happy';
  const doneCount = c.habits.filter((h) => c.checked.has(h.id)).length;

  const onObject = (what: string) => {
    c.poke();
    if (what === 'ball') sfx.move();
  };

  return (
    <div className="home">
      <section className={`sanctuary handheld ${ghost ? 'handheld--ghost' : ''}`} aria-label="Pet sanctuary">
        <div className="handheld__top" aria-hidden="true">
          <span className="handheld__screw" />
          <span className="handheld__label">HAUNT·A·GOTCHI <em>ARCADE EDITION</em></span>
          <span className={`handheld__led ${ghost ? 'is-ghost' : ''}`} />
          <span className="handheld__screw" />
        </div>
        <div className="handheld__screen">
        <Scene
          scene={save.shop.scene}
          ghost={ghost}
          hour={localHour(c.now)}
          month={localMonth(c.now)}
          daySeed={memory.today}
          onObject={onObject}
        >
          <button className={`stage-pet ${walking ? 'is-walking' : ''}`} onClick={c.poke} aria-label={`Pet ${pet.name}`}>
            <Pet state={state} reaction={c.reaction} name={pet.name} size={9} accessory={save.shop.accessory} />
          </button>
        </Scene>
        <div className="sanctuary__hud">
          <div className="nameplate">
            <strong>{pet.name}</strong>
            <span>
              {ghost ? 'Ghost' : `Day ${memory.daysTogether + 1}`} · {memory.personality}
            </span>
          </div>
          {state.paused && <span className="hud-chip">Vacation mode</span>}
          {ghost && <span className="hud-chip hud-chip--ghost">Lanterns {state.streak.currentStreak}/3</span>}
        </div>
        </div>
        <div className="handheld__bottom" aria-hidden="true">
          <span>{"< > LOOK AROUND"}</span>
          <span className="handheld__grille">
            {Array.from({ length: 5 }, (_, i) => (
              <i key={i} />
            ))}
          </span>
          <span>TAP PET</span>
        </div>
      </section>

      <div className="home__side">
        <Companion c={c} />
        {ghost ? <Lanterns c={c} /> : <Attributes state={state} />}
      </div>

      <section className="panel quests" aria-label="Daily quests">
        <div className="quests__head">
          <div>
            <p className="eyebrow">Daily quests</p>
            <h2>
              {doneCount === c.habits.length ? 'All quests complete!' : `${doneCount} of ${c.habits.length} done today`}
            </h2>
          </div>
          <div className="quest-dots" aria-hidden="true">
            {c.habits.map((h) => (
              <span key={h.id} className={c.checked.has(h.id) ? 'is-on' : ''} />
            ))}
          </div>
        </div>
        <ul className="habits">
          {c.habits.map((h) => {
            const done = c.checked.has(h.id);
            return (
              <li key={h.id}>
                <button
                  className={`habit ${done ? 'habit--done' : ''} ${c.burst === h.id ? 'habit--burst' : ''}`}
                  aria-pressed={done}
                  aria-label={done ? `${h.label}: done. Click to undo.` : `Complete quest ${h.label}`}
                  onClick={() => c.toggleHabit(h)}
                >
                  <span className="habit__icon">
                    <HabitIcon habitId={h.id} size={3} />
                  </span>
                  <span className="habit__text">
                    <span className="habit__label">{h.label}</span>
                    <span className="habit__meta">Completed {memory.perHabit[h.id] ?? 0}× so far</span>
                  </span>
                  <span className={`reward ${done ? 'reward--claimed' : ''}`}>
                    <span className="coin" aria-hidden="true" />
                    {done ? 'Claimed' : `+${COINS_PER_CHECKIN}`}
                  </span>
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
                      'Complete'
                    )}
                  </span>
                  {c.burst === h.id && (
                    <span className="burst" aria-hidden="true">
                      {Array.from({ length: 10 }, (_, k) => (
                        <i key={k} style={{ '--k': k } as React.CSSProperties} />
                      ))}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Companion({ c }: { c: PetController }) {
  const [latest, ...older] = c.chat;
  const ghost = !c.state.alive;
  return (
    <section className={`panel companion ${ghost ? 'companion--ghost' : ''}`} aria-label={`${c.pet.name} says`}>
      <header className="companion__head">
        <span className="companion__avatar">
          <PixelSprite name={ghost ? 'ghost' : 'happy'} size={3} label="" />
        </span>
        <div>
          <strong>{c.pet.name}</strong>
          <span className="companion__sub">Your companion</span>
        </div>
        <span className={`mood mood--${c.line.mood}`}>{MOOD_LABEL[c.line.mood]}</span>
      </header>
      <div className="chat" aria-live="polite">
        {latest && (
          <div className="bubble bubble--new" key={latest.at}>
            <p>{latest.message}</p>
            <span>{c.pet.name} · {ago(latest.at)}</span>
          </div>
        )}
        {older.slice(0, 2).map((l) => (
          <div className="bubble bubble--old" key={l.at}>
            <p>{l.message}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const ATTRS = [
  { key: 'health', label: 'Health', color: 'var(--c-health)', icon: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'] },
  { key: 'hunger', label: 'Food', color: 'var(--c-food)', icon: ['...##..', '..####.', '..####.', '..###..', '.#.....', '#......'] },
  { key: 'happiness', label: 'Joy', color: 'var(--c-joy)', icon: ['.#####.', '#.#.#.#', '#######', '#.###.#', '##...##', '.#####.'] },
  { key: 'energy', label: 'Energy', color: 'var(--c-energy)', icon: ['...##..', '..##...', '.#####.', '...##..', '..##...', '.##....'] },
] as const;

function Attributes({ state }: { state: PetState }) {
  return (
    <section className="panel attrs" aria-label="Pet attributes">
      {ATTRS.map((a) => {
        const v = Math.round(state.stats[a.key]);
        const filled = Math.round(v / 10);
        return (
          <div key={a.key} className={`attr ${v < 30 ? 'attr--low' : ''}`} style={{ '--attr': a.color } as React.CSSProperties}>
            <svg className="attr__icon" viewBox="0 0 7 6" width={21} height={18} shapeRendering="crispEdges" aria-hidden="true">
              {a.icon.flatMap((row, y) =>
                [...row].map((ch, x) => (ch === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} /> : null)),
              )}
            </svg>
            <span className="attr__label">{a.label}</span>
            <div className="attr__bar" role="meter" aria-label={a.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}>
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} className={i < filled ? 'is-on' : ''} />
              ))}
            </div>
            <span className="attr__num">{v}</span>
          </div>
        );
      })}
      {state.paused && <p className="muted attrs__note">Paused: nothing drains while you are away.</p>}
    </section>
  );
}

function Lanterns({ c }: { c: PetController }) {
  const n = c.state.streak.currentStreak;
  const doneCount = c.habits.filter((h) => c.checked.has(h.id)).length;
  return (
    <section className="panel ghost-card">
      <p className="eyebrow eyebrow--ghost">Haunted</p>
      <h2>{c.pet.name} is a ghost, and remembers you</h2>
      <p className="lead">
        Finish <strong>every quest</strong> on 3 days in a row. Each full day lights a lantern. After the third,{' '}
        {c.pet.name} comes back at midnight.
      </p>
      <div className="lanterns" role="img" aria-label={`${n} of 3 lanterns lit`}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={`lantern ${i < n ? 'is-lit' : ''} ${c.litLantern === i ? 'is-new' : ''}`}>
            <span className="lantern__flame" />
            <span className="lantern__label">Day {i + 1}</span>
          </div>
        ))}
      </div>
      <p className="muted">
        Today: {doneCount}/{c.habits.length} quests{doneCount === c.habits.length ? ', so this day will count at midnight.' : '.'}
      </p>
    </section>
  );
}
