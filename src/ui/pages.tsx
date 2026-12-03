import { useState } from 'react';
import { MAX_HABITS } from '../engine';
import { Icon } from './icons';
import { HabitIcon, PixelSprite, spriteRows } from './sprites';
import { sfx } from './sound';
import { achievements, CATALOG, coinBalance, howToGet, shopToday, SLOT_LABEL, type Item } from './shop';
import { ItemPreview } from './Home';
import { CrateSection } from './Crates';
import { localDay, tzOffsetMinutes, type Slot } from './store';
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
                <RenameField label={h.label} onSave={(l) => c.renameHabit(h.id, l)} />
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

function RenameField({ label, onSave }: { label: string; onSave: (l: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(label);
  if (!editing)
    return (
      <strong className="rename">
        {label}
        <button className="rename__btn" onClick={() => (setV(label), setEditing(true))} aria-label={`Rename ${label}`}>
          Rename
        </button>
      </strong>
    );
  return (
    <form
      className="row row--tight"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(v);
        setEditing(false);
      }}
    >
      <input className="input" autoFocus value={v} maxLength={24} onChange={(e) => setV(e.target.value)} aria-label="Mission name" />
      <button className="btn btn--small">Save</button>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Progress: streaks, history, achievements, graveyard                 */
/* ------------------------------------------------------------------ */

export function ProgressPage({ c, save }: { c: PetController | null; save: SaveData }) {
  const memory = c?.memory ?? null;
  const month = new Date(Date.now() + tzOffsetMinutes() * 60_000).getUTCMonth();
  const ach = achievements(save, memory, c?.bestStreak ?? 0, c?.stage ?? 0, month);
  const ids = c?.habits.map((h) => h.id) ?? [];
  const days = memory ? Array.from({ length: 14 }, (_, i) => memory.today - 13 + i) : [];
  return (
    <div className="page">
      <PageHead eyebrow="Progress" title="Your story so far" sub="Everything here comes from your real check-in history." />
      {c && memory && (
        <>
          <div className="tiles">
            <Tile label={`Level · ${c.speciesName}`} value={`LV${c.xp.level}`} />
            <Tile label="Missions cleared" value={memory.totalCheckIns} />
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
                <em className="ach__reward">{a.reward}</em>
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
/* Collection: album with rarity tiers + today's rotating shop          */
/* ------------------------------------------------------------------ */

const SLOTS: Slot[] = ['scene', 'hat', 'costume', 'toy', 'decoration', 'effect'];

export function CollectionPage({ c, save, update, notify }: { c: PetController | null; save: SaveData; update: Update; notify: Notify }) {
  const balance = coinBalance(save, c?.memory ?? null);
  const today = c?.today ?? localDay(Date.now(), tzOffsetMinutes());
  const shop = shopToday(today);
  const [slot, setSlot] = useState<Slot>('hat');
  const owned = (id: string) => save.shop.owned.includes(id);
  const total = CATALOG.length;
  const have = CATALOG.filter((i) => owned(i.id)).length;

  const buy = (item: Item) => {
    if (item.source.kind !== 'shop') return;
    const price = item.source.price;
    if (owned(item.id)) return;
    if (balance < price) {
      sfx.error();
      notify('error', `You need ${price - balance} more coins. Clear missions to earn them!`);
      return;
    }
    sfx.allDone();
    update((s) => ({ ...s, shop: { ...s.shop, owned: [...new Set([...s.shop.owned, item.id])], spent: s.shop.spent + price } }));
    notify('reward', `Unlocked ${item.name}!`);
  };
  const equip = (item: Item) => {
    sfx.press();
    update((s) => {
      const cur = s.shop.equip[item.slot];
      const next = item.slot === 'scene' ? item.id : cur === item.id ? null : item.id;
      return { ...s, shop: { ...s.shop, equip: { ...s.shop.equip, [item.slot]: next } } };
    });
  };

  const card = (item: Item, inShop = false) => {
    const isOwned = owned(item.id);
    const equipped = save.shop.equip[item.slot] === item.id;
    return (
      <article key={item.id} className={`item rarity--${item.rarity} ${equipped ? 'item--equipped' : ''} ${isOwned ? '' : 'item--locked'}`}>
        <div className="item__preview">{isOwned || inShop ? <ItemPreview id={item.id} /> : <span className="item__mystery">?</span>}</div>
        <span className="rarity-tag">{item.rarity}</span>
        <strong>{isOwned || inShop ? item.name : '???'}</strong>
        <span className="muted">{isOwned || inShop ? item.blurb : howToGet(item)}</span>
        {isOwned ? (
          <button className={`btn btn--small ${equipped ? 'btn--primary' : ''}`} onClick={() => equip(item)}>
            {equipped ? (item.slot === 'scene' ? 'Current world' : 'Equipped · remove') : item.slot === 'scene' ? 'Visit' : 'Equip'}
          </button>
        ) : item.source.kind === 'shop' && inShop ? (
          <button className={`btn btn--small btn--gold ${balance < item.source.price ? 'is-short' : ''}`} onClick={() => buy(item)}>
            <span className="coin" aria-hidden="true" /> {item.source.price}
          </button>
        ) : (
          <span className="item__how">{howToGet(item)}</span>
        )}
      </article>
    );
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="Collection"
        title="Collection"
        sub={`${have} of ${total} collected. Earn items from daily discoveries, levels, achievements, the shop and crates (bought with in-game coins only).`}
        right={
          <span className="wallet">
            <span className="coin" aria-hidden="true" /> {balance}
          </span>
        }
      />
      <section className="panel">
        <h3>Today’s shop (changes daily)</h3>
        <div className="shop">{shop.map((i) => card(i, true))}</div>
      </section>
      <CrateSection save={save} balance={balance} update={update} notify={notify} />
      <section className="panel">
        <div className="slot-tabs" role="tablist">
          {SLOTS.map((sl) => {
            const items = CATALOG.filter((i) => i.slot === sl);
            return (
              <button key={sl} role="tab" aria-selected={slot === sl} className={`slot-tab ${slot === sl ? 'is-active' : ''}`} onClick={() => setSlot(sl)}>
                {SLOT_LABEL[sl]} <small>{items.filter((i) => owned(i.id)).length}/{items.length}</small>
              </button>
            );
          })}
        </div>
        <div className="shop">{CATALOG.filter((i) => i.slot === slot).map((i) => card(i))}</div>
      </section>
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
        <Setting label="Daily reminder" desc="A friendly nudge at your chosen time if missions are left. Works while the app is open in a tab.">
          <div className="row row--tight">
            <input
              className="input input--time"
              type="time"
              value={save.play.reminders.time}
              onChange={(e) => update((s) => ({ ...s, play: { ...s.play, reminders: { ...s.play.reminders, time: e.target.value } } }))}
              aria-label="Reminder time"
            />
            <Switch
              on={save.play.reminders.on}
              label="Daily reminder"
              onClick={async () => {
                const turningOn = !save.play.reminders.on;
                if (turningOn && 'Notification' in window && Notification.permission !== 'granted') {
                  const perm = await Notification.requestPermission();
                  if (perm !== 'granted') {
                    notify('info', 'Notifications are blocked in this browser, so reminders can\u2019t be shown.');
                    return;
                  }
                }
                update((s) => ({ ...s, play: { ...s.play, reminders: { ...s.play.reminders, on: turningOn } } }));
              }}
            />
          </div>
        </Setting>
        {c && (
          <Setting label="Share your pet" desc="Download a pixel card of your pet to show friends.">
            <button className="btn btn--small" onClick={() => shareCard(c, save)}>
              Make card
            </button>
          </Setting>
        )}
      </section>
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

/** Renders a shareable PNG card of the pet (canvas, no server). */
async function shareCard(c: PetController, save: SaveData) {
  const W = 600;
  const H = 340;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#151815';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#b7c98b';
  g.fillRect(20, 20, 300, 300);
  const rows = spriteRows(c.state.alive ? 'happy' : 'ghost');
  const px = 14;
  const ox = 20 + (300 - 14 * px) / 2;
  const oy = 20 + (300 - rows.length * px) / 2;
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '#' || ch === 'o') {
        g.fillStyle = ch === '#' ? '#26352b' : '#8ea169';
        g.fillRect(ox + x * px, oy + y * px, px, px);
      }
    }),
  );
  g.fillStyle = '#5cf28e';
  g.font = '22px "Press Start 2P", monospace';
  g.fillText(c.pet.name, 340, 70);
  g.fillStyle = '#ffb84d';
  g.font = '12px "Press Start 2P", monospace';
  g.fillText(`LV ${c.xp.level} ${c.speciesName}${c.shiny ? ' *' : ''}`, 340, 105);
  g.fillStyle = '#f1e8d7';
  g.font = '15px Inter, sans-serif';
  const lines = [
    `${c.memory.totalCheckIns} missions cleared`,
    `${c.memory.fullDays} perfect days`,
    `Best streak: ${c.bestStreak} days`,
    `${save.shop.owned.length} collectibles`,
  ];
  lines.forEach((l, i) => g.fillText(l, 340, 150 + i * 30));
  g.fillStyle = '#98a393';
  g.font = '10px "Press Start 2P", monospace';
  g.fillText('HAUNT-A-GOTCHI', 340, 310);
  const blob: Blob | null = await new Promise((res) => cv.toBlob(res, 'image/png'));
  if (!blob) return;
  const file = new File([blob], `${c.pet.name}-haunt-a-gotchi.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `${c.pet.name} on Haunt-a-Gotchi` });
      return;
    } catch {
      // cancelled: fall through to download
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  URL.revokeObjectURL(a.href);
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
