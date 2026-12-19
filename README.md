# CHIPSPACE 3D

A 3D browser recreation of **Chip's Challenge** using all **149 original CC1 levels**: collect chips, open sockets, spend colored keys, push blocks, slide across ice and force floors, dodge monsters, and warp through teleports.

Built with **Three.js** (WebGL2 + bloom), vanilla ES modules, DOM overlays, and procedural Web Audio. It runs entirely in the browser — no server-side game logic.

**Play online:** https://bodhibyter.github.io/chipschallenge/

## Run it

Requires Node.js 20+.

```bash
npm install
npm run dev        # http://127.0.0.1:5173
```

Production build:

```bash
npm run build
npm run preview    # serves dist/ locally
```

Tests:

```bash
npm test           # WebAssembly rules tests, original-map catalog, full Lesson 1 walkthrough
```

## Controls

| Input | Action |
|---|---|
| `WASD` / arrow keys | Move one tile (or wait while blocked) |
| `Space` | Wait one beat |
| `T` or `+` | Add 30 seconds to the level countdown (timed levels only) |
| `Z` or `Ctrl/Cmd+Z` | Undo the last step (also available from pause and death screens) |
| `R` | Retry the current level |
| `K` | Save a checkpoint of the current run |
| `V` | Reset camera to the full-board view (or recenter auto-follow) |
| `F` | Toggle auto-follow view (zooms and pans with Chip) |
| `O` | Toggle top-down 2D grid view (orthographic overhead camera) |
| `[` / `]` | Zoom out / zoom in (follow, top-down, or 3D camera) |
| Mouse drag / touch drag on canvas | Orbit camera (3D views) |
| Mouse wheel / pinch | Zoom camera in 3D views or scale the framing in follow/top-down views |
| `M` | Toggle sound |
| `Esc` | Pause menu / return to briefing |
| `Enter` | Start level / confirm / advance from win screen |

On touch devices, an on-screen directional pad appears alongside compact HUD action buttons.

## Original levels

- All **149 levels** from the Windows 3.1 release of Chip's Challenge (`CHIPS.DAT`) are included.
- Names, passwords, hints, time limits, required-chip counts, map terrain, monster placements, facing directions, and teleport connections come from the original data.
- Level data lives in `src/game/data/cc1.json` (extracted from the original game files via chipdx's `chips-dat` converter) and is wrapped by `src/game/levels.js`.
- Clearing a level unlocks the next one and records best moves, best time, clear count, and time-limit status in `localStorage` (`chipspace.progress.v2`).

The first level — **Lesson 1** (`BDHP`) — is verified end-to-end by the test suite and browser walkthrough: 98 moves, 11 chips, both green locks, and the exit.

## Simulation

Gameplay runs on the original **chipdx** simulation core (`chipcore`), compiled to WebAssembly at `public/chipcore.wasm` and wrapped by `src/game/chipengine.js`.

That gives the browser port the full native rules: 60 Hz tick timing, input buffering and queued moves, forced sliding, monsters and their exact phase ordering, traps, teleports, clones, bombs, thief, ice blocks, dirt, toggle walls, timer expiry, and original game-over reasons.

### How it plays

- **Chips** — collect chips to fill chip sockets and unlock the route to the exit.
- **Keys & locks** — colored keys open matching doors and are consumed; the green key is reusable.
- **Sockets** — chip sockets block passage until the required number of chips has been collected.
- **Sliding blocks** — push blocks into water or fire to clear hazards and leave floor behind.
- **Boots & hazards**
  - Flippers let Chip wade through water.
  - Fire boots let Chip walk through fire.
  - Ice skates let Chip walk normally on ice instead of sliding.
  - Suction boots stop force-floor sliding.
- **Monsters** — bugs, fireballs, pink balls, tanks, gliders, teeth, walkers, blobs, paramecia, and thieves follow their original movement rules and timing.
- **Warp pads** — teleport pairs move Chip around the board; connections follow the level's original routing.

### Top-down view

- Press `O` or use the **Top** action button to switch to a straight-down orthographic camera that renders the board as a flat, grid-aligned field of square tiles reminiscent of the original 2D Chip's Challenge.
- On its own, top-down view fits the whole level inside the HUD margins. Combined with auto-follow (`F`), it becomes a scrolling 2D-style window that pans to Chip as the character moves — 3D perspective auto-follow remains available by turning top-down off.
- The mouse wheel, two-finger pinch, and `[` / `]` keys scale the 2D framing; `V` resets the zoom and recenters the view. Dragging orbits only in the 3D views so the 2D grid stays aligned.
- The preference persists in `localStorage` (`chipspace.progress.v2`) as `topView`; title-screen attract mode keeps the 3D camera.

### Extra time

- Press `T` (or `+`/`=`) during play to extend the current level's countdown by 30 seconds. The extension is applied inside the simulation core, so it can rescue a run at the edge of expiry.
- Each press is recorded in the deterministic tick log: saves, resume, and undo replay the extension at the same moment, and the HUD, win screen, and time-limit status use the extended limit.
- Levels with no time limit ignore the shortcut and show a short toast.

### Save & resume

- Each run keeps one rolling autosave, refreshed every 60 ticks (~1 second), when paused, or when leaving to the title screen. Pressing `K` or **Save run** appends a separate, immutable checkpoint and leaves the rolling autosave untouched.
- The title screen keeps a **Saved states** list (newest first, up to 8): every card shows the level, chips, moves, elapsed time, a `SAVED` or `AUTO` stamp, and a `LATEST` badge. Select any card to resume it.
- When saved states exist, the primary title action becomes **Resume last saved**, and `Enter` (or the **Resume last** button in the list header) resumes the newest entry. Starting a fresh attempt or retrying keeps earlier saved states in the list.
- Resuming a rolling autosave entry continues updating it in place. Resuming a checkpoint leaves the checkpoint immutable and starts a fresh rolling autosave entry on the next autosave or pause.
- Saved runs store the seed and the exact opaque-arrow tick inputs, so resuming replays the run deterministically through the original simulation core and restores the same positions, monsters, traps, keys, boots, chips, timer, and RNG state.
- Saves live in `localStorage` under `chipspace.saves.v2` (legacy `chipspace.save.v1` saves are migrated into the list). Corrupted or tampered entries are removed when selected, with an error toast, while the remaining saved states stay available.

### Undo

- Press `Z` (or `Ctrl/Cmd+Z`) during play, pause, or on the death screen to step back through your moves one at a time. Touch and mouse players can use **Undo last step** in the pause or death screen.
- Undo works by trimming the recorded input log to just before the most recent direction press and replaying that prefix through the deterministic simulation core. Monsters, sliding blocks, traps, keys, chips, the timer, and the RNG all return to their exact earlier state.
- Undoing is repeatable: each undo removes one earlier step, back to the start of the level. A fatal final step can be rewound, and the rolling autosave reflects the rewound run the next time it saves.
- `Ctrl+Z` and `Cmd+Z` work alongside the plain `Z` shortcut. Undo is unavailable on the win screen.

### Auto-follow view

- Press `F` or use the **Follow** action button to toggle an auto-zooming camera that tracks Chip. While enabled, the camera frames the board around the character, smoothly panning and zooming in as they move, with extra distance on portrait screens so the view stays readable.
- Mouse wheel, two-finger pinch, or `[` / `]` keys adjust the follow zoom from tight close-up through wide framing instead of changing the full-board view. The zoom is wider than before (0.5×–2.8× follow distance) and works in both perspective and top-down follow; `V` recenters the camera and resets the zoom. Dragging still orbits while following.
- The setting is available from the title, briefing, HUD, and pause screens and persists in `localStorage` (`chipspace.progress.v2`) as `followView` so new levels and resumed runs keep it enabled. Disabling it returns the camera to the full-board framing.

## Project layout

```
index.html                App shell: HUD, overlays, level deck, briefing/pause/death/win screens
src/main.js               Session flow, 60 Hz tick driver, input routing, audio + progress wiring
src/game/chipengine.js    Browser wrapper around the WebAssembly chipdx core
src/game/levels.js        Loads cc1.json and exposes normalized level metadata + raw DTOs
src/game/data/cc1.json    All 149 original CC1 levels extracted from CHIPS.DAT
src/game/progress.js      localStorage progress + personal-best tracking
src/game/save.js          Deterministic run save/resume, input RLE, checksum validation
src/game/audio.js         Procedural Web Audio sound effects
src/ui/ui.js              DOM UI controller for title, briefing, HUD, result screens, toasts
src/world/world.js        Three.js scene, tile visuals, animations, camera rig, bloom composer
src/world/pixel-font.js   Canvas-drawn sprite labels for terrain details
src/styles.css            Responsive UI styling, overlays, touch layout
public/chipcore.wasm      chipdx chipcore compiled to WebAssembly
public/CHIPCORE_LICENSE.txt  License for the compiled chipdx core
tests/helpers.js          WebAssembly boot + test helpers
tests/engine.test.js      Rules tests: chips, sockets, keys, green locks, hazards, time limit
tests/levels.test.js      Catalog integrity, all-level load check, Lesson 1 walkthrough
tests/save.test.js        Recorder replay, undo prefix stepping, saved-state list, checkpoints/autosave, migration, tamper rejection
tests/progress.test.js    Auto-follow and top-down preference defaults and persistence
```

### Design notes

- **Simulation matches original timing.** The browser wrapper feeds key pulses into the compiled core each 60 Hz tick and mirrors the resulting state into Three.js.
- **All 149 maps are loaded through the original DTO format.** Each map keeps the raw chipdx `LevelDto` shape rather than translating terrain into a custom JS engine.
- **Camera framing is aspect-aware.** Gameplay computes a fit distance from the board bounds and current aspect ratio so the whole level stays visible around the HUD; the title screen keeps a closer atmospheric crop. Optional auto-follow tracks Chip's live position and scales the distance to the character and viewport, while manual orbit and zoom still work; `V` returns to the fit — or follow — view. Top-down view swaps in an orthographic overhead camera with board-fit or scrolling 2D follow framing, keeping the 2D grid axis-aligned.
- **Graceful fallbacks.** WebAssembly initialization failure shows a fatal message instead of a blank page; unavailable `localStorage` falls back to in-memory progress; reduced-motion preference lowers camera drift and animation intensity.

## Credits and license

- The simulation core is compiled from [**chipdx**](https://github.com/CasualX/chipdx) by Casper (`CasualX`), licensed under the **GNU GPL v3.0 or later**. The core's source is available at the chipdx repository; the license text is included at `public/CHIPCORE_LICENSE.txt`.
- Chip's Challenge was created by Chuck Sommerville and published by Epyx. This is a fan preservation project; original level data and the Chip's Challenge name remain associated with their original rights holders.
