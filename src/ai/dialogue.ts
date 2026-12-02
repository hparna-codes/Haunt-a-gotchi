// Deterministic template dialogue: the pet's voice until (and whenever) the
// Gemini voice is unavailable. Follows .kiro/steering/pet-voice.md: short,
// kind, and ONLY about real facts derived from the event log (see Memory).
// Personality comes from consistency over time; it never changes game state.

import type { PetState } from '../engine';
import type { HabitDef, Memory } from '../ui/store';

export type VoiceEvent = 'checkin' | 'allDone' | 'undo' | 'pause' | 'resume' | 'hatch' | 'milestone' | 'resurrected' | 'poke' | null;

export interface VoiceContext {
  name: string;
  state: PetState;
  habits: HabitDef[];
  checkedToday: string[];
  memory: Memory;
  event: VoiceEvent;
  eventHabitId: string | null;
}

export interface VoiceLine {
  message: string;
  mood: 'happy' | 'sleepy' | 'sassy' | 'spooky' | 'hopeful';
}

const pick = <T,>(arr: T[], seed: number): T => arr[Math.abs(seed) % arr.length]!;
const lower = (s: string) => s.toLowerCase();

export function templateLine(c: VoiceContext): VoiceLine {
  const m = c.memory;
  const seed = m.totalCheckIns * 3 + c.checkedToday.length * 7 + Math.floor(c.state.asOf / 3_600_000);
  const label = (id: string | null) => c.habits.find((h) => h.id === id)?.label ?? 'that';
  const remaining = c.habits.filter((h) => !c.checkedToday.includes(h.id));
  const fav = m.favoriteHabitId ? label(m.favoriteHabitId) : null;
  const { stats, streak } = c.state;
  const sassy = m.personality === 'sassy';

  // ---- Ghost: remembers its previous life ----
  if (!c.state.alive) {
    const n = streak.currentStreak;
    if (c.event === 'milestone')
      return { mood: 'hopeful', message: n >= 2 ? 'Two lanterns lit! I can almost feel my feet.' : 'A lantern lit! I feel... warmer.' };
    if (n === 0) {
      const memories = [
        fav ? `I remember our ${lower(fav)} days... ${m.perHabit[m.favoriteHabitId!]} of them.` : 'I remember the day I hatched. You picked me.',
        `${m.daysTogether} days together, and I'm still here. Boo.`,
        'Three full days and I come back. I believe in you.',
      ];
      if (m.ghosted > 1) memories.push("Ghost again? I'm getting good at floating.");
      return { mood: 'spooky', message: pick(memories, seed) };
    }
    return { mood: 'hopeful', message: n === 1 ? 'One good day... I can feel my toes again.' : 'Two good days! One more and I am BACK.' };
  }

  // ---- Reactions to what just happened ----
  switch (c.event) {
    case 'resurrected':
      return {
        mood: 'happy',
        message: m.resurrected > 1 ? `Back AGAIN! Life #${m.resurrected + 1}. Let's keep it.` : "I'M ALIVE! You actually did it!",
      };
    case 'hatch':
      return { mood: 'happy', message: `Hi! I'm ${c.name}. You're my favorite human.` };
    case 'undo':
      return { mood: 'sassy', message: 'Undo? Okay. I saw nothing.' };
    case 'pause':
      return { mood: 'sleepy', message: "Vacation mode. I'll nap until you're back." };
    case 'resume':
      return { mood: 'happy', message: 'Good morning! Did you miss me?' };
    case 'allDone':
      return {
        mood: 'happy',
        message: m.fullDays > 1 ? `Every habit done. That's ${m.fullDays} perfect days!` : 'Every habit done today! I feel unstoppable.',
      };
    case 'checkin': {
      const count = m.perHabit[c.eventHabitId ?? ''] ?? 1;
      const name = label(c.eventHabitId);
      if (count === 1) return { mood: 'happy', message: `First time "${name}"! A new flavor!` };
      if (count % 5 === 0) return { mood: 'happy', message: `"${name}" number ${count}! I'm keeping count.` };
      return {
        mood: 'happy',
        message: pick([`${name}: done! Yum.`, `${name}? You're on it. Nom.`, `That's ${count}× "${lower(name)}" now.`], seed),
      };
    }
    case 'poke':
      return {
        mood: 'happy',
        message: pick(['Hehe, that tickles!', `Hi! It's me, ${c.name}.`, 'Boop received.', 'Pet me again. For science.'], seed),
      };
    default:
      break;
  }

  // ---- Idle chatter based on condition and history ----
  if (c.state.paused) return { mood: 'sleepy', message: 'Zzz... (paused, nothing is draining)' };
  if (stats.health < 35)
    return {
      mood: 'sleepy',
      message: remaining[0] ? `Feeling wobbly... maybe "${remaining[0].label}"?` : "I'm tired, but you did everything. Tomorrow!",
    };
  if (stats.hunger < 30 || stats.happiness < 30)
    return {
      mood: 'sassy',
      message: remaining[0] ? `Tummy rumbling. "${remaining[0].label}" sounds tasty.` : 'Hungry, but proud. See you tomorrow.',
    };
  if (stats.energy < 25) return { mood: 'sleepy', message: 'So... sleepy... still here though.' };
  if (remaining.length === 0) return { mood: 'happy', message: 'All done today. Proud of us.' };
  if (m.missedYesterday.length > 0 && c.checkedToday.length === 0)
    return {
      mood: sassy ? 'sassy' : 'happy',
      message: sassy
        ? `We skipped "${label(m.missedYesterday[0]!)}" yesterday. Today?`
        : `Yesterday was quiet. Fresh start? "${label(m.missedYesterday[0]!)}"?`,
    };
  if (c.checkedToday.length === 0)
    return {
      mood: 'happy',
      message: pick(
        [
          m.daysTogether > 0 ? `Day ${m.daysTogether + 1} together! What first?` : 'New day! What are we doing first?',
          fav ? `${fav} again? You're good at that one.` : `How about "${remaining[0]!.label}"?`,
          sassy ? 'I believe in you. Mostly.' : 'I believe in you!',
        ],
        seed,
      ),
    };
  return { mood: 'happy', message: `${remaining.length} more to go. We've got this.` };
}
