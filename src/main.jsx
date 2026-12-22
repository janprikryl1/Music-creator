import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import engine from './core/engine.js';
import store from './core/store.js';
import App from './app/App.jsx';
import { toast } from './ui/toast.jsx';
import './styles/style.css';

store.onSaveError = () => toast('Automatické uložení do prohlížeče selhalo — ulož projekt do souboru', 'err');
store.load();

// prohlížeče povolí zvuk až po interakci
const unlock = () => {
  if (engine.ensure(store.project)) engine.sync(store.project);
  else toast('Prohlížeč nepodporuje Web Audio — zvuk nebude fungovat', 'err');
  window.removeEventListener('pointerdown', unlock);
  window.removeEventListener('keydown', unlock);
};
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);
window.addEventListener('beforeunload', () => store.save());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
