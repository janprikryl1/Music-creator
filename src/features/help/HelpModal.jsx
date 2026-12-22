export default function HelpModal({ open, onClose }) {
  if (!open) return null;
  return (
    <div className="modal" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box">
        <h3>Jak se to ovládá</h3>
        <ul>
          <li><b>Channel rack</b> — každý řádek je jeden nástroj. Klikáním (nebo tažením) kreslíš kroky, <i>Shift</i> dá akcent, pravé tlačítko maže. Klik na název vybere kanál, dvojklik ho přejmenuje, kolečko vedle názvu je mute (<i>Alt</i>+klik = solo).</li>
          <li><b>Piano roll</b> — melodie vybraného kanálu. Tažením nakreslíš notu a určíš její délku, tažením uprostřed ji přesuneš, pravým tlačítkem mažeš. Kolečko posouvá, <i>Shift</i>+kolečko do strany.</li>
          <li><b>Nástroj</b> — výběr zvuku a jeho syntéza: ladění, obálky, filtr, FM. Vše se počítá v reálném čase, žádné samply.</li>
          <li><b>Mixpult</b> — hlasitost, panorama a sendy do reverbu a delaye.</li>
          <li><b>Playlist</b> — skládání patternů do skladby. Přehrává se v režimu <b>SONG</b>.</li>
          <li><b>Export WAV</b> — vyrenderuje aktuální pattern (4× za sebou) nebo celou skladbu v režimu SONG.</li>
          <li>Projekt se průběžně ukládá do prohlížeče, <b>Uložit</b> stáhne soubor <code>.music-creator.json</code>.</li>
        </ul>
        <button className="btn" onClick={onClose}>Zavřít</button>
      </div>
    </div>
  );
}
