// Collection catalog, coins and achievements. Coins come only from real
// history (check-ins, perfect days, resurrections) plus one-time claimed
// rewards stored in PlayState — never from repeatable UI actions.

import { discoveryRarity, hash, type Rarity } from './progress';
import type { Memory, SaveData, Slot } from './store';

export const COINS_PER_CHECKIN = 10;
export const COINS_PER_FULL_DAY = 20;
export const COINS_PER_RESURRECTION = 50;

export type Source =
  | { kind: 'free' }
  | { kind: 'shop'; price: number }
  | { kind: 'discovery' }
  | { kind: 'level'; level: number }
  | { kind: 'achievement'; id: string };

export interface Item {
  id: string;
  slot: Slot;
  name: string;
  rarity: Rarity;
  blurb: string; // each collectible has a little personality
  source: Source;
}

const I = (id: string, slot: Slot, name: string, rarity: Rarity, blurb: string, source: Source): Item => ({ id, slot, name, rarity, blurb, source });

export const CATALOG: Item[] = [
  // Worlds
  I('garden', 'scene', 'Sunny garden', 'common', 'Grass, flowers and a ball to chase.', { kind: 'free' }),
  I('bedroom', 'scene', 'Cozy bedroom', 'common', 'Where your pet sleeps. Lamp glows at night.', { kind: 'free' }),
  I('pumpkins', 'scene', 'Pumpkin patch', 'uncommon', 'Spooky-cute, all year round.', { kind: 'shop', price: 70 }),
  I('library', 'scene', 'Moonlit library', 'rare', 'Bookshelves and a candle that never melts.', { kind: 'shop', price: 90 }),
  I('beach', 'scene', 'Moon beach', 'rare', 'Waves, sand and a shell that hums.', { kind: 'shop', price: 120 }),
  I('arcade', 'scene', 'Arcade room', 'epic', 'Your pet’s own retro arcade. High score: you.', { kind: 'level', level: 4 }),
  // Hats
  I('bow', 'hat', 'Ribbon bow', 'common', 'Tied with love, slightly crooked.', { kind: 'shop', price: 30 }),
  I('partyhat', 'hat', 'Party hat', 'common', 'Every cleared mission is a party.', { kind: 'shop', price: 40 }),
  I('beanie', 'hat', 'Pom beanie', 'common', 'Found in the snow. Still warm.', { kind: 'discovery' }),
  I('witchhat', 'hat', 'Witch hat', 'uncommon', 'Very Kiroween.', { kind: 'shop', price: 80 }),
  I('flowercrown', 'hat', 'Flower crown', 'rare', 'Smells like a good morning.', { kind: 'discovery' }),
  I('tophat', 'hat', 'Top hat', 'epic', 'For a very distinguished ghost.', { kind: 'discovery' }),
  I('crown', 'hat', 'Tiny crown', 'legendary', 'Awarded for a whole week together.', { kind: 'achievement', id: 'week' }),
  I('halo', 'hat', 'Halo', 'legendary', 'Glows softly. Nobody knows where it came from.', { kind: 'discovery' }),
  // Costumes
  I('bowtie', 'costume', 'Bow tie', 'common', 'Instantly 20% more dapper.', { kind: 'discovery' }),
  I('glasses', 'costume', 'Round glasses', 'uncommon', 'For reading the fine print of life.', { kind: 'discovery' }),
  I('scarf', 'costume', 'Cozy scarf', 'uncommon', 'For chilly December nights.', { kind: 'shop', price: 50 }),
  I('cape', 'costume', 'Hero cape', 'rare', 'Flaps dramatically when it hops.', { kind: 'discovery' }),
  // Toys
  I('ball', 'toy', 'Bouncy ball', 'common', 'Boing. Boing. Boing.', { kind: 'discovery' }),
  I('duck', 'toy', 'Rubber duck', 'common', 'Squeaks when tapped. Judges silently.', { kind: 'discovery' }),
  I('yoyo', 'toy', 'Yo-yo', 'uncommon', 'Walk the dog, ghost style.', { kind: 'shop', price: 35 }),
  I('teddy', 'toy', 'Teddy bear', 'rare', 'Your pet’s best friend after you.', { kind: 'discovery' }),
  I('robot', 'toy', 'Wind-up robot', 'epic', 'Beep. Boop. Beep.', { kind: 'discovery' }),
  // Decorations
  I('plant', 'decoration', 'Potted plant', 'common', 'Grows a little every time you visit.', { kind: 'discovery' }),
  I('lantern', 'decoration', 'Paper lantern', 'uncommon', 'Guides lost ghosts home.', { kind: 'shop', price: 45 }),
  I('jack', 'decoration', 'Jack-o’-lantern', 'uncommon', 'Grins at night.', { kind: 'discovery' }),
  I('gramophone', 'decoration', 'Gramophone', 'rare', 'Plays music only ghosts can hear.', { kind: 'discovery' }),
  I('trophy', 'decoration', 'Evolution trophy', 'rare', 'Proof your pet grew up.', { kind: 'achievement', id: 'evolve' }),
  I('cabinet', 'decoration', 'Mini arcade cabinet', 'epic', 'Insert coin to continue.', { kind: 'level', level: 5 }),
  // Effects
  I('hearts', 'effect', 'Floating hearts', 'uncommon', 'Love you can see.', { kind: 'discovery' }),
  I('sparkles', 'effect', 'Sparkle aura', 'rare', 'Unlocked at level 3.', { kind: 'level', level: 3 }),
  I('stars', 'effect', 'Shooting stars', 'epic', 'Make a wish.', { kind: 'discovery' }),
  I('rainbow', 'effect', 'Rainbow trail', 'legendary', 'Unlocked at level 7.', { kind: 'level', level: 7 }),
];

export const itemById = (id: string | null) => CATALOG.find((i) => i.id === id) ?? null;
export const SLOT_LABEL: Record<Slot, string> = {
  scene: 'Worlds',
  hat: 'Hats',
  costume: 'Costumes',
  toy: 'Toys',
  decoration: 'Decorations',
  effect: 'Effects',
};

export function howToGet(item: Item): string {
  const s = item.source;
  switch (s.kind) {
    case 'free':
      return 'Starter item';
    case 'shop':
      return `Shop · ${s.price} coins`;
    case 'discovery':
      return 'Daily discovery';
    case 'level':
      return `Reach level ${s.level}`;
    case 'achievement':
      return 'Achievement reward';
  }
}

/** Today's free discovery for this pet: deterministic, once per day. Owned-already → coins instead. */
export function discoveryFor(petSeed: number, day: number, owned: string[]): { item: Item | null; rarity: Rarity; coins: number } {
  const rarity = discoveryRarity(petSeed, day);
  const pool = CATALOG.filter((i) => i.source.kind === 'discovery' && i.rarity === rarity && !owned.includes(i.id));
  if (pool.length === 0) return { item: null, rarity, coins: { common: 10, uncommon: 20, rare: 35, epic: 60, legendary: 100 }[rarity] };
  return { item: pool[hash(`pick:${petSeed}:${day}`) % pool.length]!, rarity, coins: 0 };
}

/** Rotating shop: 3 shop items per day plus everything already owned stays equippable. */
export function shopToday(day: number): Item[] {
  const pool = CATALOG.filter((i) => i.source.kind === 'shop');
  const picks: Item[] = [];
  let k = 0;
  while (picks.length < 3 && k < 50) {
    const it = pool[hash(`shop:${day}:${k++}`) % pool.length]!;
    if (!picks.includes(it)) picks.push(it);
  }
  return picks;
}

export function coinsEarned(save: SaveData, memory: Memory | null): number {
  const past = save.graveyard.reduce((sum, g) => sum + g.checkIns * COINS_PER_CHECKIN, 0);
  const live = memory
    ? memory.totalCheckIns * COINS_PER_CHECKIN + memory.fullDays * COINS_PER_FULL_DAY + memory.resurrected * COINS_PER_RESURRECTION
    : 0;
  return past + live + save.play.bonusCoins;
}

export const coinBalance = (save: SaveData, memory: Memory | null) => Math.max(0, coinsEarned(save, memory) - save.shop.spent);

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  done: boolean;
  reward: string; // text shown to the player
}

export function achievements(save: SaveData, memory: Memory | null, bestStreak: number, stage: number, month: number): Achievement[] {
  const total = (memory?.totalCheckIns ?? 0) + save.graveyard.reduce((s, g) => s + g.checkIns, 0);
  const activeDays = memory ? Object.keys(memory.dayHabits).length : 0;
  const owned = save.shop.owned.filter((id) => itemById(id)?.source.kind !== 'free').length;
  const slotsComplete = (['toy', 'decoration', 'hat', 'costume', 'effect'] as Slot[]).some((slot) =>
    CATALOG.filter((i) => i.slot === slot).every((i) => save.shop.owned.includes(i.id)),
  );
  return [
    { id: 'first', name: 'First steps', desc: 'Clear your first mission', done: total >= 1, reward: '+50 XP' },
    { id: 'perfect', name: 'Perfect day', desc: 'Clear every mission in one day', done: (memory?.fullDays ?? 0) >= 1, reward: '+50 XP' },
    { id: 'streak3', name: 'On a roll', desc: 'Reach a 3-day perfect streak', done: bestStreak >= 3, reward: '+50 XP' },
    { id: 'week', name: 'Old friends', desc: 'Play on 7 different days', done: activeDays >= 7, reward: 'Tiny crown' },
    { id: 'evolve', name: 'Metamorphosis', desc: 'Evolve your pet for the first time', done: stage >= 1, reward: 'Evolution trophy' },
    { id: 'thirty', name: 'Habit hero', desc: 'Clear 30 missions', done: total >= 30, reward: '+50 XP' },
    { id: 'back', name: 'Back from beyond', desc: 'Bring your pet back from the haunting', done: (memory?.resurrected ?? 0) >= 1, reward: '+50 XP' },
    { id: 'collector', name: 'Collector', desc: 'Own 8 collectibles', done: owned >= 8, reward: '+50 XP' },
    { id: 'complete', name: 'Completionist', desc: 'Complete any collection category', done: slotsComplete, reward: '+50 XP' },
    { id: 'winter', name: 'Winter spirit', desc: 'Clear a mission in December', done: month === 11 && (memory?.totalCheckIns ?? 0) > 0, reward: '+50 XP' },
    { id: 'month', name: 'Lifelong friends', desc: 'Play on 30 different days', done: activeDays >= 30, reward: '+50 XP' },
  ];
}

export const ACHIEVEMENT_ITEM: Record<string, string> = { week: 'crown', evolve: 'trophy' };
export const ACHIEVEMENT_XP = 50;
