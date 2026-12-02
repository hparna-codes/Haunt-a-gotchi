import { useState } from 'react';
import { MAX_HABITS } from '../engine';
import { Icon } from './icons';
import { ACCESSORIES, AccessoryArt, HabitIcon, PixelSprite } from './sprites';
import { sfx } from './sound';
import { achievements, CATALOG, coinBalance, itemById, type ShopItem } from './shop';
import { HABIT_PRESETS, newId, type HabitDef, type SaveData } from './store';
import type { Notify, PetController, Update } from './usePet';

/* ------------------------------------------------------------------ */
/* Habits: manage routines                                             */
/* ------------------------------------------------------------------ */

export function HabitsPage({ c }: { c: PetController }) {
  const [custom, setCustom] = useState('');
  const full = c.habits.length >= MAX_HABITS;
  const available = HABIT_PRESETS.filter((p) => !c.habits.some((h) => h.id === p.id));
  return (
    <div className="page">
      <PageHead eyebrow="Routines" title="Your habits" sub={`${c.pet.name} follows 1 to ${MAX_HABITS} habits. Removing one keeps its history.`} />
      <section className="panel">
        <h3>Active quests ({c.habits.length}/{MAX_HABITS})</h3>
        <ul className="manage">
          {c.habits.map((h) => (
            <li key={h.id} className="manage__row">
              <span className="habit__icon">
                <HabitIcon habitId={h.id} size={3} />
              </span>
              <span className="manage__name">
                <strong>{h.label}</strong>
                <span className="muted">
                  {c.memory.perHabit[h.id] ?? 0} completions · {c.checked.has(h.id) ? 'done today' : 'not yet today'}
                </span>
              </span>
              <button className="btn btn--small btn--quiet" onClick={() => c.removeHabit(h.id)} disabled={c.habits.length <= 1}>
                <Icon name="x" size={14} /> Remove
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="panel">
        <h3>Add a habit {full && <span className="muted">(max {MAX_HABITS} reached)</span>}</h3>
        <div className="chips">
          {available.map((h) => (
            <button key={h.id} className="chip" disabled={full} onClick={() => c.addHabit(h)}>
              <HabitIcon habitId={h.id} size={2} /> {h.label} <Icon name="plus" size={14} />
            </button>
          ))}
        </div>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            const label = custom.trim().slice(0, 24);
            if (!label || full) return;
            c.addHabit({ id: `custom-${newId()}`, label, emoji: '' });
            setCustom('');
          }}
        >
          <input className="input" placeholder="Custom habit (e.g. Stretch)" value={custom} maxLength={24} onChange={(e) => setCustom(e.target.value)} aria-label="Custom habit name" disabled={full} />
          <button className="btn" disabled={!custom.trim() || full}>
            <Icon name="plus" size={16} /> Add
          </button>
        </form>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Progress: streaks, history, achievements, graveyard                 */
/* ------------------------------------------------------------------ */

export function ProgressPage({ c, save }: { c: PetController | null; save: SaveData }) {
  const memory = c?.memory ?? null;
  const ach = achievements(save, memory, c?.bestStreak ?? 0);
  const ids = c?.habits.map((h) => h.id) ?? [];
  const days = memory ? Array.from({ length: 14 }, (_, i) => memory.today - 13 + i) : [];
  return (
    <div className="page">
      <PageHead eyebrow="Progress" title="Your story so far" sub="Everything here comes from your real check-in history." />
      {c && memory && (
        <>
          <div className="tiles">
            <Tile label="Quests completed" value={memory.totalCheckIns} />
            <Tile label="Perfect days" value={memory.fullDays} />
            <Tile label="Best streak" value={`${c.bestStreak}d`} />
            <Tile label="Days together" value={memory.daysTogether + 1} />
          </div>
          <section className="panel">
            <h3>Last 14 days</h3>
            <div className="calendar">
              {days.map((d) => {
                const done = (memory.dayHabits[d] ?? []).filter((id) => ids.includes(id)).length;
                const lvl = done === 0 ? 0 : done >= ids.length ? 2 : 1;
                return (
                  <div key={d} className={`cal cal--${lvl} ${d === memory.today ? 'cal--today' : ''}`} title={`${done}/${ids.length} quests`}>
                    <span>{done}</span>
                  </div>
                );
              })}
            </div>
            <p className="muted legend">
              <span className="cal cal--0" /> none <span className="cal cal--1" /> some <span className="cal cal--2" /> perfect day
            </p>
            <h3>By habit</h3>
            <div className="byhabit">
              {c.habits.map((h) => {
                const n = memory.perHabit[h.id] ?? 0;
                const max = Math.max(1, ...c.habits.map((x) => memory.perHabit[x.id] ?? 0));
                return (
                  <div key={h.id} className="byhabit__row">
                    <HabitIcon habitId={h.id} size={2} />
                    <span>{h.label}</span>
                    <div className="byhabit__bar">
                      <i style={{ width: `${(n / max) * 100}%` }} />
                    </div>
                    <strong>{n}</strong>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
      <section className="panel">
        <h3>
          Achievements ({ach.filter((a) => a.done).length}/{ach.length})
        </h3>
        <div className="achievements">
          {ach.map((a) => (
            <div key={a.id} className={`ach ${a.done ? 'ach--done' : ''}`}>
              <span className="ach__badge">{a.done ? <Icon name="sparkles" size={16} /> : <span className="ach__lock" />}</span>
              <div>
                <strong>{a.name}</strong>
                <span>{a.desc}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <h3>Graveyard</h3>
        <Graveyard save={save} />
      </section>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="tile">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function Graveyard({ save }: { save: SaveData }) {
  if (save.graveyard.length === 0) {
    return (
      <div className="empty">
        <div className="empty-grave">
          <PixelSprite name="ghost" size={5} label="" className="float" />
          <div className="empty-grave__mist" aria-hidden="true" />
        </div>
        <p className="muted">No one has been laid to rest yet. Pets you retire are remembered here, with their whole story.</p>
      </div>
    );
  }
  const fmt = (ts: number) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return (
    <div className="graves">
      {save.graveyard.map((g, i) => (
        <article key={i} className="grave">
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
            {g.checkIns} quests · {g.endedAsGhost ? 'rested as a ghost' : 'retired happy'}
          </p>
          <p className="grave__epitaph">
            “{g.checkIns >= 10 ? `We did ${g.checkIns} good things together.` : g.checkIns > 0 ? 'Small steps still count.' : 'We barely met. Next time.'}”
          </p>
        </article>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shop: accessories and environments bought with earned coins         */
/* ------------------------------------------------------------------ */

const SCENE_SWATCH: Record<string, string> = {
  garden: 'linear-gradient(180deg,#9fd3f0 55%,#7cc36e 55%)',
  bedroom: 'linear-gradient(180deg,#4a3d72 60%,#8a5a3c 60%)',
  pumpkins: 'linear-gradient(180deg,#f2a477 55%,#6b4a32 55%)',
  library: 'linear-gradient(180deg,#2d2552 60%,#6b4a32 60%)',
  beach: 'linear-gradient(180deg,#1b1740 45%,#3b5ea8 45% 62%,#e6cf9c 62%)',
};

export function ShopPage({ c, save, update, notify }: { c: PetController | null; save: SaveData; update: Update; notify: Notify }) {
  const balance = coinBalance(save, c?.memory ?? null);
  const buy = (item: ShopItem) => {
    if (balance < item.price) {
      sfx.error();
      notify('error', `You need ${item.price - balance} more coins. Complete quests to earn them!`);
      return;
    }
    sfx.allDone();
    update((s) => ({ ...s, shop: { ...s.shop, owned: [...s.shop.owned, item.id], spent: s.shop.spent + item.price } }));
    notify('reward', `Unlocked ${item.name}!`);
  };
  const equip = (item: ShopItem) => {
    sfx.press();
    update((s) => ({
      ...s,
      shop:
        item.kind === 'scene'
          ? { ...s.shop, scene: item.id }
          : { ...s.shop, accessory: s.shop.accessory === item.id ? null : item.id },
    }));
  };
  const section = (kind: ShopItem['kind'], title: string) => (
    <section className="panel">
      <h3>{title}</h3>
      <div className="shop">
        {CATALOG.filter((i) => i.kind === kind).map((item) => {
          const owned = save.shop.owned.includes(item.id);
          const equipped = kind === 'scene' ? save.shop.scene === item.id : save.shop.accessory === item.id;
          return (
            <article key={item.id} className={`item ${equipped ? 'item--equipped' : ''}`}>
              <div className="item__preview" style={kind === 'scene' ? { background: SCENE_SWATCH[item.id] } : undefined}>
                {kind === 'accessory' && ACCESSORIES[item.id] && (
                  <div className="item__pet">
                    <PixelSprite name="happy" size={4} label="" />
                    <AccessoryArt id={item.id} size={4} />
                  </div>
                )}
              </div>
              <strong>{item.name}</strong>
              <span className="muted">{item.blurb}</span>
              {owned ? (
                <button className={`btn btn--small ${equipped ? 'btn--primary' : ''}`} onClick={() => equip(item)}>
                  {equipped ? (kind === 'scene' ? 'Current world' : 'Wearing · remove') : kind === 'scene' ? 'Visit' : 'Wear'}
                </button>
              ) : (
                <button className={`btn btn--small btn--gold ${balance < item.price ? 'is-short' : ''}`} onClick={() => buy(item)}>
                  <span className="coin" aria-hidden="true" /> {item.price}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
  const accessory = itemById(save.shop.accessory);
  return (
    <div className="page">
      <PageHead
        eyebrow="Shop"
        title="Treats for your companion"
        sub={`Coins come from real quests: +10 per quest, +20 per perfect day, +50 for a resurrection.${accessory ? ` Wearing: ${accessory.name}.` : ''}`}
        right={
          <span className="wallet">
            <span className="coin" aria-hidden="true" /> {balance}
          </span>
        }
      />
      {section('scene', 'Worlds')}
      {section('accessory', 'Accessories')}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Settings                                                           */
/* ------------------------------------------------------------------ */

export function SettingsPage({ c, save, update, notify }: { c: PetController | null; save: SaveData; update: Update; notify: Notify }) {
  const [name, setName] = useState(c?.pet.name ?? '');
  const H = 3_600_000;
  const hours = Math.round(save.timeOffsetMs / H);
  const exportData = () => {
    const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'haunt-a-gotchi-save.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="page">
      <PageHead eyebrow="Settings" title="Settings" sub="Sound, your pet, and demo tools." />
      <section className="panel settings">
        <Setting label="Sound effects" desc="Retro beeps for buttons, quests and your pet.">
          <Switch on={save.sound} onClick={() => update((s) => ({ ...s, sound: !s.sound }))} label="Sound effects" />
        </Setting>
        <Setting label="Ambient music" desc="A quiet music-box loop. It turns ghostly in ghost mode.">
          <Switch on={save.music} onClick={() => update((s) => ({ ...s, music: !s.music }))} label="Ambient music" />
        </Setting>
        <Setting label="Reduced motion" desc="Follows your system setting (prefers-reduced-motion).">
          <span className="muted">{window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'On' : 'Off'}</span>
        </Setting>
      </section>
      {c && (
        <section className="panel settings">
          <Setting label="Pet name" desc="Your companion's name.">
            <form
              className="row row--tight"
              onSubmit={(e) => {
                e.preventDefault();
                const n = name.trim().slice(0, 12);
                if (!n) return;
                update((s) => (s.pet ? { ...s, pet: { ...s.pet, name: n } } : s));
                notify('success', `Hello, ${n}!`);
              }}
            >
              <input className="input" value={name} maxLength={12} onChange={(e) => setName(e.target.value)} aria-label="Pet name" />
              <button className="btn btn--small">Save</button>
            </form>
          </Setting>
          <Setting label="Vacation mode" desc="Pause stat decay while you are away. Your streak is safe.">
            <Switch on={c.state.paused} onClick={c.togglePause} label="Vacation mode" />
          </Setting>
          <Setting label="Start a new life" desc={`Lay ${c.pet.name} to rest in the graveyard and hatch a new egg.`}>
            <button className="btn btn--small btn--quiet" onClick={c.release}>
              <Icon name="tombstone" size={14} /> Retire pet
            </button>
          </Setting>
        </section>
      )}
      <section className="panel settings">
        <Setting label="Demo time machine" desc="The engine is a pure function of time, so you can preview the future. Check-ins are stamped at the shifted time.">
          <div className="row row--tight">
            {(
              [
                ['+1h', H],
                ['+6h', 6 * H],
                ['+1 day', 24 * H],
                ['+3 days', 72 * H],
              ] as const
            ).map(([label, ms]) => (
              <button key={label} className="btn btn--small" onClick={() => (sfx.press(), update((s) => ({ ...s, timeOffsetMs: s.timeOffsetMs + ms })))}>
                {label}
              </button>
            ))}
            <button className="btn btn--small btn--quiet" disabled={hours === 0} onClick={() => update((s) => ({ ...s, timeOffsetMs: 0 }))}>
              Real time {hours > 0 && `(+${hours}h)`}
            </button>
          </div>
        </Setting>
        <Setting label="Export data" desc="Download your full save (event log, graveyard, shop) as JSON.">
          <button className="btn btn--small" onClick={exportData}>
            Download
          </button>
        </Setting>
      </section>
    </div>
  );
}

function Setting({ label, desc, children }: { label: string; desc: string; children: React.ReactNode }) {
  return (
    <div className="setting">
      <div>
        <strong>{label}</strong>
        <span className="muted">{desc}</span>
      </div>
      <div className="setting__ctl">{children}</div>
    </div>
  );
}

function Switch({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return <button className={`switch ${on ? 'is-on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={onClick} />;
}

export function PageHead({ eyebrow, title, sub, right }: { eyebrow: string; title: string; sub: string; right?: React.ReactNode }) {
  return (
    <header className="pagehead">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        <p className="muted">{sub}</p>
      </div>
      {right}
    </header>
  );
}

export type { HabitDef };
