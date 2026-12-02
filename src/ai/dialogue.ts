// Deterministic template dialogue (the fallback voice, and the default until
// the Gemini voice is connected). Follows .kiro/steering/pet-voice.md:
// short, kind, and only about real events from the log.

import type { PetState } from '../engine';
import type { HabitDef } from '../ui/store';

export interface VoiceContext {
  name: string;
  state: PetState;
  habits: HabitDef[];
  checkedToday: string[]; // habit ids
  totalCheckIns: number;
  lastEvent: 'checkin' | 'undo' | 'pause' | 'resume' | 'hatch' | null;
  lastHabitId: string | null;
}

export interface VoiceLine {
  message: string;
  mood: 'happy' | 'sleepy' | 'sassy' | 'spooky' | 'hopeful';
}

const pick = <T,>(arr: T[], seed: number): T => arr[Math.abs(seed) % arr.length]!;

export function templateLine(c: VoiceContext): VoiceLine {
  const seed = c.totalCheckIns + c.checkedToday.length * 7 + Math.floor(c.state.asOf / 3_600_000);
  const habit = c.habits.find((h) => h.id === c.lastHabitId);
  const remaining = c.habits.filter((h) => !c.checkedToday.includes(h.id));
  const { stats, streak } = c.state;

  if (!c.state.alive) {
    const n = streak.currentStreak;
    if (n === 0)
      return {
        mood: 'spooky',
        message: pick(
          [
            'Boo... I remember when we used to do this together.',
            "I've been waiting for you. Three good days. That's all.",
            'The screen feels cold. Bring me back?',
          ],
          seed,
        ),
      };
    return {
      mood: 'hopeful',
      message:
        n === 1
          ? 'One good day... I can feel my toes again.'
          : 'Two good days! One more and I am BACK.',
    };
  }

  if (c.lastEvent === 'hatch') return { mood: 'happy', message: `Hi! I'm ${c.name}. Let's do this.` };
  if (c.lastEvent === 'undo') return { mood: 'sassy', message: 'Undo? Okay, I saw nothing.' };
  if (c.lastEvent === 'pause') return { mood: 'sleepy', message: "Nap time. I'll wait right here. Zzz" };
  if (c.lastEvent === 'resume') return { mood: 'happy', message: "I'm awake! Did you miss me?" };

  if (c.lastEvent === 'checkin' && habit) {
    if (remaining.length === 0)
      return { mood: 'happy', message: 'All habits done today! I feel unstoppable.' };
    return {
      mood: 'happy',
      message: pick(
        [`${habit.label}: done! Yum.`, `You did "${habit.label}"! I'm glowing.`, `${habit.emoji} Logged! Feed me more.`],
        seed,
      ),
    };
  }

  if (c.state.paused) return { mood: 'sleepy', message: 'Zzz... (paused, no stats are dropping)' };
  if (stats.hunger < 25 || stats.happiness < 25)
    return {
      mood: 'sassy',
      message: remaining[0]
        ? `I'm fading a bit... maybe "${remaining[0].label}" today?`
        : "I'm hungry, but you did everything today. Tomorrow!",
    };
  if (stats.energy < 30) return { mood: 'sleepy', message: 'So... sleepy... still here though.' };
  if (remaining.length === 0) return { mood: 'happy', message: 'Everything done today. Proud of us.' };
  if (c.checkedToday.length === 0)
    return {
      mood: 'happy',
      message: pick(
        ['New day! What are we doing first?', `${remaining[0]!.emoji} ${remaining[0]!.label} first?`, 'I believe in you. Mostly.'],
        seed,
      ),
    };
  return { mood: 'happy', message: `${remaining.length} to go today. We've got this.` };
}
