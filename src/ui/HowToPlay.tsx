import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './icons';
import { PixelSprite } from './sprites';

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: '1. Hatch your pet',
    body: ['Pick 1 to 3 real-life habits, watch the egg hatch, and give your pet a name.'],
  },
  {
    title: '2. Clear your daily missions',
    body: [
      'Each habit is a mission. When you actually do it, tap the mission (or select it with A / C and press B).',
      'Every mission gives +10 coins and +20 XP and feeds your pet. Doing all of them in one day is a perfect day: +20 coins, +30 XP.',
      'Tapped by mistake? Tap again to undo. The reward goes back too.',
    ],
  },
  {
    title: '3. Keep your pet happy',
    body: [
      'Food, Joy, Health and Energy slowly drop over time. Missions refill them.',
      'Going away? Turn on Vacation mode in Settings and nothing drains.',
      'Feed, Play, Pet and Talk with your pet once a day for bonus XP.',
    ],
  },
  {
    title: '4. Daily surprises',
    body: [
      'A sparkle ✦ hides in your pet\u2019s world every day. Tap it for a free collectible.',
      'There is a new daily challenge every day and a weekly challenge (4 perfect days). Claim them for coins and XP.',
    ],
  },
  {
    title: '5. Level up and evolve',
    body: [
      'XP raises your level. At levels 3 and 6 your pet evolves, and its species depends on which habits you do most.',
      'Some pets hatch shiny. It\u2019s rare!',
    ],
  },
  {
    title: '6. Collect',
    body: [
      'Earn hats, costumes, toys, decorations, effects and new worlds from discoveries, levels, achievements and the daily shop.',
      'Equip them in Collection. Rarity goes Common → Uncommon → Rare → Epic → Legendary.',
    ],
  },
  {
    title: '7. The Haunting',
    body: [
      'If health reaches 0, your pet becomes a ghost. It isn\u2019t gone and it remembers you.',
      'Clear every mission on 3 days in a row to light 3 lanterns and bring it back.',
    ],
  },
];

export function HowToPlay({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="reveal-backdrop" role="dialog" aria-modal="true" aria-label="How to play" onClick={onClose}>
      <div className="reveal howto" onClick={(e) => e.stopPropagation()}>
        <button className="howto__close" onClick={onClose} aria-label="Close">
          <Icon name="x" size={18} />
        </button>
        <span className="reveal__tag">How to play</span>
        <div className="howto__hero">
          <PixelSprite name="happy" size={5} label="" className="bob" />
        </div>
        <h2>Your habits are alive</h2>
        <div className="howto__body">
          {SECTIONS.map((s) => (
            <section key={s.title}>
              <h3>{s.title}</h3>
              {s.body.map((b) => (
                <p key={b}>{b}</p>
              ))}
            </section>
          ))}
          <p className="howto__tip">Tip: Settings → Demo time machine lets you jump ahead in time to see decay, evolution and the haunting.</p>
        </div>
        <button className="btn btn--primary" onClick={onClose}>
          Let&apos;s play
        </button>
      </div>
    </div>,
    document.body,
  );
}
