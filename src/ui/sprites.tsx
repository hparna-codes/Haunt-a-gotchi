// Original pixel-art sprites, drawn as SVG rects (no external images).
// '#' = ink, 'o' = accent (blush / glow), '.' = empty.

const TOP = ['....######....', '..##......##..', '.#..........#.'];
const BOTTOM = ['.#..........#.', '..#........#..', '..##########..', '..#.#....#.#..', '..##......##..'];
const body = (face: string[]) => [...TOP, ...face, ...BOTTOM];

const GHOST_TOP = ['....######....', '..##......##..', '.#..........#.'];
const GHOST_BOTTOM = ['#............#', '#............#', '#.##..##..##.#', '##..##..##..##'];
const ghost = (face: string[]) => [...GHOST_TOP, ...face, ...GHOST_BOTTOM];

const SPRITES = {
  egg: [
    '.....####.....', '....#....#....', '...#......#...', '..#..o.....#..', '..#......o.#..', '.#..........#.',
    '.#...o......#.', '.#.......o..#.', '.#..........#.', '..#........#..', '...########...',
  ],
  eggCrack1: [
    '.....####.....', '....#....#....', '...#......#...', '..#..o.....#..', '..#......o.#..', '.#.#.#.#....#.',
    '.##.#.#.#...#.', '.#.......o..#.', '.#..........#.', '..#........#..', '...########...',
  ],
  eggCrack2: [
    '....#....#....', '...#......#...', '..............', '..#.#.#.#.#.#.', '.#.#.#.#.#.#..', '.#..##..##..#.',
    '.#..##..##..#.', '.#..........#.', '.#..........#.', '..#........#..', '...########...',
  ],
  happy: body(['.#..##..##..#.', '.#..##..##..#.', '.#o........o#.', '.#...#..#...#.', '.#....##....#.']),
  blink: body(['.#..........#.', '.#..##..##..#.', '.#o........o#.', '.#...#..#...#.', '.#....##....#.']),
  wave: [
    '....######..#.', '..##......###.', '.#.........##.', '.#..##..##.#..', '.#..##..##..#.', '.#o........o#.',
    '.#...#..#...#.', '.#....##....#.', ...BOTTOM,
  ],
  excited: body(['.#..#....#..#.', '.#.#.#..#.#.#.', '.#o........o#.', '.#...####...#.', '.#....##....#.']),
  sleeping: body(['.#..........#.', '.#.###..###.#.', '.#..........#.', '.#.....#....#.', '.#..........#.']),
  hungry: body(['.#..##..##..#.', '.#..........#.', '.#..........#.', '.#...#.#.#..#.', '.#....#.#...#.']),
  sick: body(['.#.#.#..#.#.#.', '.#..#....#..#.', '.#.#.#..#.#.#.', '.#..........#.', '.#...####...#.']),
  ghost: ghost(['#...##..##...#', '#...##..##...#', '#............#', '#.....##.....#', '#....#..#....#']),
  ghostBlink: ghost(['#............#', '#...##..##...#', '#............#', '#.....##.....#', '#....#..#....#']),
  ghostHopeful: ghost(['#...##..##...#', '#...##..##...#', '#.o........o.#', '#...#....#...#', '#....####....#']),
} satisfies Record<string, string[]>;

export type SpriteName = keyof typeof SPRITES;

/** 8×8 pixel icons for habits (game-specific iconography, not emoji). */
const HABIT_ICONS = {
  water: ['...#....', '...#....', '..###...', '.##.##..', '.#...#..', '.#..##..', '..###...', '........'],
  study: ['.######.', '.#....#.', '.#.##.#.', '.#....#.', '.#.##.#.', '.#....#.', '.######.', '..#..#..'],
  code: ['########', '#......#', '#.#..#.#', '#..#...#', '#.#..#.#', '########', '...##...', '.######.'],
  walk: ['........', '...##...', '...#....', '...#....', '...###..', '.####...', '.#####..', '........'],
  exercise: ['........', '#......#', '##....##', '########', '##....##', '#......#', '........', '........'],
  read: ['........', '.##..##.', '#..##..#', '#..#...#', '#..#...#', '#..##..#', '.##..##.', '........'],
  sleep: ['...###..', '..##....', '.##.....', '.##.....', '.##.....', '..##....', '...###..', '........'],
  journal: ['......#.', '.....###', '....###.', '...###..', '..###...', '.##.....', '.#......', '........'],
  star: ['...##...', '...##...', '########', '.######.', '..####..', '.##..##.', '.#....#.', '........'],
} satisfies Record<string, string[]>;

export type HabitIconName = keyof typeof HABIT_ICONS;

export function habitIconFor(habitId: string): HabitIconName {
  return habitId in HABIT_ICONS ? (habitId as HabitIconName) : 'star';
}

function Pixels({
  rows,
  size,
  className,
  label,
}: {
  rows: string[];
  size: number;
  className?: string;
  label: string;
}) {
  const width = Math.max(...rows.map((r) => r.length));
  const rects: JSX.Element[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '#' || ch === 'o') {
        rects.push(
          <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} className={ch === '#' ? 'px-ink' : 'px-accent'} />,
        );
      }
    }
  });
  return (
    <svg
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      className={className}
      viewBox={`0 0 ${width} ${rows.length}`}
      width={width * size}
      height={rows.length * size}
      shapeRendering="crispEdges"
    >
      {rects}
    </svg>
  );
}

export function PixelSprite(props: { name: SpriteName; size?: number; className?: string; label: string }) {
  return <Pixels rows={SPRITES[props.name]} size={props.size ?? 8} className={props.className} label={props.label} />;
}

export function HabitIcon({ habitId, size = 2, className }: { habitId: string; size?: number; className?: string }) {
  return <Pixels rows={HABIT_ICONS[habitIconFor(habitId)]} size={size} className={`habit-icon ${className ?? ''}`} label="" />;
}

/** Shop accessories, drawn on the pet's 14-column grid. `top` is the sprite row the art starts at. */
export const ACCESSORIES: Record<string, { rows: string[]; top: number; pal: Record<string, string> }> = {
  partyhat: { top: -5, pal: { a: '#f29ac0', b: '#f5d28b', c: '#8b6ce8' }, rows: ['......b.......', '......aa......', '.....abaa.....', '....aaacaa....', '...aabaaacaa..'] },
  bow: { top: -1, pal: { a: '#f29ac0', b: '#d46a96' }, rows: ['........aa.aa.', '........aabaa.', '........aa.aa.'] },
  witchhat: { top: -6, pal: { a: '#3a2b63', b: '#8b6ce8', c: '#f5d28b' }, rows: ['.......aa.....', '......aaa.....', '.....aaaa.....', '.....aaaaa....', '....bbcbbb....', '.aaaaaaaaaaaa.'] },
  crown: { top: -3, pal: { a: '#f5d28b', b: '#e86a6a', c: '#c58f3c' }, rows: ['...a..a..a....', '...aaabaaa....', '...cccccccc...'] },
  scarf: { top: 8, pal: { a: '#e86a6a', b: '#f1e8d7' }, rows: ['.aabaabaabaa..', '.........ab...', '.........ba...'] },
  beanie: { top: -3, pal: { a: '#e86a6a', b: '#f1e8d7' }, rows: ['......bb......', '...aaaaaaaa...', '..bbbbbbbbbb..'] },
  flowercrown: { top: -2, pal: { a: '#f29ac0', b: '#f5d28b', c: '#7cc36e' }, rows: ['..a.b.a.b.a...', '..cccccccccc..'] },
  tophat: { top: -6, pal: { a: '#2a2a2a', b: '#e86a6a' }, rows: ['....aaaaaa....', '....aaaaaa....', '....aaaaaa....', '....bbbbbb....', '....aaaaaa....', '..aaaaaaaaaa..'] },
  halo: { top: -4, pal: { a: '#f5d28b' }, rows: ['....aaaaaa....', '...a......a...', '....aaaaaa....'] },
  bowtie: { top: 8, pal: { a: '#e86a6a', b: '#a83c3c' }, rows: ['.....a.ba.....', '.....aabaa....', '.....a.ba.....'] },
  glasses: { top: 3, pal: { a: '#2a2a2a' }, rows: ['..aaaa.aaaa...', '..a..aaa..a...', '..aaaa.aaaa...'] },
  cape: { top: 7, pal: { a: '#c25b5b', b: '#8a3030' }, rows: ['a............a', 'aa..........aa', 'baa........aab', 'bba........abb', '.bb........bb.'] },
};

/** Evolution features drawn over the base pet: [species][stage-1]. */
export const SPECIES_ART: Record<string, { top: number; pal: Record<string, string>; rows: string[] }[]> = {
  scholar: [
    { top: 3, pal: { a: '#2a2a2a' }, rows: ['..aaaa.aaaa...', '..a..aaa..a...', '..aaaa.aaaa...'] },
    { top: -4, pal: { a: '#2a2a2a', b: '#f5d28b' }, rows: ['..aaaaaaaaaa..', '....aaaaaa.b..', '....aaaaaa.b..', '...........b..'] },
  ],
  circuit: [
    { top: -3, pal: { a: '#2a2a2a', b: '#5cf28e' }, rows: ['......b.......', '......a.......', '......a.......'] },
    { top: -3, pal: { a: '#2a2a2a', b: '#5cf28e' }, rows: ['...b......b...', '...a......a...', '....a....a....'] },
  ],
  wisp: [
    { top: -3, pal: { a: '#7cc36e', b: '#4f8f4a' }, rows: ['......aa......', '.....a.b......', '.......b......'] },
    { top: -3, pal: { a: '#7cc36e', b: '#f29ac0', c: '#4f8f4a' }, rows: ['..b.a.b.a.b...', '..aaaaaaaaaa..', '..c........c..'] },
  ],
  dream: [
    { top: -3, pal: { a: '#f5d28b' }, rows: ['.........aa...', '........a.....', '.........aa...'] },
    { top: -5, pal: { a: '#3a4a8a', b: '#f5d28b' }, rows: ['.........b....', '........aa....', '......aaaa....', '....aaaaaa....', '..aaaaaaaaaa..'] },
  ],
  aurora: [
    { top: -3, pal: { a: '#f5d28b' }, rows: ['...a..a..a....', '..............', '..............'] },
    { top: -4, pal: { a: '#f5d28b', b: '#c5a7ff' }, rows: ['....aaaaaa....', '...a......a...', 'b...aaaaaa...b', 'bb..........bb'] },
  ],
};

export function SpeciesArt({ species, stage, size }: { species: string; stage: number; size: number }) {
  const art = SPECIES_ART[species]?.[stage - 1];
  if (!art) return null;
  return <Overlay art={art} size={size} className="species" />;
}

function Overlay({ art, size, className }: { art: { top: number; pal: Record<string, string>; rows: string[] }; size: number; className: string }) {
  const rects: JSX.Element[] = [];
  art.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const fill = art.pal[row[x]!];
      if (fill) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={fill} />);
    }
  });
  return (
    <svg className={className} aria-hidden="true" style={{ top: art.top * size }} width={14 * size} height={art.rows.length * size} viewBox={`0 0 14 ${art.rows.length}`} shapeRendering="crispEdges">
      {rects}
    </svg>
  );
}

/** Standalone pixel art for toys and decorations. */
export const ITEM_ART: Record<string, { pal: Record<string, string>; rows: string[] }> = {
  ball: { pal: { r: '#e86a6a', w: '#f1e8d7' }, rows: ['.rrrr.', 'rrwwrr', 'rwwwwr', 'rrwwrr', 'rrrrrr', '.rrrr.'] },
  duck: { pal: { y: '#f5d28b', o: '#e9853a', k: '#2a2a2a' }, rows: ['..yy...', '.yky...', '.yyyoo.', 'yyyyy..', 'yyyyyy.', '.yyyy..'] },
  yoyo: { pal: { r: '#c25b5b', k: '#2a2a2a' }, rows: ['...k...', '...k...', '...k...', '.rrrr..', 'rrkkrr.', '.rrrr..'] },
  teddy: { pal: { b: '#a8744a', d: '#6b4a2d', k: '#2a2a2a' }, rows: ['b.....b', 'bbbbbbb', 'bkbbbkb', 'bbbddbb', '.bbbbb.', 'bbbbbbb', 'bb...bb'] },
  robot: { pal: { g: '#9aa595', k: '#2a2a2a', r: '#e86a6a' }, rows: ['...r...', '.ggggg.', '.gkgkg.', '.ggggg.', 'ggggggg', '.g...g.'] },
  plant: { pal: { g: '#7cc36e', d: '#4f8f4a', p: '#c4622a' }, rows: ['.g.g.g.', 'gdgdgdg', '.gdgdg.', '..ddd..', '.ppppp.', '.ppppp.', '..ppp..'] },
  lantern: { pal: { r: '#e86a6a', y: '#f5d28b', k: '#2a2a2a' }, rows: ['...k...', '.rrrrr.', 'rryyyrr', 'rryyyrr', 'rryyyrr', '.rrrrr.', '...k...'] },
  jack: { pal: { o: '#e9853a', e: '#ffe08a', s: '#4f8f4a' }, rows: ['...s...', '.ooooo.', 'oeooeoo', 'ooooooo', 'oeeeeeo', '.ooooo.'] },
  gramophone: { pal: { y: '#f5d28b', b: '#6b4a32', k: '#2a2a2a' }, rows: ['....yyy', '...yyyy', '..y.yyy', '.k.....', 'bbbbb..', 'bbbbb..'] },
  trophy: { pal: { y: '#f5d28b', d: '#c99a48' }, rows: ['yyyyyyy', 'y.yyy.y', '.yyyyy.', '..yyy..', '...d...', '..ddd..', '.ddddd.'] },
  cabinet: { pal: { k: '#2a2a2a', g: '#5cf28e', r: '#e86a6a', p: '#8a5a3c' }, rows: ['ppppppp', 'pkkkkkp', 'pkgggkp', 'pkgggkp', 'pkkkkkp', 'ppprppp', 'ppppppp', 'pp...pp'] },
};

export function ItemArt({ id, size = 4, className }: { id: string; size?: number; className?: string }) {
  const art = ITEM_ART[id];
  if (!art) return null;
  const w = Math.max(...art.rows.map((r) => r.length));
  const rects: JSX.Element[] = [];
  art.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const fill = art.pal[row[x]!];
      if (fill) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={fill} />);
    }
  });
  return (
    <svg className={className} aria-hidden="true" width={w * size} height={art.rows.length * size} viewBox={`0 0 ${w} ${art.rows.length}`} shapeRendering="crispEdges">
      {rects}
    </svg>
  );
}

/** Pixel data, exported for the share-card canvas renderer. */
export const spriteRows = (name: SpriteName) => SPRITES[name];

export function AccessoryArt({ id, size }: { id: string; size: number }) {
  const acc = ACCESSORIES[id];
  if (!acc) return null;
  const w = 14;
  const rects: JSX.Element[] = [];
  acc.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const fill = acc.pal[row[x]!];
      if (fill) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={fill} />);
    }
  });
  return (
    <svg
      className="accessory"
      aria-hidden="true"
      style={{ top: acc.top * size }}
      width={w * size}
      height={acc.rows.length * size}
      viewBox={`0 0 ${w} ${acc.rows.length}`}
      shapeRendering="crispEdges"
    >
      {rects}
    </svg>
  );
}
