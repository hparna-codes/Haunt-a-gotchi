// The UI's single controller for the current pet. It reads the clock, asks the
// pure engine for state, and turns user actions into validated PetEvents.
// Game state is ONLY ever changed by appending events the engine accepts.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computePetState, isEngineError, MAX_HABITS, MIN_HABITS, type PetEvent, type PetState } from '../engine';
import { templateLine, type VoiceEvent, type VoiceLine } from '../ai/dialogue';
import type { Reaction } from './Pet';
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
  type Pet,
  type SaveData,
} from './store';

export type ToastKind = 'success' | 'info' | 'error' | 'ghost' | 'reward';
export type Notify = (kind: ToastKind, text: string) => void;
export type Update = (fn: (s: SaveData) => SaveData) => void;

export interface ChatLine extends VoiceLine {
  at: number;
}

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
    ? templateLine({ name: pet.name, state, habits, checkedToday: [...checked.keys()], memory, event, eventHabitId })
    : { message: '', mood: 'happy' as const };

  // Keep a short "conversation" of what the pet has said.
  useEffect(() => {
    if (!line.message) return;
    setChat((c) => (c[0]?.message === line.message ? c : [{ ...line, at: Date.now() }, ...c].slice(0, 4)));
  }, [line.message, line.mood]); // eslint-disable-line react-hooks/exhaustive-deps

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

  return {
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
