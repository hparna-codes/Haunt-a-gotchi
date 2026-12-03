import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CHALLENGE_REWARD, SPECIES_INFO, WEEKLY_REWARD, WELCOME_GIFT } from './progress';
import { itemById } from './shop';
import { ItemArt, AccessoryArt, SpeciesArt } from './sprites';
import type { PetState } from '../engine';
import { Icon } from './icons';
import { Pet, expressionOf, type Expression } from './Pet';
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

const PERSONALITY: Record<string, { title: string; desc: string }> = {
  cheerful: { title: 'Cheerful', desc: 'You show up most days. It notices.' },
  curious: { title: 'Curious', desc: 'Still figuring you out. Keep going.' },
  sassy: { title: 'Sassy', desc: 'A little cheeky about skipped days.' },
};

// Little emote shown above the pet now and then (pixel glyphs drawn on the LCD).
const EMOTES: Partial<Record<Expression, string[]>> = {
  happy: ['♥', '♪', '!'],
  excited: ['!!', '★'],
  celebrate: ['★', '♥'],
  hungry: ['?', '...'],
  sick: ['...'],
  sleeping: ['z'],
  ghost: ['...', 'boo'],
  recovering: ['!', '♥'],
};

function localHour(now: number): number {
  return new Date(now + tzOffsetMinutes() * 60_000).getUTCHours();
}
function localMonth(now: number): number {
  return new Date(now + tzOffsetMinutes() * 60_000).getUTCMonth();
}

const ago = (at: number) => {
  const s = Math.round((Date.now() - at) / 1000);
  return s < 10 ? 'Just now' : s < 60 ? `${s}s ago` : `${Math.round(s / 60)}m ago`;
};

function useEmote(expr: Expression): string | null {
  const [emote, setEmote] = useState<string | null>(null);
  useEffect(() => {
    const list = EMOTES[expr];
    if (!list) return;
    let i = 0;
    const show = () => {
      setEmote(list[i % list.length]!);
      i++;
      window.setTimeout(() => setEmote(null), 1800);
    };
    const first = window.setTimeout(show, expr === 'excited' || expr === 'celebrate' ? 50 : 1500);
    const id = window.setInterval(show, 7000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [expr]);
  return emote;
}

export function Home({ c, save }: { c: PetController; save: SaveData }) {
  const { state, pet, memory } = c;
  const ghost = !state.alive;
  const expr = expressionOf(state, c.reaction);
  const walking = expr === 'happy';
  const doneCount = c.habits.filter((h) => c.checked.has(h.id)).length;
  const [sel, setSel] = useState(0);
  const selected = c.habits[Math.min(sel, c.habits.length - 1)]!;
  const emote = useEmote(expr);

  const onObject = (what: string) => {
    if (what.startsWith('toy:') || what === 'ball' || what === 'cabinet') c.interact('play');
    else c.poke();
  };
  const move = (d: number) => {
    sfx.move();
    setSel((s) => (s + d + c.habits.length) % c.habits.length);
  };

  return (
    <div className="home">
      <section className={`sanctuary handheld ${ghost ? 'handheld--ghost' : ''}`} aria-label="Pet sanctuary">
        <div className="handheld__top" aria-hidden="true">
          <span className="handheld__screw" />
          <span className="handheld__label">
            HAUNT·A·GOTCHI <em>ARCADE EDITION</em>
          </span>
          <span className={`handheld__led ${ghost ? 'is-ghost' : ''}`} />
          <span className="handheld__screw" />
        </div>
        <div className="handheld__screen">
          <Scene
            scene={save.shop.equip.scene ?? 'garden'}
            decoration={save.shop.equip.decoration}
            toy={save.shop.equip.toy}
            discovery={c.discovery.collected || ghost ? null : { left: c.discovery.left, onCollect: c.collectDiscovery }}
            ghost={ghost}
            hour={localHour(c.now)}
            month={localMonth(c.now)}
            daySeed={memory.today}
            onObject={onObject}
          >
            <button className={`stage-pet ${walking ? 'is-walking' : ''}`} onClick={c.poke} aria-label={`Pet ${pet.name}`}>
              {emote && (
                <span className="emote" key={emote + expr} aria-hidden="true">
                  {emote}
                </span>
              )}
              <Pet
                state={state}
                reaction={c.reaction}
                name={pet.name}
                size={9}
                look={{
                  hat: save.shop.equip.hat,
                  costume: save.shop.equip.costume,
                  effect: save.shop.equip.effect,
                  species: c.species,
                  stage: c.stage,
                  shiny: c.shiny,
                }}
              />
            </button>
          </Scene>
          <div className="sanctuary__hud">
            <div className="nameplate">
              <strong>
                {pet.name} <em>LV{c.xp.level}</em>
              </strong>
              <span>
                {c.shiny ? '★ ' : ''}
                {c.speciesName} · {ghost ? 'Ghost' : `Day ${memory.daysTogether + 1}`}
              </span>
              <span className="xpbar" aria-label={`${c.xp.into} of ${c.xp.need} XP to level ${c.xp.level + 1}`}>
                <i style={{ width: `${Math.round(c.xp.pct * 100)}%` }} />
              </span>
            </div>
            {state.paused && <span className="hud-chip">Vacation mode</span>}
            {ghost && <span className="hud-chip hud-chip--ghost">Lanterns {state.streak.currentStreak}/3</span>}
          </div>
          <div className="lcd-ticker" aria-live="polite">
            <span>{'>'}</span> {selected.label.toUpperCase()} {c.checked.has(selected.id) ? '· DONE' : `· +${COINS_PER_CHECKIN}`}
          </div>
        </div>
        <div className="handheld__controls">
          <span className="handheld__grille" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} />
            ))}
          </span>
          <div className="pad">
            <button className="pad__btn" onClick={() => move(-1)} aria-label="Previous mission">
              <span aria-hidden="true">A</span>
            </button>
            <button
              className="pad__btn pad__btn--main"
              onClick={() => c.toggleHabit(selected)}
              aria-label={c.checked.has(selected.id) ? `Undo ${selected.label}` : `Complete ${selected.label}`}
            >
              <span aria-hidden="true">B</span>
            </button>
            <button className="pad__btn" onClick={() => move(1)} aria-label="Next mission">
              <span aria-hidden="true">C</span>
            </button>
          </div>
          <span className="handheld__hint" aria-hidden="true">
            A/C SELECT · B COMPLETE
          </span>
        </div>
      </section>

      <div className="home__side">
        <Companion c={c} />
        <Interactions c={c} />
        {ghost ? <HauntingEvent c={c} /> : <Attributes state={state} />}
        <Daily c={c} />
      </div>
      {c.reveals[0] && <RevealModal c={c} />}

      <section className="panel quests" aria-label="Daily missions">
        <div className="quests__head">
          <div>
            <p className="eyebrow">Daily missions</p>
            <h2>{doneCount === c.habits.length ? 'All missions clear!' : `${doneCount} of ${c.habits.length} clear today`}</h2>
          </div>
          <div className="quest-dots" aria-hidden="true">
            {c.habits.map((h) => (
              <span key={h.id} className={c.checked.has(h.id) ? 'is-on' : ''} />
            ))}
          </div>
        </div>
        <ul className="habits">
          {c.habits.map((h, i) => {
            const done = c.checked.has(h.id);
            return (
              <li key={h.id}>
                <button
                  className={`habit ${done ? 'habit--done' : ''} ${c.burst === h.id ? 'habit--burst' : ''} ${i === sel ? 'habit--sel' : ''}`}
                  aria-pressed={done}
                  aria-label={done ? `${h.label}: done. Click to undo.` : `Complete mission ${h.label}`}
                  onClick={() => (setSel(i), c.toggleHabit(h))}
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
                      'Start'
                    )}
                  </span>
                  {c.burst === h.id && (
                    <>
                      <span className="burst" aria-hidden="true">
                        {Array.from({ length: 10 }, (_, k) => (
                          <i key={k} style={{ '--k': k } as React.CSSProperties} />
                        ))}
                      </span>
                      <span className="coinfly" aria-hidden="true">
                        <span className="coin" /> +{COINS_PER_CHECKIN}
                      </span>
                    </>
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
  const [latest, previous] = c.chat;
  const ghost = !c.state.alive;
  const p = PERSONALITY[c.memory.personality]!;
  return (
    <section className={`panel companion ${ghost ? 'companion--ghost' : ''}`} aria-label={`${c.pet.name} says`}>
      <header className="companion__head">
        <span className="companion__avatar">
          <PixelSprite name={ghost ? 'ghost' : 'happy'} size={3} label="" />
        </span>
        <div className="companion__id">
          <strong>{c.pet.name}</strong>
          <span className={`mood mood--${c.line.mood}`}>{MOOD_LABEL[c.line.mood]}</span>
        </div>
      </header>
      <div className="trait">
        <span className="trait__tag">{p.title}</span>
        <span className="trait__desc">{p.desc}</span>
      </div>
      <div className="chat" aria-live="polite">
        {latest && (
          <div className="bubble bubble--new" key={latest.at}>
            <p>{latest.message}</p>
            <span>{ago(latest.at)}</span>
          </div>
        )}
        {previous && (
          <p className="bubble--old" key={previous.at}>
            {previous.message}
          </p>
        )}
      </div>
    </section>
  );
}

const ATTRS = [
  { key: 'health', label: 'Health', icon: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'] },
  { key: 'hunger', label: 'Food', icon: ['...##..', '..####.', '..####.', '..###..', '.#.....', '#......'] },
  { key: 'happiness', label: 'Joy', icon: ['.#####.', '#.#.#.#', '#######', '#.###.#', '##...##', '.#####.'] },
  { key: 'energy', label: 'Energy', icon: ['...##..', '..##...', '.#####.', '...##..', '..##...', '.##....'] },
] as const;

function Attributes({ state }: { state: PetState }) {
  return (
    <section className="panel attrs" aria-label="Pet attributes">
      {ATTRS.map((a) => {
        const v = Math.round(state.stats[a.key]);
        const filled = Math.round(v / 10);
        return (
          <div key={a.key} className={`attr ${v < 30 ? 'attr--low' : ''}`}>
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

function HauntingEvent({ c }: { c: PetController }) {
  const n = c.state.streak.currentStreak;
  const doneCount = c.habits.filter((h) => c.checked.has(h.id)).length;
  return (
    <section className="event" aria-label="Special event: the haunting">
      <div className="event__banner">
        <span className="event__tag">Special event</span>
        <span className="event__title">The Haunting</span>
      </div>
      <p className="event__lead">
        {c.pet.name} has become a ghost but still remembers you. Clear <strong>every mission</strong> on 3 days in a row
        to light all three lanterns and bring {c.pet.name} back.
      </p>
      <div className="lanterns" role="img" aria-label={`${n} of 3 lanterns lit`}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={`lantern ${i < n ? 'is-lit' : ''} ${c.litLantern === i ? 'is-new' : ''}`}>
            <span className="lantern__flame" />
            <span className="lantern__label">Day {i + 1}</span>
          </div>
        ))}
      </div>
      <div className="event__progress">
        <span>Today</span>
        <div className="event__bar">
          <i style={{ width: `${(doneCount / Math.max(1, c.habits.length)) * 100}%` }} />
        </div>
        <span>
          {doneCount}/{c.habits.length}
        </span>
      </div>
      <p className="event__foot">
        {doneCount === c.habits.length ? 'Today counts! The lantern lights at midnight.' : 'Reward: your pet returns, plus 50 coins.'}
      </p>
    </section>
  );
}

const ACTS = [
  { id: 'feed', label: 'Feed' },
  { id: 'play', label: 'Play' },
  { id: 'pet', label: 'Pet' },
  { id: 'talk', label: 'Talk' },
] as const;

function Interactions({ c }: { c: PetController }) {
  return (
    <section className="panel acts" aria-label="Spend time with your pet">
      {ACTS.map((a) => {
        const done = c.actsToday.includes(a.id);
        return (
          <button key={a.id} className={`act ${done ? 'act--done' : ''}`} onClick={() => c.interact(a.id)}>
            <span className={`act__icon act__icon--${a.id}`} aria-hidden="true" />
            <span>{a.label}</span>
            <small>{done ? 'done today' : '+5 XP'}</small>
          </button>
        );
      })}
    </section>
  );
}

function Daily({ c }: { c: PetController }) {
  const ch = c.challenge;
  const chDone = ch.progress >= ch.goal;
  return (
    <section className="panel daily" aria-label="Today">
      <p className="eyebrow">Today</p>
      <div className={`daily__row ${ch.claimed ? 'is-claimed' : ''}`}>
        <div>
          <strong>{ch.title}</strong>
          <span>{ch.desc}</span>
          <div className="mini-bar">
            <i style={{ width: `${Math.min(1, ch.progress / Math.max(1, ch.goal)) * 100}%` }} />
          </div>
        </div>
        <button className="btn btn--small btn--gold" disabled={!chDone || ch.claimed} onClick={c.claimChallenge}>
          {ch.claimed ? 'Claimed' : chDone ? `Claim +${CHALLENGE_REWARD.coins}` : `${ch.progress}/${ch.goal}`}
        </button>
      </div>
      <div className={`daily__row ${c.weekly.claimed ? 'is-claimed' : ''}`}>
        <div>
          <strong>Weekly: 4 perfect days</strong>
          <span>Perfect days this week (Mon–Sun).</span>
          <div className="mini-bar">
            <i style={{ width: `${Math.min(1, c.weekly.progress / c.weekly.goal) * 100}%` }} />
          </div>
        </div>
        <button
          className="btn btn--small btn--gold"
          disabled={c.weekly.progress < c.weekly.goal || c.weekly.claimed}
          onClick={c.claimWeekly}
        >
          {c.weekly.claimed ? 'Claimed' : c.weekly.progress >= c.weekly.goal ? `Claim +${WEEKLY_REWARD.coins}` : `${c.weekly.progress}/${c.weekly.goal}`}
        </button>
      </div>
      <div className="daily__row">
        <div>
          <strong>Daily discovery</strong>
          <span>{c.discovery.collected ? 'Found today. Come back tomorrow for another!' : 'Something is sparkling in your pet\u2019s world. Tap it!'}</span>
        </div>
        <span className={`daily__spark ${c.discovery.collected ? '' : 'is-live'}`} aria-hidden="true">
          ✦
        </span>
      </div>
    </section>
  );
}

const RARITY_LABEL = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' } as const;

export function ItemPreview({ id, size = 4 }: { id: string; size?: number }) {
  const item = itemById(id);
  if (!item) return null;
  if (item.slot === 'hat' || item.slot === 'costume')
    return (
      <span className="preview-pet">
        <PixelSprite name="happy" size={size} label="" />
        <AccessoryArt id={id} size={size} />
      </span>
    );
  if (item.slot === 'toy' || item.slot === 'decoration') return <ItemArt id={id} size={size + 2} />;
  if (item.slot === 'effect') return <span className={`preview-effect preview-effect--${id}`}>{{ hearts: '♥ ♥', sparkles: '✦ ✦', stars: '★ ★', rainbow: '▬▬▬' }[id] ?? '✦'}</span>;
  return <span className={`preview-scene preview-scene--${id}`} />;
}

function RevealModal({ c }: { c: PetController }) {
  const r = c.reveals[0]!;
  let body: JSX.Element;
  let title: string;
  let tag: string;
  if (r.kind === 'welcome') {
    tag = 'Welcome back';
    title = r.awayHours >= 24 ? `${c.pet.name} missed you!` : `Hi again!`;
    const left = c.habits.length - c.habits.filter((h) => c.checked.has(h.id)).length;
    body = (
      <>
        <div className="reveal__pet">
          <PixelSprite name={c.state.alive ? 'excited' : 'ghostHopeful'} size={7} label="" className="pop" />
        </div>
        <ul className="reveal__list">
          {r.lastLabel && <li>Last time you cleared <strong>{r.lastLabel}</strong>.</li>}
          <li>
            {left === 0 ? 'Every mission is already clear today!' : `${left} mission${left === 1 ? '' : 's'} waiting today.`}
          </li>
          {!c.discovery.collected && c.state.alive && <li>A new discovery is sparkling in your pet’s world.</li>}
          <li>
            Today’s challenge: <strong>{c.challenge.title}</strong>
          </li>
        </ul>
        <div className="reveal__actions">
          {!c.welcomeClaimed && (
            <button className="btn btn--gold" onClick={() => (c.claimWelcome(), c.dismissReveal())}>
              <span className="coin" /> Claim welcome gift +{WELCOME_GIFT}
            </button>
          )}
          <button className="btn btn--primary" onClick={c.dismissReveal}>
            Continue
          </button>
        </div>
      </>
    );
  } else if (r.kind === 'level') {
    tag = 'Level up';
    title = `Level ${r.level}!`;
    body = (
      <>
        <div className="reveal__big">LV {r.level}</div>
        {r.unlocks.length > 0 ? (
          <div className="reveal__items">
            {r.unlocks.map((i) => (
              <div key={i.id} className={`reveal__item rarity--${i.rarity}`}>
                <ItemPreview id={i.id} />
                <strong>{i.name}</strong>
                <span>Unlocked</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">Your bond grows stronger. Evolutions come at levels 3 and 6.</p>
        )}
        <button className="btn btn--primary" onClick={c.dismissReveal}>
          Awesome
        </button>
      </>
    );
  } else if (r.kind === 'evolve') {
    tag = 'Evolution';
    title = `${c.pet.name} evolved into a ${r.name}!`;
    body = (
      <>
        <div className="reveal__evolve">
          <span className="preview-pet">
            <PixelSprite name="excited" size={8} label="" />
            <SpeciesArt species={r.species} stage={r.stage} size={8} />
          </span>
        </div>
        <p className="muted">
          {SPECIES_INFO[r.species].desc} {SPECIES_INFO[r.species].personality}
        </p>
        <button className="btn btn--primary" onClick={c.dismissReveal}>
          Amazing!
        </button>
      </>
    );
  } else if (r.kind === 'discovery') {
    tag = 'Daily discovery';
    title = r.item ? `You found: ${r.item.name}!` : 'You found a coin pouch!';
    body = (
      <>
        <div className={`reveal__item reveal__item--big rarity--${r.rarity}`}>
          {r.item ? <ItemPreview id={r.item.id} size={6} /> : <span className="coin coin--big" />}
          <span className="rarity-tag">{RARITY_LABEL[r.rarity]}</span>
        </div>
        <p className="muted">{r.item ? r.item.blurb : `You already own everything at this rarity, so here are ${r.coins} coins instead.`}</p>
        <button className="btn btn--primary" onClick={c.dismissReveal}>
          {r.item ? 'Add to collection' : 'Nice!'}
        </button>
      </>
    );
  } else {
    tag = 'Achievement';
    title = r.name;
    body = (
      <>
        <p>{r.reward}</p>
        <button className="btn btn--primary" onClick={c.dismissReveal}>
          OK
        </button>
      </>
    );
  }
  return createPortal(
    <div className="reveal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`reveal reveal--${r.kind}`}>
        <span className="reveal__tag">{tag}</span>
        <h2>{title}</h2>
        {body}
      </div>
    </div>,
    document.body,
  );
}
