# Sonora Studio

A web-based music workstation in the style of classic DAWs (step sequencer + piano roll + mixer + playlist).
Sound is synthesized in the browser with the Web Audio API (no samples). The UI is written in React and built with Vite.
The user interface is in Czech.

## Getting started

You need Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev        # dev server at http://localhost:5173
npm run build      # production build into dist/
npm run preview    # preview the build
```

`dist/` must be served over HTTP; opening `index.html` directly from disk does not work (ES modules).

## Features

| Part | Description |
|---|---|
| **Channel rack** | 8 default channels, draw steps by dragging, accents, mute/solo, volume and pan |
| **Piano roll** | per-channel melodies, draw notes by dragging (length), move, delete, note preview |
| **Instrument** | 12 synthesized instruments (kick, snare, clap, hi-hat, tom, rim, zap, bass, lead, pluck, pad, FM) with knobs for tuning, envelopes, filter and FM |
| **Mixer** | faders, pan, reverb and delay sends, VU meters, master with limiter |
| **Playlist** | arrange patterns into a song bar by bar, PATTERN / SONG modes |
| **Generator** | the *Generuj* (Generate) button creates a pattern in the selected scale |
| **Export** | WAV (offline render via `OfflineAudioContext`) and the project as `.sonora.json` |

The project is continuously saved to `localStorage`, so you won't lose your work when you close the window.
If saving fails (storage full, private browsing), the app warns you.

An imported `.sonora.json` is fully validated (types, ranges, max. 64 channels,
128 patterns, 256 bars, files up to 5 MB), so a corrupted or malicious file
can neither crash the app nor run its own code.

## Controls

- **Space** — play / pause
- **Tab** — next view (when a button has focus, Tab moves focus as usual)
- **Ctrl+S** — save to the browser
- **bottom letter row and top letter row (Q–I)** — play the selected instrument (based on physical key position, so it works on both Czech and English keyboards; the bottom row is Y–M on Czech, Z–M on English)
- in the rack: click = step, drag = draw, *Shift* = accent, right button = erase, *Alt*+click on the dot = solo
- on knobs: drag vertically, *Shift* = fine adjustment, double-click = default value

## Structure

The code is split into a **core** (no React, no DOM) and **features**.
Features do not import each other. They communicate only through the store.

```
index.html                     Vite entry point
src/main.jsx                   startup: load project, unlock audio, render
src/app/App.jsx                composition: toolbar, rack, tabs, status bar

src/core/                      pure logic, no React
  engine.js                    instrument synthesis, mixing graph, reverb and delay
  project.js                   data model, demo song, generator, import validation
  store.js                     the only place that changes the project: update() -> audio sync -> autosave -> notify
  transport.js                 step scheduler (lookahead scheduler), swing, song mode
  wav.js                       offline render and WAV writing

src/features/                  one directory = one app feature
  transport/                   play/stop, mode, position, BPM, swing, master
  patterns/                    select, add, clone, pattern length, generator
  project/                     new / demo / open / save / WAV export
  rack/                        channel rack (step sequencer)
  piano-roll/                  piano roll (canvas)
  instrument/                  instrument editor
  mixer/                       mixer and VU meters
  playlist/                    arranging patterns into a song
  keyboard/                    keyboard shortcuts and playing from the keyboard
  help/                        help

src/ui/                        shared UI: knob, fader, slider, select, toasts, hooks
src/styles/style.css           styling
```

### Data flow

1. A component calls `store.update(prj => { ...mutations... }, { audio: 'sync' | 'rebuild' })`.
2. The store applies the change to the running audio graph if needed, schedules an autosave and notifies subscribers.
3. All components using `useProject()` re-render. This keeps the rack and the mixer in sync automatically.

Fast-changing things (VU meters, playback position) bypass React state and go straight to the DOM in `requestAnimationFrame`.
The piano roll draws to a canvas imperatively; React only manages its toolbar.

The audio engine is written to be context-independent: the same code plays live
and renders to WAV via `OfflineAudioContext`.

## Deploying to GitHub Pages

The site is built and published by GitHub Actions on every push to `master`.

1. Create `.github/workflows/deploy.yml`:

   ```yaml
   name: Deploy to GitHub Pages

   on:
     push:
       branches: [master]
     workflow_dispatch:

   permissions:
     contents: read
     pages: write
     id-token: write

   concurrency:
     group: pages
     cancel-in-progress: false

   jobs:
     deploy:
       runs-on: ubuntu-latest
       environment:
         name: github-pages
         url: ${{ steps.deployment.outputs.page_url }}
       steps:
         - uses: actions/checkout@v7
         - uses: actions/setup-node@v7
           with:
             node-version: 24
             cache: npm
         - run: npm ci
         - run: npm run build -- --base=./
         - uses: actions/configure-pages@v6
         - uses: actions/upload-pages-artifact@v5
           with:
             path: dist
         - id: deployment
           uses: actions/deploy-pages@v5
   ```

   `--base=./` makes asset paths relative. Without it the page stays blank, because
   the site is served from `/<repository>/` rather than from the domain root.

2. Create an empty repository on GitHub. On the GitHub Free plan it must be public for Pages to work.
3. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
4. Commit and push:

   ```bash
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/<user>/<repository>.git
   git push -u origin master
   ```

5. Watch the run in the **Actions** tab. Once it finishes, the app is at `https://<user>.github.io/<repository>/`.

If your default branch is `main`, change `branches` in the workflow and the push command accordingly.
