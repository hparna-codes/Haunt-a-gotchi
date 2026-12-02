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
};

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
