// Coins, shop catalog and achievements. All derived from real history: coins
// come only from active (non-reversed) check-ins and full days, never from
// UI actions, so undoing a check-in also takes its coins back.

import type { Memory, SaveData } from './store';

export const COINS_PER_CHECKIN = 10;
export const COINS_PER_FULL_DAY = 20;
export const COINS_PER_RESURRECTION = 50;

export type ItemKind = 'accessory' | 'scene';
export interface ShopItem {
  id: string;
  kind: ItemKind;
  name: string;
  price: number;
  blurb: string;
}

export const CATALOG: ShopItem[] = [
  { id: 'garden', kind: 'scene', name: 'Sunny garden', price: 0, blurb: 'Grass, flowers and a ball to chase.' },
  { id: 'bedroom', kind: 'scene', name: 'Cozy bedroom', price: 0, blurb: 'A bed, a lamp and a window to the sky.' },
  { id: 'pumpkins', kind: 'scene', name: 'Pumpkin patch', price: 70, blurb: 'Spooky-cute, all year round.' },
  { id: 'library', kind: 'scene', name: 'Moonlit library', price: 90, blurb: 'Bookshelves, a candle and quiet.' },
  { id: 'beach', kind: 'scene', name: 'Moon beach', price: 120, blurb: 'Waves, sand and a glowing moon.' },
  { id: 'bow', kind: 'accessory', name: 'Ribbon bow', price: 30, blurb: 'A little bow for a little friend.' },
  { id: 'partyhat', kind: 'accessory', name: 'Party hat', price: 40, blurb: 'Every check-in is a party.' },
  { id: 'scarf', kind: 'accessory', name: 'Cozy scarf', price: 50, blurb: 'For chilly December nights.' },
  { id: 'witchhat', kind: 'accessory', name: 'Witch hat', price: 80, blurb: 'Very Kiroween.' },
  { id: 'crown', kind: 'accessory', name: 'Tiny crown', price: 150, blurb: 'For true habit royalty.' },
];

export const itemById = (id: string | null) => CATALOG.find((i) => i.id === id) ?? null;

export function coinsEarned(save: SaveData, memory: Memory | null): number {
  const past = save.graveyard.reduce((sum, g) => sum + g.checkIns * COINS_PER_CHECKIN, 0);
  if (!memory) return past;
  return (
    past +
    memory.totalCheckIns * COINS_PER_CHECKIN +
    memory.fullDays * COINS_PER_FULL_DAY +
    memory.resurrected * COINS_PER_RESURRECTION
  );
}

export const coinBalance = (save: SaveData, memory: Memory | null) => Math.max(0, coinsEarned(save, memory) - save.shop.spent);

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  done: boolean;
}

export function achievements(save: SaveData, memory: Memory | null, bestStreak: number): Achievement[] {
  const total = (memory?.totalCheckIns ?? 0) + save.graveyard.reduce((s, g) => s + g.checkIns, 0);
  return [
    { id: 'first', name: 'First steps', desc: 'Complete your first quest', done: total >= 1 },
    { id: 'perfect', name: 'Perfect day', desc: 'Finish every habit in one day', done: (memory?.fullDays ?? 0) >= 1 },
    { id: 'streak3', name: 'On a roll', desc: 'Reach a 3-day full-habit streak', done: bestStreak >= 3 },
    { id: 'thirty', name: 'Habit hero', desc: 'Complete 30 quests', done: total >= 30 },
    { id: 'ghost', name: 'Spooky season', desc: 'Your pet became a ghost (it happens!)', done: (memory?.ghosted ?? 0) >= 1 },
    { id: 'back', name: 'Back from beyond', desc: 'Resurrect your pet', done: (memory?.resurrected ?? 0) >= 1 },
    { id: 'collector', name: 'Collector', desc: 'Own 3 shop items', done: save.shop.owned.filter((id) => (itemById(id)?.price ?? 0) > 0).length >= 3 },
    { id: 'week', name: 'Old friends', desc: 'Spend 7 days together', done: (memory?.daysTogether ?? 0) >= 7 },
  ];
}
