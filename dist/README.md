# Frontend assets

This folder contains the self-contained HTML, CSS, JavaScript, 3D models and local Three.js modules used by the Tauri widget.

- `index.html` and `main.js` provide the desk, reminders and mini cup bar.
- `settings.html`, `summary.html` and `toast.html` provide the supporting windows.
- The companion scene code contains the models, animations, interactions and workstation scenes.
- `vendor/` contains local Three.js files and their license notice.
- Follow input arrives as `paw-motion` events with normalized relative deltas; `xiaoman/actions/work.js` applies proportional nudges and recenters when the mouse stops.

Tauri embeds this folder directly. No npm build step is required.
