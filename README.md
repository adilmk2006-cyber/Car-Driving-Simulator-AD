# Abu Dhabi Driving Simulator (learning tool)

A 3D browser driving simulator that teaches **safe and legal driving in Abu Dhabi, UAE**. It is a
learning tool, not a racing game: every mistake is explained with **what you did**, **the rule you
broke** and **the correct action**, with a top-down replay of the last 10 seconds.

- Plain HTML + JavaScript + [Three.js](https://threejs.org) (vendored in `lib/three`, no build step, no backend).
- Left-hand-drive car, traffic drives on the **right**.
- All rules, limits, fines and black points live in [`rules/uae_rules.json`](rules/uae_rules.json).
  Official fines/points are only filled in when confirmed from an official source; everything else is
  `null` + `"VERIFY"`. See [`rules/VERIFY.md`](rules/VERIFY.md).

> Training tool only, not legal advice. Always follow the current law, road signs and police instructions.

## Run it

The game uses ES modules, so browsers will not load it from `file://`. Serve the folder with any
static web server and open it in a recent desktop Chrome, Edge, Firefox or Safari (WebGL 2).

```bash
cd Car-Driving-Simulator-AD
```

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. (No Python? `npx http-server -p 8000` works too.)

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate (in R: brake) |
| S / ↓ | Brake; hold when stopped to select Reverse |
| A / D or ← / → | Steer |
| Q / E | Left / right indicator (press again to cancel) |
| H | Hazard lights |
| Space | Handbrake (hold) |
| C | Camera: cockpit → chase → top-down |
| Z / X (tap) | Check left / right side mirror |
| Z / X (hold) | Look over your left / right shoulder (blind spot) |
| R (hold) | Check the rear-view mirror |
| Right mouse (hold + move) | Free head look |
| L / G | Headlights / horn |
| T | Replay the last 10 seconds (top-down) |
| Backspace | Put the car back on the nearest lane |
| Esc | Pause menu, violation log, end drive |
| F1 | Help |
| Gamepad | Left stick steer, RT/LT pedals, LB/RB indicators, Y camera, B hazards, A handbrake, right stick look |

Mirror and shoulder checks are **tracked**: changing lane, turning or pulling away without checking the
right mirror (and the blind spot for lane changes) is flagged. The dashboard lights show which checks
you made in the last few seconds.

## Phase 1: what is in this build

- **Car**: bicycle-model physics with weight transfer, tyre grip, automatic gearbox with Drive/Reverse,
  auto-hold, handbrake, speed-sensitive keyboard steering, analog gamepad steering.
- **Driver's seat view** (default): dashboard with km/h speedometer, turning steering wheel, blinking
  indicator lamps, gear and hold lights, plus **live rear-view and side mirrors** (render-to-texture).
  Chase and top-down cameras with C.
- **World**: one city block (about 700 × 500 m) with bilingual (English/Arabic) street names:
  - a signalised crossroads with a yellow box and pedestrian scramble phase;
  - a **two-lane roundabout**;
  - T-junctions with STOP and give-way control;
  - zebra crossings, a car park and a cul-de-sac;
  - UAE-style signs and road markings.
- **AI traffic**: cars, SUVs, taxis, buses and trucks that follow the rules (signals, give way,
  roundabout priority, lane discipline, zebra crossings). A share are "bad drivers": tailgaters, late
  braking, no indicators, red-light runners, sudden lane changes.
- **Pedestrians** on pavements; they wait for the green man at signals and use zebra crossings. Some
  jaywalk.
- **Rules engine**: about 40 checks run live, including:
  - speeding with **no buffer** (Abu Dhabi), red light, amber;
  - STOP sign full stop, give way at junctions and roundabouts;
  - roundabout lane choice, inner-lane exit, roundabout indicators;
  - lane change without indicator, mirror or blind-spot check; solid lines;
  - tailgating (time gap shown on the HUD), wrong way, driving on the pavement;
  - zebra crossings and jaywalkers, yellow box;
  - keep right / slow lane, overtaking on the right, hazard lights while moving, indicator left on;
  - seatbelt, phone, child seat, collisions.
- **Feedback**: toasts (what you did / rule / correct action / penalty / source), a coach tip line,
  "good driving" messages, and a **replay viewer** showing your path against the correct path.
- **End-of-drive report**: score /100, violations, black points (24 = suspension) and fines. Confirmed
  and press-reported figures are kept separate. It also shows your weakest areas with tips.
- **Progress** (best and average score, drives, totals) is saved in `localStorage`.
- **Settings**:
  - graphics quality, mirrors, shadows, field of view;
  - traffic and pedestrian density;
  - toast duration, coach tips, positive feedback;
  - whether to show press-reported penalties.

Scenario Training, Sign Quiz and Hazard Perception come in **Phase 3**: the menu shows them as
"coming". Later phases add the highway, school zone, desert road, tunnel/bridge, the full sign set,
weather and night driving.

### About fines and black points

When this build was written, the official sites (Abu Dhabi Police, MOI, u.ae, UAE legislation portal)
could not be reached, so **no official figure could be confirmed**. Every official penalty field is
`null` and shown as **VERIFY**. Where reputable UAE newspapers reported a figure, it is stored separately as
`reported_penalty` with the article link, and the game labels it **"Press-reported, unverified"**. You
can hide those figures in Settings. To fill in confirmed values, follow [`rules/VERIFY.md`](rules/VERIFY.md).

## Project layout

```
index.html, main.js       entry point and game loop
core/                     maths, input (keyboard/mouse/gamepad), cameras, collisions, recorder, audio, settings
world/                    map data, road network (lanes, junctions, roundabout), road meshes, signals, signs, scenery
vehicles/                 car physics, player car, cockpit + mirrors, car models
ai-traffic/               AI drivers (IDM car-following + rules), driver profiles, pedestrians
rules/                    uae_rules.json (all rules/limits/penalties), rules database, rules engine
scenarios/                Phase 3 training scenarios (JSON); schema notes in scenarios/README.md
ui/                       HUD, minimap, toasts, replay viewer, menus, end-of-drive report
tools/                    optional headless test scripts (Node + Playwright)
lib/three/                vendored Three.js (MIT licence)
```

## Developer tests (optional)

`tools/` holds headless browser tests: a scripted rule scenario suite and an AI traffic health check.
See [`tools/README.md`](tools/README.md).
