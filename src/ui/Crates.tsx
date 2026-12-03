// Crates: spend coins you earned in-game (never real money) on a random
// collectible, with a spinning-reel reveal. Odds are shown up front and
// duplicates refund part of the price.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ItemPreview } from './Home';
import type { Rarity } from './progress';
import { CATALOG, type Item } from './shop';
import { sfx } from './sound';
import type { SaveData } from './store';
import type { Notify, Update } from './usePet';

export interface Crate {
  id: string;
  name: string;
  price: number;
  odds: Record<Rarity, number>; // percent
  blurb: string;
}

export const CRATES: Crate[] = [
  { id: 'basic', name: 'Pumpkin Crate', price: 60, blurb: 'Mostly everyday goodies.', odds: { common: 60, uncommon: 30, rare: 9, epic: 1, legendary: 0 } },
  { id: 'ghost', name: 'Ghost Crate', price: 150, blurb: 'Better odds, spookier loot.', odds: { common: 20, uncommon: 40, rare: 28, epic: 10, legendary: 2 } },
  { id: 'legend', name: 'Legend Crate', price: 300, blurb: 'Rare or better almost every time.', odds: { common: 0, uncommon: 20, rare: 45, epic: 27, legendary: 8 } },
];

/** Items that can come out of crates (not starter, level or achievement rewards). */
export const CRATE_POOL = CATALOG.filter((i) => i.source.kind === 'discovery' || i.source.kind === 'shop');
export const DUPE_REFUND = 0.4;

const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export function rollRarity(crate: Crate, r = Math.random()): Rarity {
  let acc = 0;
  for (const rar of RARITY_ORDER) {
    acc += crate.odds[rar] / 100;
    if (r < acc) return rar;
  }
  return RARITY_ORDER.filter((x) => crate.odds[x] > 0).pop()!;
}

export function rollItem(crate: Crate, r1 = Math.random(), r2 = Math.random()): Item {
  let rar = rollRarity(crate, r1);
  let pool = CRATE_POOL.filter((i) => i.rarity === rar);
  // If a tier has no items, fall back to the nearest lower tier that does.
  while (pool.length === 0) {
    rar = RARITY_ORDER[Math.max(0, RARITY_ORDER.indexOf(rar) - 1)]!;
    pool = CRATE_POOL.filter((i) => i.rarity === rar);
  }
  return pool[Math.floor(r2 * pool.length)]!;
}

export function CrateSection({ save, balance, update, notify }: { save: SaveData; balance: number; update: Update; notify: Notify }) {
  const [opening, setOpening] = useState<{ crate: Crate; item: Item; dupe: boolean } | null>(null);

  const open = (crate: Crate) => {
    if (balance < crate.price) {
      sfx.error();
      notify('error', `You need ${crate.price - balance} more coins. Play missions and arcade games to earn them!`);
      return;
    }
    const item = rollItem(crate);
    const dupe = save.shop.owned.includes(item.id);
    const refund = dupe ? Math.round(crate.price * DUPE_REFUND) : 0;
    // The result is saved before the animation starts, so closing early never loses it.
    update((s) => ({
      ...s,
      shop: { ...s.shop, spent: s.shop.spent + crate.price, owned: dupe ? s.shop.owned : [...s.shop.owned, item.id] },
      play: { ...s.play, bonusCoins: s.play.bonusCoins + refund, crates: (s.play.crates ?? 0) + 1 },
    }));
    sfx.press();
    setOpening({ crate, item, dupe });
  };

  return (
    <section className="panel">
      <h3>Crates</h3>
      <p className="muted crates__note">
        Paid with coins you earn by playing. Never real money. Odds are listed on each crate. Duplicates refund {DUPE_REFUND * 100}% of the price.
      </p>
      <div className="crates">
        {CRATES.map((c) => (
          <article key={c.id} className={`crate crate--${c.id}`}>
            <div className="crate__art" aria-hidden="true">
              <span className="crate__lid" />
              <span className="crate__box" />
              <span className="crate__glow" />
            </div>
            <strong>{c.name}</strong>
            <span className="muted">{c.blurb}</span>
            <ul className="odds">
              {RARITY_ORDER.filter((r) => c.odds[r] > 0).map((r) => (
                <li key={r} className={`rarity--${r}`}>
                  <span className="rarity-dot" /> {r} <b>{c.odds[r]}%</b>
                </li>
              ))}
            </ul>
            <button className={`btn btn--gold ${balance < c.price ? 'is-short' : ''}`} onClick={() => open(c)}>
              <span className="coin" aria-hidden="true" /> Open · {c.price}
            </button>
          </article>
        ))}
      </div>
      {opening && (
        <CrateOpening
          {...opening}
          onClose={() => setOpening(null)}
          onEquip={() => {
            update((s) => ({ ...s, shop: { ...s.shop, equip: { ...s.shop.equip, [opening.item.slot]: opening.item.id } } }));
            notify('success', `Equipped ${opening.item.name}.`);
            setOpening(null);
          }}
        />
      )}
    </section>
  );
}

const CARD = 112; // px per reel card incl. gap
const WIN_INDEX = 42;
const SPIN_MS = 6200;

function CrateOpening({ crate, item, dupe, onClose, onEquip }: { crate: Crate; item: Item; dupe: boolean; onClose: () => void; onEquip: () => void }) {
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [strip] = useState<Item[]>(() =>
    Array.from({ length: WIN_INDEX + 6 }, (_, i) => (i === WIN_INDEX ? item : rollItem(crate))),
  );
  const [phase, setPhase] = useState<'shake' | 'spin' | 'done'>(reduce ? 'done' : 'shake');
  const [offset, setOffset] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const jitter = useRef((Math.random() - 0.5) * (CARD * 0.6));
  const landed = useRef(false);
  const land = () => {
    if (landed.current) return;
    landed.current = true;
    setPhase('done');
    if (item.rarity === 'legendary' || item.rarity === 'epic') sfx.resurrect();
    else sfx.allDone();
  };

  useEffect(() => {
    if (reduce) {
      sfx.allDone();
      return;
    }
    const t1 = window.setTimeout(() => setPhase('spin'), 900);
    // Ticks slow down like the reel (easeOutQuart): schedule one per card passed.
    const ticks: number[] = [];
    for (let k = 1; k <= WIN_INDEX; k++) {
      const p = k / WIN_INDEX; // fraction of distance
      const t = 1 - Math.pow(1 - p, 1 / 4); // inverse of easeOutQuart
      ticks.push(window.setTimeout(() => sfx.move(), 900 + t * SPIN_MS));
    }
    // Fallback in case transitionend never fires (e.g. a backgrounded tab).
    const t2 = window.setTimeout(() => land(), 900 + SPIN_MS + 2500);
    return () => [t1, t2, ...ticks].forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, reduce]);

  // Once the reel is on screen (at offset 0), measure it and start the spin, so the
  // winning card always stops exactly under the marker.
  useEffect(() => {
    if (phase !== 'spin') return;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => {
        const vw = viewport.current?.clientWidth ?? 600;
        setOffset(-(WIN_INDEX * CARD + CARD / 2 - vw / 2 + jitter.current));
      });
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [phase]);

  return createPortal(
    <div className={`crate-open rarity--${item.rarity} phase--${phase}`} role="dialog" aria-modal="true" aria-label={`Opening ${crate.name}`}>
      <div className="crate-open__title">
        <span className="reveal__tag">{crate.name}</span>
        <h2>{phase === 'done' ? 'You got' : 'Opening...'}</h2>
      </div>

      {phase === 'shake' && (
        <div className={`crate__art crate__art--big crate--${crate.id}`} aria-hidden="true">
          <span className="crate__lid" />
          <span className="crate__box" />
          <span className="crate__glow" />
        </div>
      )}

      {phase !== 'shake' && !reduce && (
        <div className="reel" ref={viewport} aria-hidden={phase !== 'done'}>
          <div className="reel__marker" />
          <div
            className="reel__strip"
            onTransitionEnd={(e) => e.target === e.currentTarget && offset !== 0 && land()}
            style={{
              transform: `translateX(${offset}px)`,
              transition: phase === 'spin' ? `transform ${SPIN_MS}ms cubic-bezier(0.22, 1, 0.36, 1)` : 'none',
            }}
          >
            {strip.map((it, i) => (
              <div key={i} className={`reel__card rarity--${it.rarity} ${phase === 'done' && i === WIN_INDEX ? 'is-win' : ''}`}>
                <ItemPreview id={it.id} size={3} />
                <span>{it.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {phase === 'done' && (
        <div className="crate-open__result">
          <div className="crate-open__rays" aria-hidden="true" />
          <div className={`reveal__item reveal__item--big rarity--${item.rarity}`}>
            <ItemPreview id={item.id} size={6} />
            <span className="rarity-tag">{item.rarity}</span>
          </div>
          <h3>{item.name}</h3>
          <p className="muted">{dupe ? `Duplicate! You already had this, so you got ${Math.round(crate.price * DUPE_REFUND)} coins back.` : item.blurb}</p>
          <div className="reveal__actions">
            {!dupe && (
              <button className="btn btn--primary" onClick={onEquip}>
                Equip now
              </button>
            )}
            <button className="btn" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
