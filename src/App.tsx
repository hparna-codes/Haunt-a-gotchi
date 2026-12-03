import { useCallback, useEffect, useState } from 'react';
import { Home } from './ui/Home';
import { Icon, type IconName } from './ui/icons';
import { ArcadePage } from './ui/Arcade';
import { HowToPlay } from './ui/HowToPlay';
import { Onboarding, type Stage } from './ui/Onboarding';
import { CollectionPage, HabitsPage, ProgressPage, SettingsPage } from './ui/pages';
import { coinBalance } from './ui/shop';
import { PixelSprite } from './ui/sprites';
import { setMusicEnabled, setSoundEnabled, sfx } from './ui/sound';
import { loadSave, writeSave, type SaveData } from './ui/store';
import { usePet, type Notify, type PetController, type ToastKind, type Update } from './ui/usePet';

type Tab = 'home' | 'habits' | 'arcade' | 'progress' | 'shop' | 'settings';
interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
}

const NAV: { id: Tab; label: string; icon: IconName; needsPet?: boolean }[] = [
  { id: 'home', label: 'Home', icon: 'paw' },
  { id: 'habits', label: 'Habits', icon: 'check', needsPet: true },
  { id: 'arcade', label: 'Arcade', icon: 'gamepad' },
  { id: 'progress', label: 'Progress', icon: 'flame' },
  { id: 'shop', label: 'Collection', icon: 'sparkles' },
  { id: 'settings', label: 'Settings', icon: 'info' },
];

const TOAST_ICON: Record<ToastKind, IconName> = { error: 'x', ghost: 'ghost', success: 'sparkles', info: 'info', reward: 'sparkles' };

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [stage, setStage] = useState<Stage>('intro');
  const [tab, setTab] = useState<Tab>('home');
  const [tick, setTick] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => writeSave(save), [save]);
  useEffect(() => setSoundEnabled(save.sound), [save.sound]);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const update: Update = useCallback((fn) => setSave((s) => fn(s)), []);
  const notify: Notify = useCallback((kind, text) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-1), { id, kind, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800);
  }, []);

  const go = (t: Tab) => {
    sfx.press();
    setTab(t);
    window.scrollTo(0, 0);
  };

  return (
    <div className="shell">
      <div className="ambient" aria-hidden="true" />
      {/* Monochrome LCD filters: map any colour to two LCD tones (normal + haunted). */}
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <filter id="lcd" colorInterpolationFilters="sRGB">
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncR type="table" tableValues="0.15 0.29 0.72 0.8" />
            <feFuncG type="table" tableValues="0.21 0.37 0.79 0.86" />
            <feFuncB type="table" tableValues="0.17 0.24 0.55 0.6" />
          </feComponentTransfer>
        </filter>
        <filter id="lcd-ghost" colorInterpolationFilters="sRGB">
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncR type="table" tableValues="0.03 0.06 0.3 0.55" />
            <feFuncG type="table" tableValues="0.07 0.16 0.75 1" />
            <feFuncB type="table" tableValues="0.05 0.1 0.42 0.65" />
          </feComponentTransfer>
        </filter>
      </svg>
      {save.pet ? (
        <PetApp save={save} update={update} notify={notify} tick={tick} tab={tab} go={go} />
      ) : (
        <Frame save={save} update={update} c={null} tab={tab} go={go}>
          {tab === 'home' || tab === 'habits' ? (
            <Onboarding stage={stage} setStage={setStage} update={update} />
          ) : tab === 'arcade' ? (
            <ArcadePage save={save} update={update} notify={notify} />
          ) : tab === 'progress' ? (
            <ProgressPage c={null} save={save} />
          ) : tab === 'shop' ? (
            <CollectionPage c={null} save={save} update={update} notify={notify} />
          ) : (
            <SettingsPage c={null} save={save} update={update} notify={notify} />
          )}
        </Frame>
      )}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.kind}`} role={t.kind === 'error' ? 'alert' : 'status'}>
            {t.kind === 'reward' ? <span className="coin" aria-hidden="true" /> : <Icon name={TOAST_ICON[t.kind]} size={16} />}
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

function PetApp({
  save,
  update,
  notify,
  tick,
  tab,
  go,
}: {
  save: SaveData;
  update: Update;
  notify: Notify;
  tick: number;
  tab: Tab;
  go: (t: Tab) => void;
}) {
  const c = usePet(save, update, notify, tick);
  if ('error' in c) {
    return (
      <div className="panel panel--center">
        <h2>Something went wrong with this pet's history.</h2>
        <p className="muted">{c.error}</p>
        <button className="btn" onClick={() => update((s) => ({ ...s, pet: null }))}>
          Start over
        </button>
      </div>
    );
  }
  return (
    <Frame save={save} update={update} c={c} tab={tab} go={go}>
      {tab === 'home' && <Home c={c} save={save} />}
      {tab === 'habits' && <HabitsPage c={c} />}
      {tab === 'arcade' && <ArcadePage save={save} update={update} notify={notify} />}
      {tab === 'progress' && <ProgressPage c={c} save={save} />}
      {tab === 'shop' && <CollectionPage c={c} save={save} update={update} notify={notify} />}
      {tab === 'settings' && <SettingsPage c={c} save={save} update={update} notify={notify} />}
    </Frame>
  );
}

function Frame({
  save,
  update,
  c,
  tab,
  go,
  children,
}: {
  save: SaveData;
  update: Update;
  c: PetController | null;
  tab: Tab;
  go: (t: Tab) => void;
  children: React.ReactNode;
}) {
  const ghost = c ? !c.state.alive : false;
  const balance = coinBalance(save, c?.memory ?? null);
  const [help, setHelp] = useState(false);
  const openHelp = () => (sfx.press(), setHelp(true));

  // Optional friendly reminder (only while the app is open; no push server).
  useEffect(() => {
    const r = save.play.reminders;
    if (!r.on || !c || !('Notification' in window) || Notification.permission !== 'granted') return;
    const check = () => {
      const tz = -new Date().getTimezoneOffset();
      const nowLocal = new Date(Date.now() + tz * 60_000);
      const day = Math.floor((Date.now() + tz * 60_000) / 86_400_000);
      const [hh, mm] = r.time.split(':').map(Number);
      const due = nowLocal.getUTCHours() * 60 + nowLocal.getUTCMinutes() >= (hh ?? 17) * 60 + (mm ?? 0);
      const left = c.habits.filter((h) => !c.checked.has(h.id)).length;
      if (!due || r.lastFiredDay === day) return;
      update((s) => ({ ...s, play: { ...s.play, reminders: { ...s.play.reminders, lastFiredDay: day } } }));
      if (left === 0 && c.discovery.collected) return;
      new Notification('Haunt-a-Gotchi', {
        body:
          left > 0
            ? `${c.pet.name} saved you a spot. ${left} mission${left === 1 ? '' : 's'} left today, whenever you're ready.`
            : `${c.pet.name} found something sparkly today. Come take a look!`,
      });
    };
    check();
    const id = window.setInterval(check, 60_000);
    return () => window.clearInterval(id);
  }, [save.play.reminders, c, update]);

  // Ambient music needs a user gesture before browsers allow audio.
  useEffect(() => {
    if (!save.music) {
      setMusicEnabled(false);
      return;
    }
    const start = () => setMusicEnabled(true, ghost);
    if (navigator.userActivation?.hasBeenActive) {
      start();
      return;
    }
    window.addEventListener('pointerdown', start, { once: true });
    return () => window.removeEventListener('pointerdown', start);
  }, [save.music, ghost]);

  return (
    <div className={`app ${ghost ? 'app--ghost' : ''}`}>
      <aside className="sidebar" aria-label="Main navigation">
        <div className="brand">
          <PixelSprite name="ghost" size={3} label="" className="brand__sprite" />
          <div>
            <h1>Haunt-a-Gotchi</h1>
            <p>Your habits are alive.</p>
          </div>
        </div>
        <nav className="nav">
          {NAV.map((n) => (
            <button
              key={n.id}
              className={`nav__item ${tab === n.id ? 'is-active' : ''}`}
              aria-current={tab === n.id ? 'page' : undefined}
              disabled={n.needsPet && !c}
              onClick={() => go(n.id)}
            >
              <Icon name={n.icon} size={18} />
              <span>{n.label}</span>
              {n.id === 'progress' && save.graveyard.length > 0 && <span className="badge">{save.graveyard.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar__foot">
          <div className="wallet" title="Coins earned from quests">
            <span className="coin" aria-hidden="true" /> {balance} <small>coins</small>
          </div>
          <div className="quick">
            <button className={`tab tab--icon ${save.sound ? 'is-on' : ''}`} aria-pressed={save.sound} aria-label="Sound effects" title="Sound effects" onClick={() => update((s) => ({ ...s, sound: !s.sound }))}>
              <Icon name={save.sound ? 'volume' : 'volumeOff'} size={16} />
            </button>
            <button className={`tab tab--icon ${save.music ? 'is-on' : ''}`} aria-pressed={save.music} aria-label="Ambient music" title="Ambient music" onClick={() => update((s) => ({ ...s, music: !s.music }))}>
              <Icon name="music" size={16} />
            </button>
            <button className="tab tab--icon" aria-label="How to play" title="How to play" onClick={openHelp}>
              <Icon name="help" size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main key={tab} className="view">
        {children}
        <footer className="foot">Inspired by 1990s virtual pets · original pixel art &amp; synth sounds · engine built spec-first with Kiro</footer>
      </main>

      <button className="help-fab" aria-label="How to play" onClick={openHelp}>
        <Icon name="help" size={20} />
      </button>
      {help && <HowToPlay onClose={() => setHelp(false)} />}

      <nav className="bottomnav" aria-label="Main navigation">
        {NAV.map((n) => (
          <button
            key={n.id}
            className={`bottomnav__item ${tab === n.id ? 'is-active' : ''}`}
            aria-current={tab === n.id ? 'page' : undefined}
            disabled={n.needsPet && !c}
            onClick={() => go(n.id)}
          >
            <Icon name={n.icon} size={20} />
            <span>{n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
