// The UI's single controller for the current pet. It reads the clock, asks the
// pure engine for state, and turns user actions into validated PetEvents.
// Game state is ONLY ever changed by appending events the engine accepts.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computePetState, isEngineError, MAX_HABITS, MIN_HABITS, type PetEvent, type PetState } from '../engine';
import { templateLine, type VoiceEvent, type VoiceLine } from '../ai/dialogue';
import type { Reaction } from './Pet';
import {
  CHALLENGE_REWARD,
  dailyChallenge,
  discoverySpot,
  isShiny,
  levelInfo,
  perfectDaysThisWeek,
  SPECIES_INFO,
  speciesOf,
  stageOf,
  totalXp,
  weekOf,
  WEEKLY_GOAL,
  WEEKLY_REWARD,
  WELCOME_GIFT,
  XP_PER_INTERACTION,
  type Challenge,
  type Rarity,
  type Species,
} from './progress';
import { ACHIEVEMENT_ITEM, ACHIEVEMENT_XP, achievements, CATALOG, discoveryFor, type Item } from './shop';
import { sfx } from './sound';
import {
  buildMemory,
  countActiveCheckIns,
  effectiveNow,
  newId,
  todaysCheckIns,
  tzOffsetMinutes,
  type HabitDef,
  type Memory,
  localDay,
  type Pet,
  type PlayState,
  type SaveData,
} from './store';

export type ToastKind = 'success' | 'info' | 'error' | 'ghost' | 'reward';
export type Notify = (kind: ToastKind, text: string) => void;
export type Update = (fn: (s: SaveData) => SaveData) => void;

export interface ChatLine extends VoiceLine {
  at: number;
}

export type Act = 'feed' | 'play' | 'pet' | 'talk';
export type Reveal =
  | { kind: 'welcome'; awayHours: number; lastLabel: string | null }
  | { kind: 'level'; level: number; unlocks: Item[] }
  | { kind: 'evolve'; species: Species; stage: number; name: string }
  | { kind: 'achievement'; name: string; reward: string }
  | { kind: 'discovery'; item: Item | null; rarity: Rarity; coins: number };

export interface PetController {
  pet: Pet;
  state: PetState;
  now: number;
  habits: HabitDef[];
  checked: Map<string, string>;
  memory: Memory;
  bestStreak: number;
  line: VoiceLine;
  chat: ChatLine[];
  reaction: Reaction;
  burst: string | null;
  litLantern: number | null;
  toggleHabit: (h: HabitDef) => void;
  togglePause: () => void;
  poke: () => void;
  release: () => void;
  addHabit: (h: HabitDef) => void;
  removeHabit: (id: string) => void;
  renameHabit: (id: string, label: string) => void;
  // progression & daily loop
  today: number;
  xp: ReturnType<typeof levelInfo>;
  species: Species;
  speciesName: string;
  stage: number;
  shiny: boolean;
  actsToday: string[];
  interact: (a: Act) => void;
  challenge: Challenge & { claimed: boolean };
  claimChallenge: () => void;
  weekly: { progress: number; goal: number; claimed: boolean };
  claimWeekly: () => void;
  discovery: { left: number; collected: boolean };
  collectDiscovery: () => void;
  welcomeClaimed: boolean;
  claimWelcome: () => void;
  reveals: Reveal[];
  dismissReveal: () => void;
}

function bestStreakOf(memory: Memory): number {
  const days = [...memory.fullDayList].sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = Number.NaN;
  for (const d of days) {
    run = d === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function usePet(save: SaveData, update: Update, notify: Notify, tick: number): PetController | { error: string } {
  const pet = save.pet!;
  const tz = tzOffsetMinutes();
  const [event, setEvent] = useState<VoiceEvent>('hatch');
  const [eventHabitId, setEventHabitId] = useState<string | null>(null);
  const [reaction, setReaction] = useState<Reaction>(null);
  const [burst, setBurst] = useState<string | null>(null);
  const [litLantern, setLitLantern] = useState<number | null>(null);
  const [chat, setChat] = useState<ChatLine[]>([]);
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
  const activeIds = isEngineError(result) ? pet.habits.map((h) => h.id) : result.activeHabitIds;
  const activeKey = activeIds.join('|');
  const memory = useMemo(
    () => buildMemory(pet, now, tz, activeKey.split('|')),
    [pet, now, tz, activeKey],
  );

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
  const prev = useRef<{ alive: boolean; streak: number; now: number } | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = { alive, streak: ghostStreak, now };
    // Only real forward progress counts; rewinding the demo time machine is not a resurrection.
    if (!p || now < p.now) return;
    const lives = (d: Partial<{ ghosted: number; resurrected: number }>) =>
      update((s) =>
        s.pet
          ? {
              ...s,
              pet: {
                ...s.pet,
                lives: {
                  ghosted: (s.pet.lives?.ghosted ?? 0) + (d.ghosted ?? 0),
                  resurrected: (s.pet.lives?.resurrected ?? 0) + (d.resurrected ?? 0),
                },
              },
            }
          : s,
      );
    if (p.alive && !alive) {
      sfx.ghost();
      setEvent(null);
      notify('ghost', `${pet.name} became a ghost. Three full days bring them back.`);
      lives({ ghosted: 1 });
    } else if (!p.alive && alive) {
      sfx.resurrect();
      setEvent('resurrected');
      react('celebrate', 3200);
      notify('reward', `${pet.name} is alive again! +50 coins`);
      lives({ resurrected: 1 });
    } else if (!alive && ghostStreak > p.streak) {
      sfx.milestone();
      setEvent('milestone');
      setLitLantern(ghostStreak - 1);
      window.setTimeout(() => setLitLantern(null), 1600);
      notify('ghost', `Lantern ${ghostStreak} of 3 lit.`);
    }
  }, [alive, ghostStreak, now, pet.name, notify, react, update]);

  const state = isEngineError(result) ? null : result;
  const habits = pet.habits.filter((h) => activeIds.includes(h.id));
  const line = state
    ? templateLine({ name: pet.name, state, habits, checkedToday: [...checked.keys()], memory, event, eventHabitId, awayHours: Math.round((Date.now() - (save.play.lastSeen || Date.now())) / 3_600_000), speciesName: SPECIES_INFO[speciesOf(memory)].name[stageOf(levelInfo(totalXp(memory, save.play)).level)] })
    : { message: '', mood: 'happy' as const };

  // Keep a short "conversation" of what the pet has said.
  useEffect(() => {
    if (!line.message) return;
    setChat((c) => (c[0]?.message === line.message ? c : [{ ...line, at: Date.now() }, ...c].slice(0, 4)));
  }, [line.message, line.mood]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------- progression & daily loop ---------------- */
  const play = save.play;
  const today = memory.today;
  const dayKey = String(today);
  const dayRec = play.days[dayKey] ?? { acts: [] };
  const xp = levelInfo(totalXp(memory, play));
  const species = speciesOf(memory);
  const stage = stageOf(xp.level);
  const speciesName = SPECIES_INFO[species].name[stage];
  const month = new Date(now + tz * 60_000).getUTCMonth();
  const achList = achievements(save, memory, bestStreakOf(memory), stage, month);
  const achDoneKey = achList.filter((a) => a.done).map((a) => a.id).join(',');
  const [reveals, setReveals] = useState<Reveal[]>([]);
  const pushReveal = useCallback((r: Reveal) => setReveals((q) => [...q, r]), []);

  const setPlay = useCallback(
    (fn: (p: PlayState) => PlayState) => update((s) => ({ ...s, play: fn(s.play) })),
    [update],
  );

  // Welcome back: once per app open, if the player has been away a while.
  const welcomed = useRef(false);
  useEffect(() => {
    if (welcomed.current) return;
    welcomed.current = true;
    const last = play.lastSeen;
    const away = last ? (Date.now() - last) / 3_600_000 : 0;
    if (last && (away >= 4 || localDay(last, tz) !== localDay(Date.now(), tz))) {
      const lastCheck = [...pet.log].reverse().find((e) => e.type === 'CheckIn');
      const lastLabel = lastCheck && lastCheck.type === 'CheckIn' ? pet.habits.find((h) => h.id === lastCheck.habitId)?.label ?? null : null;
      pushReveal({ kind: 'welcome', awayHours: Math.round(away), lastLabel });
      setEvent('welcome');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Remember when we were last here (real clock, not the demo offset).
  useEffect(() => {
    setPlay((p) => ({ ...p, lastSeen: Date.now() }));
  }, [tick, setPlay]);

  // Level-ups, evolutions and achievements: each revealed and rewarded exactly once.
  // Rewards are computed inside the updater from the *latest* save, so running this
  // effect twice (React StrictMode, fast re-renders) can never grant anything twice.
  const revealed = useRef(new Set<string>());
  useEffect(() => {
    const p = save.play;
    const newAch = achList.filter((a) => a.done && !p.seenAch.includes(a.id));
    if (xp.level <= p.seenLevel && stage <= p.seenStage && newAch.length === 0) return;
    const once = (key: string, fn: () => void) => {
      if (revealed.current.has(key)) return;
      revealed.current.add(key);
      fn();
    };
    if (xp.level > p.seenLevel)
      once(`level:${xp.level}`, () => {
        const unlocks = CATALOG.filter((i) => i.source.kind === 'level' && i.source.level <= xp.level && !save.shop.owned.includes(i.id));
        sfx.allDone();
        pushReveal({ kind: 'level', level: xp.level, unlocks });
        setEvent('levelup');
      });
    if (stage > p.seenStage)
      once(`stage:${stage}`, () => {
        sfx.resurrect();
        react('celebrate', 3000);
        pushReveal({ kind: 'evolve', species, stage, name: SPECIES_INFO[species].name[stage] });
        setEvent('evolve');
      });
    newAch.forEach((a) =>
      once(`ach:${a.id}`, () => {
        sfx.milestone();
        notify('reward', `Achievement: ${a.name}! ${a.reward}`);
      }),
    );
    const level = xp.level;
    const doneIds = achList.filter((a) => a.done).map((a) => a.id);
    update((s) => {
      const fresh = doneIds.filter((id) => !s.play.seenAch.includes(id));
      const grant = [
        ...(level > s.play.seenLevel ? CATALOG.filter((i) => i.source.kind === 'level' && i.source.level <= level).map((i) => i.id) : []),
        ...fresh.flatMap((id) => (ACHIEVEMENT_ITEM[id] ? [ACHIEVEMENT_ITEM[id]!] : [])),
      ];
      const xpGain = fresh.filter((id) => !ACHIEVEMENT_ITEM[id]).length * ACHIEVEMENT_XP;
      return {
        ...s,
        shop: { ...s.shop, owned: [...new Set([...s.shop.owned, ...grant])] },
        play: {
          ...s.play,
          seenLevel: Math.max(s.play.seenLevel, level),
          seenStage: Math.max(s.play.seenStage, stage),
          seenAch: [...new Set([...s.play.seenAch, ...fresh])],
          bonusXp: s.play.bonusXp + xpGain,
        },
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [xp.level, stage, achDoneKey]);

  if (!state) return { error: (result as { reason: string }).reason };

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
  const ts = () => effectiveNow(pet.log, save.timeOffsetMs);
  const ghost = !state.alive;

  const toggleHabit = (h: HabitDef) => {
    if (busy.current) return; // guards double-clicks; the engine also rejects duplicate check-ins
    busy.current = true;
    window.setTimeout(() => (busy.current = false), 300);
    const existing = checked.get(h.id);
    if (existing) {
      if (append({ type: 'Reversal', ts: ts(), reversesCheckInId: existing })) {
        sfx.undo();
        setEvent('undo');
        notify('info', `Undid "${h.label}" (coins returned).`);
      }
      return;
    }
    if (append({ type: 'CheckIn', ts: ts(), habitId: h.id, id: newId() })) {
      const doneCount = habits.filter((x) => checked.has(x.id)).length;
      const all = doneCount + 1 === habits.length;
      if (all) sfx.allDone();
      else sfx.checkIn(habits.indexOf(h));
      setEvent(all ? 'allDone' : 'checkin');
      setEventHabitId(h.id);
      setBurst(h.id);
      window.setTimeout(() => setBurst(null), 900);
      if (!ghost) react('excited', 1800);
      notify(
        'reward',
        ghost
          ? `"${h.label}" counts toward bringing ${pet.name} back. +10 coins`
          : all
            ? 'Every quest done today! +10 coins, +20 perfect-day bonus'
            : `Quest complete: "${h.label}". +10 coins`,
      );
    }
  };

  const togglePause = () => {
    if (append(state.paused ? { type: 'Resume', ts: ts() } : { type: 'Pause', ts: ts() })) {
      sfx.press();
      setEvent(state.paused ? 'resume' : 'pause');
      notify('info', state.paused ? 'Welcome back! Stats are moving again.' : 'Vacation mode on. Nothing drains while you are away.');
    }
  };

  const poke = () => {
    sfx.chirp();
    setEvent('poke');
    if (!ghost) react('excited', 900);
  };

  const release = () => {
    if (!window.confirm(`Lay ${pet.name} to rest in the graveyard and start a new life?`)) return;
    sfx.ghost();
    update((s) => ({
      ...s,
      timeOffsetMs: 0,
      pet: null,
      // A new pet starts its own level journey; collection and coins are kept.
      play: { ...s.play, bonusXp: 0, seenLevel: 1, seenStage: 0 },
      graveyard: [
        {
          name: pet.name,
          habits: pet.habits.filter((h) => activeIds.includes(h.id)),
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

  const addHabit = (h: HabitDef) => {
    if (habits.length >= MAX_HABITS) return notify('error', `A pet can follow at most ${MAX_HABITS} habits.`);
    if (habits.some((x) => x.id === h.id)) return notify('info', `"${h.label}" is already a quest.`);
    const candidate = [...pet.log, { type: 'HabitAdded' as const, ts: ts(), habitId: h.id }];
    const check = computePetState(candidate, effectiveNow(candidate, save.timeOffsetMs), tz);
    if (isEngineError(check)) return notify('error', `That didn't work: ${check.reason}`);
    sfx.press();
    update((s) =>
      s.pet
        ? {
            ...s,
            pet: {
              ...s.pet,
              log: candidate,
              habits: s.pet.habits.some((x) => x.id === h.id) ? s.pet.habits : [...s.pet.habits, h],
            },
          }
        : s,
    );
    notify('success', `New quest: "${h.label}".`);
  };

  const removeHabit = (id: string) => {
    if (habits.length <= MIN_HABITS) return notify('error', 'Your pet needs at least one habit.');
    const h = habits.find((x) => x.id === id);
    if (append({ type: 'HabitRemoved', ts: ts(), habitId: id })) {
      sfx.undo();
      notify('info', `Removed "${h?.label ?? 'habit'}". Its history is kept.`);
    }
  };

  const interact = (a: Act) => {
    if (a === 'feed') sfx.checkIn(0);
    else if (a === 'play') sfx.move();
    else sfx.chirp();
    setEvent(a);
    setEventHabitId(String(Date.now()));
    if (!ghost) react('excited', 1200);
    if (!dayRec.acts.includes(a)) notify('reward', `+${XP_PER_INTERACTION} XP for spending time together`);
    setPlay((p) => {
      const d = p.days[dayKey] ?? { acts: [] };
      if (d.acts.includes(a)) return p; // once per interaction per day
      return { ...p, bonusXp: p.bonusXp + XP_PER_INTERACTION, days: { ...p.days, [dayKey]: { ...d, acts: [...d.acts, a] } } };
    });
  };

  const reversedIds = new Set(pet.log.flatMap((e) => (e.type === 'Reversal' && e.ts <= now ? [e.reversesCheckInId] : [])));
  const firstToday = pet.log.find((e) => e.type === 'CheckIn' && e.ts <= now && !reversedIds.has(e.id) && localDay(e.ts, tz) === today);
  const firstHour = firstToday ? new Date(firstToday.ts + tz * 60_000).getUTCHours() : null;
  const ch = dailyChallenge(today, habits, memory, dayRec.acts, firstHour);
  const challenge = { ...ch, claimed: !!dayRec.challenge };
  const claimChallenge = () => {
    if (challenge.claimed || ch.progress < ch.goal) return;
    sfx.allDone();
    setPlay((p) => {
      const d = p.days[dayKey] ?? { acts: [] };
      if (d.challenge) return p;
      return {
        ...p,
        bonusCoins: p.bonusCoins + CHALLENGE_REWARD.coins,
        bonusXp: p.bonusXp + CHALLENGE_REWARD.xp,
        days: { ...p.days, [dayKey]: { ...d, challenge: true } },
      };
    });
    notify('reward', `Challenge complete! +${CHALLENGE_REWARD.coins} coins, +${CHALLENGE_REWARD.xp} XP`);
  };

  const weekKey = String(weekOf(today));
  const weekly = { progress: perfectDaysThisWeek(memory, today), goal: WEEKLY_GOAL, claimed: !!play.weekly[weekKey] };
  const claimWeekly = () => {
    if (weekly.claimed || weekly.progress < weekly.goal) return;
    sfx.resurrect();
    setPlay((p) =>
      p.weekly[weekKey]
        ? p
        : { ...p, weekly: { ...p.weekly, [weekKey]: true }, bonusCoins: p.bonusCoins + WEEKLY_REWARD.coins, bonusXp: p.bonusXp + WEEKLY_REWARD.xp },
    );
    notify('reward', `Weekly challenge! +${WEEKLY_REWARD.coins} coins, +${WEEKLY_REWARD.xp} XP`);
  };

  const petSeed = pet.log[0]?.ts ?? 0;
  const discovery = { left: discoverySpot(petSeed, today), collected: !!dayRec.discovery };
  const collectDiscovery = () => {
    if (dayRec.discovery) return;
    const found = discoveryFor(petSeed, today, save.shop.owned);
    sfx.milestone();
    setEvent('discovery');
    react('excited', 1500);
    update((s) => {
      const d = s.play.days[dayKey] ?? { acts: [] };
      if (d.discovery) return s; // one discovery per day
      return {
        ...s,
        shop: found.item ? { ...s.shop, owned: [...new Set([...s.shop.owned, found.item.id])] } : s.shop,
        play: { ...s.play, bonusCoins: s.play.bonusCoins + found.coins, days: { ...s.play.days, [dayKey]: { ...d, discovery: found.item?.id ?? 'coins' } } },
      };
    });
    pushReveal({ kind: 'discovery', item: found.item, rarity: found.rarity, coins: found.coins });
  };

  const claimWelcome = () => {
    if (dayRec.welcome) return;
    sfx.allDone();
    setPlay((p) => {
      const d = p.days[dayKey] ?? { acts: [] };
      if (d.welcome) return p;
      return { ...p, bonusCoins: p.bonusCoins + WELCOME_GIFT, days: { ...p.days, [dayKey]: { ...d, welcome: true } } };
    });
    notify('reward', `Welcome gift: +${WELCOME_GIFT} coins`);
  };

  const renameHabit = (id: string, label: string) => {
    const clean = label.trim().slice(0, 24);
    if (!clean) return;
    update((s) => (s.pet ? { ...s, pet: { ...s.pet, habits: s.pet.habits.map((h) => (h.id === id ? { ...h, label: clean } : h)) } } : s));
    notify('success', `Mission renamed to "${clean}".`);
  };

  return {
    today,
    xp,
    species,
    speciesName,
    stage,
    shiny: isShiny(pet),
    actsToday: dayRec.acts,
    interact,
    challenge,
    claimChallenge,
    weekly,
    claimWeekly,
    discovery,
    collectDiscovery,
    welcomeClaimed: !!dayRec.welcome,
    claimWelcome,
    reveals,
    dismissReveal: () => setReveals((q) => q.slice(1)),
    renameHabit,
    pet,
    state,
    now,
    habits,
    checked,
    memory,
    bestStreak: bestStreakOf(memory),
    line,
    chat,
    reaction,
    burst,
    litLantern,
    toggleHabit,
    togglePause,
    poke,
    release,
    addHabit,
    removeHabit,
  };
}
