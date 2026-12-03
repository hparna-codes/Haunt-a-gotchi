import { useCallback, useEffect, useRef, useState } from 'react';
import { DAILY_GAME_COIN_CAP, GAMES, H, W, type GameState, type Input, type MiniGame } from './minigames';
import { PageHead } from './pages';
import { sfx } from './sound';
import { localDay, tzOffsetMinutes, type SaveData } from './store';
import type { Notify, Update } from './usePet';

export function ArcadePage({ save, update, notify }: { save: SaveData; update: Update; notify: Notify }) {
  const [game, setGame] = useState<MiniGame | null>(null);
  const day = String(localDay(Date.now() + save.timeOffsetMs, tzOffsetMinutes()));
  const earned = save.play.days[day]?.gameCoins ?? 0;

  return (
    <div className="page">
      <PageHead
        eyebrow="Arcade"
        title="Ghost Arcade"
        sub={`Play mini-games on your handheld with A / B / C (or ← Enter →). Earn up to ${DAILY_GAME_COIN_CAP} coins a day. Today: ${earned}/${DAILY_GAME_COIN_CAP}.`}
      />
      {game ? (
        <Player key={game.id} game={game} save={save} update={update} notify={notify} day={day} onExit={() => setGame(null)} />
      ) : (
        <div className="games">
          {GAMES.map((g, i) => (
            <button key={g.id} className="game-card" onClick={() => (sfx.press(), setGame(g))}>
              <span className="game-card__num">{String(i + 1).padStart(2, '0')}</span>
              <strong>{g.name}</strong>
              <span className="muted">{g.desc}</span>
              <span className="game-card__meta">
                <span>{g.controls}</span>
                <span className="game-card__best">BEST {save.play.best[g.id] ?? 0}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type Phase = 'ready' | 'playing' | 'over';

function Player({
  game,
  save,
  update,
  notify,
  day,
  onExit,
}: {
  game: MiniGame;
  save: SaveData;
  update: Update;
  notify: Notify;
  day: string;
  onExit: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef<GameState>(game.create());
  const held = useRef({ left: false, right: false });
  const pressed = useRef({ left: false, right: false, action: false });
  const [phase, setPhase] = useState<Phase>('ready');
  const [result, setResult] = useState<{ score: number; coins: number; best: boolean } | null>(null);
  const phaseRef = useRef<Phase>('ready');
  phaseRef.current = phase;

  const finish = useCallback(
    (score: number) => {
      const prevBest = save.play.best[game.id] ?? 0;
      const want = game.coins(score);
      const already = save.play.days[day]?.gameCoins ?? 0;
      const coins = Math.min(want, Math.max(0, DAILY_GAME_COIN_CAP - already));
      update((s) => {
        const d = s.play.days[day] ?? { acts: [] };
        // Re-check the cap against the latest save so a payout can never exceed it.
        const pay = Math.min(coins, Math.max(0, DAILY_GAME_COIN_CAP - (d.gameCoins ?? 0)));
        return {
          ...s,
          play: {
            ...s.play,
            bonusCoins: s.play.bonusCoins + pay,
            best: { ...s.play.best, [game.id]: Math.max(s.play.best[game.id] ?? 0, score) },
            days: { ...s.play.days, [day]: { ...d, gameCoins: (d.gameCoins ?? 0) + pay } },
          },
        };
      });
      setResult({ score, coins, best: score > prevBest });
      if (coins > 0) notify('reward', `+${coins} coins from ${game.name}`);
      else if (want > 0) notify('info', 'Daily arcade coin limit reached. Play for fun and high scores!');
      sfx.ghost();
    },
    [day, game, notify, save.play.best, save.play.days, update],
  );

  const start = useCallback(() => {
    state.current = game.create();
    setResult(null);
    phaseRef.current = 'playing';
    setPhase('playing');
    sfx.hatch();
  }, [game]);

  // Game loop
  useEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g) return;
    g.imageSmoothingEnabled = false;
    let raf = 0;
    let last = performance.now();
    let prevScore = 0;
    let acc = 0;
    const STEP = 1 / 60;
    const loop = (now: number) => {
      // Fixed-step simulation: the game runs at the same speed on slow or busy devices.
      acc += Math.min(0.25, (now - last) / 1000);
      last = now;
      const s = state.current;
      if (phaseRef.current === 'playing') {
        let first = true;
        while (acc >= STEP && !s.over) {
          const input: Input = {
            left: held.current.left,
            right: held.current.right,
            leftPressed: first && pressed.current.left,
            rightPressed: first && pressed.current.right,
            actionPressed: first && pressed.current.action,
          };
          game.step(s, STEP, input);
          acc -= STEP;
          if (first) pressed.current = { left: false, right: false, action: false }; // consumed
          first = false;
        }
        if (s.score > prevScore) {
          if (game.id !== 'dodge') sfx.move();
          prevScore = s.score;
        }
        if (s.over) {
          phaseRef.current = 'over'; // stop immediately so the round is paid out exactly once
          setPhase('over');
          finish(s.score);
        }
      } else {
        acc = 0;
        pressed.current = { left: false, right: false, action: false };
      }
      game.draw(g, s);
      if (phaseRef.current !== 'playing') {
        g.fillStyle = 'rgba(183,201,139,0.85)';
        g.fillRect(16, 46, W - 32, 52);
        g.strokeStyle = '#26352b';
        g.strokeRect(16.5, 46.5, W - 33, 51);
        g.fillStyle = '#26352b';
        g.font = '8px "Press Start 2P", monospace';
        g.textAlign = 'center';
        g.fillText(phaseRef.current === 'ready' ? game.name.toUpperCase() : 'GAME OVER', W / 2, 58);
        g.fillText(phaseRef.current === 'ready' ? 'PRESS B' : `SCORE ${s.score}`, W / 2, 74);
        g.fillText(phaseRef.current === 'ready' ? 'TO START' : 'B: AGAIN', W / 2, 88);
        g.textAlign = 'left';
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [game, finish]);

  // Controls: hold A / C, press B
  const press = useCallback(
    (k: 'left' | 'right' | 'action', down: boolean) => {
      if (k === 'action') {
        if (!down) return;
        if (phaseRef.current !== 'playing') start();
        else pressed.current.action = true;
        return;
      }
      if (down && !held.current[k]) pressed.current[k] = true;
      held.current[k] = down;
    },
    [start],
  );
  useEffect(() => {
    const map: Record<string, 'left' | 'right' | 'action'> = { ArrowLeft: 'left', ArrowRight: 'right', Enter: 'action', ' ': 'action', a: 'left', d: 'right' };
    const down = (e: KeyboardEvent) => {
      const k = map[e.key];
      if (!k) return;
      e.preventDefault();
      if (!e.repeat) press(k, true);
    };
    const up = (e: KeyboardEvent) => {
      const k = map[e.key];
      if (k) press(k, false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [press]);

  const btn = (k: 'left' | 'right' | 'action', label: string, cls = '') => (
    <button
      className={`pad__btn ${cls}`}
      aria-label={k === 'left' ? 'A: left' : k === 'right' ? 'C: right' : 'B: action'}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        press(k, true);
      }}
      onPointerUp={() => press(k, false)}
      onPointerCancel={() => press(k, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span aria-hidden="true">{label}</span>
    </button>
  );

  return (
    <div className="player">
      <section className="handheld player__device" aria-label={`${game.name} game`}>
        <div className="handheld__top" aria-hidden="true">
          <span className="handheld__screw" />
          <span className="handheld__label">
            GHOST ARCADE <em>{game.name.toUpperCase()}</em>
          </span>
          <span className="handheld__led" />
          <span className="handheld__screw" />
        </div>
        <div className="handheld__screen">
          <canvas ref={canvas} width={W} height={H} className="game-canvas" />
        </div>
        <div className="handheld__controls">
          <span className="handheld__grille" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} />
            ))}
          </span>
          <div className="pad">
            {btn('left', 'A')}
            {btn('action', 'B', 'pad__btn--main')}
            {btn('right', 'C')}
          </div>
          <span className="handheld__hint" aria-hidden="true">
            {game.controls.toUpperCase()}
          </span>
        </div>
      </section>
      <aside className="panel player__side">
        <p className="eyebrow">Now playing</p>
        <h2>{game.name}</h2>
        <p className="muted">{game.desc}</p>
        <p className="player__controls">Controls: {game.controls}. Press B to start.</p>
        <p className="player__best">
          Best: <strong>{Math.max(save.play.best[game.id] ?? 0, result?.score ?? 0)}</strong>
        </p>
        {result && (
          <div className="player__result">
            <strong>{result.best ? 'NEW HIGH SCORE!' : `Score ${result.score}`}</strong>
            <span>
              <span className="coin" /> +{result.coins} coins
            </span>
          </div>
        )}
        <button className="btn" onClick={onExit}>
          ← All games
        </button>
      </aside>
    </div>
  );
}
