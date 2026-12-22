/* ============================================================
   MUSIC CREATOR — kompozice aplikace
   App jen skládá funkční celky (features) dohromady;
   žádná z nich neví o ostatních, komunikují přes store.
   ============================================================ */
import { useCallback, useState } from 'react';
import TransportControls from '../features/transport/TransportControls.jsx';
import TempoControls from '../features/transport/TempoControls.jsx';
import PatternControls from '../features/patterns/PatternControls.jsx';
import ProjectControls from '../features/project/ProjectControls.jsx';
import ChannelRack from '../features/rack/ChannelRack.jsx';
import PianoRoll from '../features/piano-roll/PianoRoll.jsx';
import InstrumentView from '../features/instrument/InstrumentView.jsx';
import Mixer from '../features/mixer/Mixer.jsx';
import Playlist from '../features/playlist/Playlist.jsx';
import HelpModal from '../features/help/HelpModal.jsx';
import useKeyboardShortcuts from '../features/keyboard/useKeyboardShortcuts.js';
import { useProject } from '../ui/hooks.js';
import { Toasts } from '../ui/toast.jsx';

const VIEWS = [
  { id: 'piano', label: 'Piano roll', Component: PianoRoll },
  { id: 'inst', label: 'Nástroj', Component: InstrumentView },
  { id: 'mixer', label: 'Mixpult', Component: Mixer },
  { id: 'playlist', label: 'Playlist', Component: Playlist }
];

export default function App() {
  const p = useProject();
  const [view, setView] = useState('piano');
  const [help, setHelp] = useState(false);

  const nextView = useCallback(() => {
    setView((v) => VIEWS[(VIEWS.findIndex((x) => x.id === v) + 1) % VIEWS.length].id);
  }, []);
  useKeyboardShortcuts({ nextView, closeHelp: () => setHelp(false) });

  const Active = VIEWS.find((v) => v.id === view).Component;

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span className="logo" />
          <span className="brand-txt">MUSIC<small>creator</small></span>
        </div>
        <TransportControls />
        <TempoControls />
        <PatternControls />
        <ProjectControls onHelp={() => setHelp((h) => !h)} />
      </header>

      <main className="workspace">
        <ChannelRack />
        <section className="panel main">
          <nav className="tabs">
            {VIEWS.map((v) => (
              <button key={v.id} className={'tab' + (v.id === view ? ' on' : '')} onClick={() => setView(v.id)}>
                {v.label}
              </button>
            ))}
          </nav>
          <div className="views">
            <div className="view"><Active /></div>
          </div>
        </section>
      </main>

      <footer className="statusbar">
        <span>Připraveno · {p.channels.length} kanálů · klikni ▶ (nebo mezerník)</span>
        <span className="sp" />
        <span className="muted">mezerník = přehrát · Tab = další pohled · Ctrl+S = uložit · spodní (Y–M) a horní (Q–I) řada kláves hraje vybraný nástroj</span>
      </footer>

      <HelpModal open={help} onClose={() => setHelp(false)} />
      <Toasts />
    </>
  );
}
