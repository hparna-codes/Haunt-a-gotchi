import { useEffect, useState } from 'react';
import type { PetState } from '../engine';
import { AccessoryArt, PixelSprite, SpeciesArt, type SpriteName } from './sprites';

export type Expression = 'happy' | 'excited' | 'sleeping' | 'hungry' | 'sick' | 'ghost' | 'recovering' | 'celebrate';

export interface Look {
  hat?: string | null;
  costume?: string | null;
  effect?: string | null;
  species?: string;
  stage?: number;
  shiny?: boolean;
}

const EFFECT_GLYPH: Record<string, string> = { hearts: '♥', sparkles: '✦', stars: '★', rainbow: '▬' };
export type Reaction = 'excited' | 'celebrate' | null;

/** Pure mapping from engine state (+ a short-lived UI reaction) to an expression. */
export function expressionOf(state: PetState, reaction: Reaction): Expression {
  if (reaction === 'celebrate') return 'celebrate';
  if (!state.alive) return state.streak.currentStreak > 0 ? 'recovering' : 'ghost';
  if (reaction === 'excited') return 'excited';
  const { hunger, happiness, health, energy } = state.stats;
  if (state.paused || energy < 20) return 'sleeping';
  if (health < 35) return 'sick';
  if (hunger < 30 || happiness < 30) return 'hungry';
  return 'happy';
}

const LABELS: Record<Expression, string> = {
  happy: 'is happy',
  excited: 'is excited',
  sleeping: 'is sleeping',
  hungry: 'looks hungry',
  sick: 'looks unwell',
  ghost: 'is a ghost',
  recovering: 'is a ghost, slowly coming back',
  celebrate: 'is back to life!',
};

function useFrame(ms: number): number {
  const [f, setF] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setF((x) => x + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return f;
}

function spriteFor(expr: Expression, frame: number): SpriteName {
  switch (expr) {
    case 'happy':
      if (frame % 40 >= 30 && frame % 40 < 34) return frame % 2 === 0 ? 'wave' : 'happy';
      return frame % 13 === 0 ? 'blink' : 'happy';
    case 'excited':
    case 'celebrate':
      return 'excited';
    case 'sleeping':
      return 'sleeping';
    case 'hungry':
      return frame % 17 === 0 ? 'blink' : 'hungry';
    case 'sick':
      return 'sick';
    case 'ghost':
      return frame % 15 === 0 ? 'ghostBlink' : 'ghost';
    case 'recovering':
      return frame % 15 === 0 ? 'ghostBlink' : 'ghostHopeful';
  }
}

const PARTICLES: Partial<Record<Expression, { glyph: string; count: number }>> = {
  sleeping: { glyph: 'z', count: 3 },
  excited: { glyph: '✦', count: 6 },
  celebrate: { glyph: '✦', count: 12 },
  ghost: { glyph: '·', count: 5 },
  recovering: { glyph: '✧', count: 4 },
};

export function Pet({
  state,
  reaction,
  name,
  size = 7,
  look = {},
}: {
  state: PetState;
  reaction: Reaction;
  name: string;
  size?: number;
  look?: Look;
}) {
  const frame = useFrame(350);
  const expr = expressionOf(state, reaction);
  const p = PARTICLES[expr];
  // Recovering ghosts become more solid with every completed day.
  const solidity = expr === 'recovering' ? 0.55 + state.streak.currentStreak * 0.15 : undefined;

  return (
    <div
      className={`pet pet--${expr}`}
      style={solidity !== undefined ? ({ '--solid': solidity } as React.CSSProperties) : undefined}
    >
      {p && (
        <div className="particles" aria-hidden="true">
          {Array.from({ length: p.count }, (_, i) => (
            <span key={`${expr}-${i}`} className="particle" style={{ '--i': i, '--n': p.count } as React.CSSProperties}>
              {p.glyph}
            </span>
          ))}
        </div>
      )}
      {look.effect && expr !== 'ghost' && (
        <div className={`effect effect--${look.effect}`} aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} style={{ '--i': i } as React.CSSProperties}>
              {EFFECT_GLYPH[look.effect!] ?? '✦'}
            </span>
          ))}
        </div>
      )}
      <div className={`pet__body ${look.shiny ? 'is-shiny' : ''}`}>
        <PixelSprite name={spriteFor(expr, frame)} size={size} label={`${name} ${LABELS[expr]}`} className="pet__sprite" />
        {expr !== 'ghost' && expr !== 'recovering' && (
          <>
            {look.species && (look.stage ?? 0) > 0 && <SpeciesArt species={look.species} stage={look.stage!} size={size} />}
            {look.costume && <AccessoryArt id={look.costume} size={size} />}
            {look.hat && <AccessoryArt id={look.hat} size={size} />}
          </>
        )}
      </div>
      <div className="pet__shadow" aria-hidden="true" />
    </div>
  );
}
