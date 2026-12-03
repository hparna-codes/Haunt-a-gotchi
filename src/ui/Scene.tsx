// The pet's little world: an original pixel-art scene that changes with the
// environment you own, the time of day, the season and the weather, and turns
// into a haunted room while the pet is a ghost.

import type { ReactNode } from 'react';
import { ItemArt } from './sprites';

type Palette = Record<string, string>;

function Art({ rows, pal, size = 4, className, label }: { rows: string[]; pal: Palette; size?: number; className?: string; label?: string }) {
  const w = Math.max(...rows.map((r) => r.length));
  const rects: JSX.Element[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const fill = pal[row[x]!];
      if (fill) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={fill} />);
    }
  });
  return (
    <svg
      className={className}
      width={w * size}
      height={rows.length * size}
      viewBox={`0 0 ${w} ${rows.length}`}
      shapeRendering="crispEdges"
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
    >
      {rects}
    </svg>
  );
}

const TREE = [
  '....GGGG....', '..GGGGGGGG..', '.GGgGGGGgGG.', 'GGGGGGgGGGGG', 'GgGGGGGGGGgG', 'GGGGgGGGGGGG',
  '.GGGGGGgGGG.', '..GGGGGGGG..', '....GbbG....', '.....bb.....', '.....bb.....', '.....bb.....', '....bbbb....',
];
const FLOWER = ['.p.p.', 'ppypp', '.ppp.', '..g..', '.gg..', '..g..'];
const BALL = ['.rrrr.', 'rrwwrr', 'rwwwwr', 'rrwwrr', 'rrrrrr', '.rrrr.'];
const BED = [
  'ff..................', 'ff..................', 'ffpppp..............', 'ffppppssssssssssssff',
  'ffssssssssssssssssff', 'ffssssssssssssssssff', 'ffffffffffffffffffff', 'ff................ff',
];
const LAMP = ['.yyyy.', 'yyyyyy', 'yyyyyy', '..kk..', '..kk..', '..kk..', '..kk..', '.kkkk.'];
const PUMPKIN = ['....s....', '..ooOoo..', '.oeoOoeo.', 'ooooOoooo', 'oeeeOeeeo', '.ooooooo.', '..ooooo..'];
const SHELF = [
  'wwwwwwwwwwwwww', 'wrbgyrbwgyrbbw', 'wrbgyrbwgyrbbw', 'wrbgyrbwgyrbbw', 'wwwwwwwwwwwwww', 'wgyrrbwbbgyryw',
  'wgyrrbwbbgyryw', 'wgyrrbwbbgyryw', 'wwwwwwwwwwwwww', 'wbbyrgwrrbgybw', 'wbbyrgwrrbgybw', 'wbbyrgwrrbgybw', 'wwwwwwwwwwwwww',
];
const CANDLE = ['.f.', '.F.', 'ccc', 'ccc', 'ccc', 'ccc', 'hhh'];
const WEB = ['########', '#.#..#..', '##.#....', '#.#.#...', '#..#....', '#.......', '#.......', '#.......'];
const FENCE = ['.k...k...k...k...k.', 'kkkkkkkkkkkkkkkkkkk', '.k...k...k...k...k.', 'kkkkkkkkkkkkkkkkkkk', '.k...k...k...k...k.'];

export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night';
export const timeOfDay = (hour: number): TimeOfDay =>
  hour >= 6 && hour < 10 ? 'morning' : hour >= 10 && hour < 17 ? 'day' : hour >= 17 && hour < 20 ? 'evening' : 'night';

export function Scene({
  scene,
  ghost,
  hour,
  month,
  daySeed,
  onObject,
  decoration = null,
  toy = null,
  discovery = null,
  children,
}: {
  decoration?: string | null;
  toy?: string | null;
  discovery?: { left: number; onCollect: () => void } | null;
  scene: string;
  ghost: boolean;
  hour: number;
  month: number; // 0-11
  daySeed: number;
  onObject: (what: string) => void;
  children: ReactNode;
}) {
  const tod = timeOfDay(hour);
  const night = tod === 'night';
  const indoor = scene === 'bedroom' || scene === 'library' || scene === 'arcade';
  const snow = !indoor && (month === 11 || month <= 1);
  const rain = !indoor && !snow && daySeed % 5 === 0;
  const bats = month === 9 || scene === 'pumpkins';
  const label = ghost ? 'haunted room' : `${scene} at ${tod}`;

  return (
    <div className={`scene scene--${ghost ? 'haunted' : scene} tod--${tod}`} role="img" aria-label={`Your pet's world: ${label}`}>
      <div className="scene__sky">
        {(night || ghost) && (
          <div className="stars" aria-hidden="true">
            {Array.from({ length: 22 }, (_, i) => (
              <i key={i} style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 55}%`, animationDelay: `${(i % 7) * 0.4}s` }} />
            ))}
          </div>
        )}
        <div className={`celestial ${night || ghost ? 'celestial--moon' : 'celestial--sun'}`} aria-hidden="true" />
        {!night && !ghost && !indoor && (
          <div className="clouds" aria-hidden="true">
            <i />
            <i />
          </div>
        )}
      </div>

      {/* ---------- environments ---------- */}
      {!ghost && scene === 'garden' && (
        <>
          <div className="ground ground--grass" />
          <Art rows={TREE} pal={{ G: '#7cc36e', g: '#4f8f4a', b: '#7a5232' }} size={9} className="deco deco--tree" />
          <Art rows={FLOWER} pal={{ p: '#f29ac0', y: '#f5d28b', g: '#4f8f4a' }} size={5} className="deco deco--f1" />
          <Art rows={FLOWER} pal={{ p: '#c5a7ff', y: '#f5d28b', g: '#4f8f4a' }} size={5} className="deco deco--f2" />
          <Art rows={FLOWER} pal={{ p: '#f5d28b', y: '#e9853a', g: '#4f8f4a' }} size={4} className="deco deco--f3" />
          <button className="deco deco--ball obj" onClick={() => onObject('ball')} aria-label="Throw the ball">
            <Art rows={BALL} pal={{ r: '#e86a6a', w: '#f1e8d7' }} size={4} />
          </button>
        </>
      )}

      {!ghost && scene === 'bedroom' && (
        <>
          <div className="wall wall--bedroom" />
          <div className="window">
            <div className="window__sky" />
          </div>
          <div className="ground ground--wood" />
          <div className="rug" />
          <Art rows={BED} pal={{ f: '#8a5a3c', s: '#c5a7ff', p: '#f1e8d7' }} size={8} className="deco deco--bed" />
          <button className={`deco deco--lamp obj ${night ? 'is-on' : ''}`} onClick={() => onObject('lamp')} aria-label="Toggle the lamp">
            <Art rows={LAMP} pal={{ y: '#f5d28b', k: '#3a3058' }} size={6} />
          </button>
        </>
      )}

      {!ghost && scene === 'pumpkins' && (
        <>
          <div className="ground ground--dirt" />
          <Art rows={FENCE} pal={{ k: '#6b4a32' }} size={6} className="deco deco--fence" />
          {[0, 1, 2].map((i) => (
            <button key={i} className={`deco deco--pumpkin p${i} obj`} onClick={() => onObject('pumpkin')} aria-label="Knock on a pumpkin">
              <Art rows={PUMPKIN} pal={{ o: '#e9853a', O: '#c4622a', s: '#4f8f4a', e: night ? '#ffe08a' : '#8a3d1c' }} size={i === 1 ? 6 : 5} />
            </button>
          ))}
        </>
      )}

      {!ghost && scene === 'library' && (
        <>
          <div className="wall wall--library" />
          <div className="ground ground--wood" />
          <Art rows={SHELF} pal={{ w: '#6b4a32', r: '#c25b5b', b: '#5b7bc2', g: '#6fae6a', y: '#f5d28b' }} size={8} className="deco deco--shelf" />
          <button className="deco deco--candle obj is-on" onClick={() => onObject('candle')} aria-label="Blow on the candle">
            <Art rows={CANDLE} pal={{ f: '#ffd27a', F: '#f5a24b', c: '#f1e8d7', h: '#8a5a3c' }} size={6} />
          </button>
        </>
      )}

      {!ghost && scene === 'beach' && (
        <>
          <div className="sea">
            <i />
            <i />
          </div>
          <div className="ground ground--sand" />
          <button className="deco deco--shell obj" onClick={() => onObject('shell')} aria-label="Pick up a shell">
            <Art rows={['..ww..', '.wpwp.', 'wpwpwp', '.wwww.']} pal={{ w: '#f1e8d7', p: '#f29ac0' }} size={5} />
          </button>
        </>
      )}

      {!ghost && scene === 'arcade' && (
        <>
          <div className="wall wall--arcade" />
          <div className="neon" aria-hidden="true">
            HI-SCORE
          </div>
          <div className="ground ground--checker" />
          <button className="deco deco--cab1 obj" onClick={() => onObject('cabinet')} aria-label="Play the arcade cabinet">
            <ItemArt id="cabinet" size={9} />
          </button>
          <ItemArt id="cabinet" size={9} className="deco deco--cab2" />
        </>
      )}

      {ghost && (
        <>
          <div className="wall wall--haunted" />
          <div className="ground ground--haunted" />
          <Art rows={WEB} pal={{ '#': 'rgba(197,167,255,0.45)' }} size={7} className="deco deco--web-l" />
          <Art rows={WEB.map((r) => [...r].reverse().join(''))} pal={{ '#': 'rgba(197,167,255,0.45)' }} size={7} className="deco deco--web-r" />
          <Art rows={CANDLE} pal={{ f: '#c5a7ff', F: '#8b6ce8', c: '#4d4280', h: '#2a2048' }} size={6} className="deco deco--gc1 flicker" />
          <Art rows={CANDLE} pal={{ f: '#c5a7ff', F: '#8b6ce8', c: '#4d4280', h: '#2a2048' }} size={5} className="deco deco--gc2 flicker" />
          <div className="fog" aria-hidden="true" />
        </>
      )}

      {/* ---------- collectibles placed in the world ---------- */}
      {decoration && <ItemArt id={decoration} size={7} className="deco deco--placed" />}
      {toy && (
        <button className="deco deco--toy obj" onClick={() => onObject(`toy:${toy}`)} aria-label="Play with the toy">
          <ItemArt id={toy} size={5} />
        </button>
      )}
      {discovery && (
        <button className="discovery" style={{ left: `${discovery.left}%` }} onClick={discovery.onCollect} aria-label="Something is sparkling here. Collect today's discovery">
          <span aria-hidden="true">✦</span>
        </button>
      )}

      {/* ---------- ambient life: motes / fireflies, butterflies ---------- */}
      <div className={`motes ${night || ghost ? 'motes--glow' : ''}`} aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 41 + 7) % 96}%`,
              bottom: `${10 + ((i * 23) % 55)}%`,
              animationDelay: `${(i % 6) * -1.3}s`,
              animationDuration: `${7 + (i % 5)}s`,
            }}
          />
        ))}
      </div>
      {!ghost && !night && !indoor && (
        <div className="butterflies" aria-hidden="true">
          {[0, 1].map((i) => (
            <Art key={i} rows={['#.#', '.#.', '#.#']} pal={{ '#': i ? '#f29ac0' : '#f5d28b' }} size={5} className={`butterfly b${i}`} />
          ))}
        </div>
      )}

      {/* ---------- weather & season ---------- */}
      {(snow || rain) && !ghost && (
        <div className={`weather ${snow ? 'weather--snow' : 'weather--rain'}`} aria-hidden="true">
          {Array.from({ length: snow ? 26 : 34 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 29) % 100}%`, animationDelay: `${(i % 9) * 0.35}s`, animationDuration: `${snow ? 4 + (i % 4) : 0.8 + (i % 3) * 0.2}s` }} />
          ))}
        </div>
      )}
      {(bats || ghost) && (
        <div className="bats" aria-hidden="true">
          <i />
          <i />
        </div>
      )}
      {!ghost && tod !== 'day' && <div className={`tint tint--${tod}`} aria-hidden="true" />}

      <div className="scene__stage">{children}</div>
    </div>
  );
}
