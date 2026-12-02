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
