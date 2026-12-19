# Abu Dhabi Driving Simulator (learning tool)

A 3D browser driving simulator that teaches **safe and legal driving in Abu Dhabi, UAE**. It is a
learning tool, not a racing game: every mistake is explained with **what you did**, **the rule you
broke** and **the correct action**, with a top-down replay of the last 10 seconds.

- Plain HTML + JavaScript + [Three.js](https://threejs.org) (vendored in `lib/three`, no build step, no backend).
- Left-hand-drive car, traffic drives on the **right**.
- All rules, limits, fines and black points live in [`rules/uae_rules.json`](rules/uae_rules.json).
  Official fines/points are only filled in when confirmed from an official source; everything else is
  `null` + `"VERIFY"`. See [`rules/VERIFY.md`](rules/VERIFY.md).
- Rules, road signs, markings and lessons follow the **Emirates Driving Company (EDC) Light Vehicle
  Handbook v1.3**. Each rule cites the handbook section it comes from.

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
| W / ↑ | Accelerate (in R: brake; when stopped in R, release and hold W again for Drive) |
| S / ↓ | Brake. Holding it at a red light keeps you in D (auto-hold engages). For Reverse: stop, release S, then press and hold S again |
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

## Graphics and sound (quality update)

The look and sound of the game were improved; the map, rules, controls and checks are unchanged.

- **Lighting**: a physical sky with sun, desert haze and light clouds; filmic colour; reflections of the
  sky on glass, paint and windows; soft sun shadows across the whole view (they used to cover only a few
  metres around the car).
- **Vehicles**: rebuilt with smooth bodies, wheel arches, alloy wheels, sloping windscreens, pillars,
  door mirrors, grilles and Abu Dhabi-style number plates. Glass and chrome reflect the sky. Distant
  traffic uses lighter models so the game stays smooth.
- **City**: detailed building facades with reflective windows; shops with Arabic/English signs on the
  main streets; roof parapets, AC units and water tanks; a textured skyline; sharper asphalt, pavers,
  sand and grass; leafy palm trees; slimmer street lights; brighter road signs; glowing traffic-signal
  lamps; soft shadows under every car and person.
- **People**: rounded figures; men in kandura wear a ghutra and agal, women in abaya a shayla.
- **Cockpit**: two-tone dashboard with air vents, an instrument cluster you can read through the
  steering wheel, a tablet-style map screen, leather wheel, floor and pedals, light pillars and visors.
- **Sound**: engine note that follows an automatic gearbox, tyre/road rumble and wind that rise with speed.
- **Graphics quality** (Settings): High and Medium use the new lighting; Low keeps the simpler, faster
  lighting for slow computers (switching between them applies after reloading the page).

## Driver's view (easier to see)

- **Right mirror on screen**: in a left-hand-drive car the right door mirror sits at the very edge of the
  view, behind the windscreen pillar. Its picture is now also shown at the right edge of the screen, over
  the passenger side of the dashboard, labelled RIGHT MIRROR. Settings → *Mirrors on screen*: right
  mirror (default), all three, or off. You still check mirrors with Z / X / R for the rules: the game
  cannot see your eyes.
- **Traffic lights**: bigger signal heads (300 mm lenses) and a second light across the junction on the
  left, so you can see your light even when stopped right at the line (the overhead one is then above
  you, as in a real car). A small traffic light next to the speed-limit sign shows your lane's light as
  you approach (Settings → *Show the traffic light for my lane*).
- **Messages** in the driver's view now appear low, over the dashboard, so they no longer cover the
  traffic lights and the road ahead (in the outside views they stay at the top).
- **Cockpit**: a slightly raised seat and a lower bonnet (the road shows from about 5-6 m ahead of the
  bumper instead of 9 m), slimmer windscreen pillars, a higher windscreen top, bigger door mirrors and a
  slim instrument display you can read through the steering wheel.

## Physics checks

- The car's physics runs in fixed steps of 1/120 s. Grip, kerb and sand drag, speed humps and collisions
  are all worked out inside those steps, so the car behaves the same at 20 fps as at 144 fps. Below
  30 fps the game takes several smaller steps per frame and keeps real time down to 10 fps (it used to
  slow down below 20 fps).
- Measured: 0-100 km/h in 8.5 s; full braking from 60 km/h stops in 15 m (about 0.9 g, plus your
  reaction distance in real life); turning circle about 5.9 m; gentle, controllable steering at speed.
- Fixed: holding the brake at a red light used to switch the car into reverse after half a second. Now
  the car stays in D and auto-hold engages. To reverse, stop, release S and press it again.
- Brake lights come on whenever the brake pedal is pressed, also when stopped.
- In chase view the body dips when braking, squats when accelerating and leans in turns (visual only).

## Phase 2: handbook update

Everything below was added or changed after reading the EDC Light Vehicle Handbook v1.3 (115 pages).
The handbook teaches rules and safe practice; it contains **no fines or black points**, so no penalty
figure was taken from it (see [About fines and black points](#about-fines-and-black-points)).

**Learn (new main-menu section)**
- **Lessons**: 39 short, plain-English lessons in 7 chapters, each linked to its handbook section, the
  signs involved and the rules the game checks. Two include calculators: the three-second gap and
  the stopping distance.
- **Road signs**: 168 signs drawn from the handbook (warning, prohibitive, mandatory, information,
  supplementary, temporary), with search and a detail page for each sign.
- **Road markings**: 30 markings (handbook 600-634) with pictures.
- **Quizzes**: a road-sign quiz and a rules quiz (48 questions with explanations). Answer with 1-4 or
  the mouse. Best scores are saved.

**Easier to read and understand**
- **Text size** setting (normal / large / extra large); large is the default.
- **Stop and explain my mistakes**: by default a serious mistake pauses the drive. A big card then
  shows what happened, the rule, the handbook point and what to do instead, with Replay and Continue.
  Set it to Off for messages only, or to All for every mistake.
- Messages show the matching road sign or an icon, plus an **Explain more** button that opens the
  lesson for that rule.
- **Road signs you pass** appear at the top left with their meaning (can be turned off).
- Coach tips for roundabout lanes, junctions with no signs, one-way streets, school zones, speed humps,
  zebra crossings, overtaking and the three-second rule.

**New neighbourhood (south-west of the map)**
- A **crossroads with no signs or lights** (Al Falah / Al Yasmin): give way to traffic from your
  **left** (left-hand rule). Turning left, also give way to oncoming traffic.
- **One-way streets** with No Entry signs at the wrong end.
- A **school** with a school-zone road, zebra crossing with flashing amber beacons and No Horn signs.
- **Speed humps** with yellow warning lines, warning signs and a real bump when you drive over them.
- **Banned turns** (No Left Turn, No U-Turn) at one junction.
- **No-stopping** streets (yellow kerb line and signs).
- More road signs placed where the handbook says they belong: warning signs before hazards,
  countdown markers before the roundabout, priority-road signs and others.

**Roundabouts follow handbook §2.2.3**
- Keep your lane all the way round. The right lane is for the 1st exit or straight on; the left lane is
  for straight on, left or a U-turn.
- Leaving from the inner lane, you exit into the **left lane** of the exit road. Before you leave,
  signal right, check the right mirror and over your right shoulder, and give way to the outer lane.
- The AI traffic drives the same way.

**Emergency vehicles**
- Now and then an **ambulance with siren and flashing lights** comes up behind you on a two-lane road.
  You hear the siren, see it in the mirror, on the minimap and in a flashing HUD box.
- Move to the right lane (signal, mirror, blind spot) and let it pass. If you stay in front of it in its
  lane for 6 seconds, you get *Not giving way to an emergency vehicle*. AI drivers move over for it too.
- It can be turned off in Settings.

**New checks (now about 60)**
- Left-hand rule at unmarked junctions; entering such a junction too fast.
- No Entry (wrong way into a one-way street); banned turns.
- Stopping within 15 m of a junction or crossing, in a no-stopping street, or in the traffic lane.
- Speed humps taken too fast.
- Overtaking: in a prohibited place (solid line, near a junction or crossing), with oncoming traffic
  too close, or past a car that has stopped for pedestrians.
- Following distance now uses the **three-second rule** (the HUD gap turns green at 3 s).
- Horn: near a school, or held for a long time without danger.
- Pulling out of the car park into a gap that is too small.
- Roundabout: changing lanes inside it; leaving from the inner lane without checking right or
  without giving way to the outer lane.
- Not giving way to an emergency vehicle.

**Not in this build yet**: night driving and weather, Scenario Training and Hazard Perception
(the menu shows them as "coming"), the highway, desert road and tunnel.

## Phase 1: what was in the first build

- **Car**: bicycle-model physics with tyre grip, automatic gearbox with Drive/Reverse,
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
- **Rules engine**: about 40 checks ran live in Phase 1 (about 60 now), including:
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

Scenario Training and Hazard Perception come in **Phase 3**: the menu shows them as "coming". Later
phases add the highway, desert road, tunnel/bridge, weather and night driving. (The school zone, the
full sign set and the sign quiz arrived in Phase 2.)

### About fines and black points

When this build was written, the official sites (Abu Dhabi Police, MOI, u.ae, UAE legislation portal)
could not be reached, so **no official figure could be confirmed**. Every official penalty field is
`null` and shown as **VERIFY**. Where reputable UAE newspapers reported a figure, it is stored separately as
`reported_penalty` with the article link, and the game labels it **"Press-reported, unverified"**. You
can hide those figures in Settings. To fill in confirmed values, follow [`rules/VERIFY.md`](rules/VERIFY.md).

## Project layout

```
index.html, main.js       entry point and game loop
core/                     maths, input (keyboard/mouse/gamepad), cameras, collisions, recorder, audio, settings,
                          gfx.js (graphics quality: materials, reflections, contact shadows)
world/                    map data, road network (lanes, junctions, roundabout, humps), road meshes, signals,
                          sign catalogue (signCatalog.js: every handbook sign, drawn in code), sign placement, scenery
vehicles/                 car physics, player car, cockpit + mirrors, car models
ai-traffic/               AI drivers (IDM car-following + rules), driver profiles, pedestrians
rules/                    uae_rules.json (all rules/limits/penalties), rules database, rules engine
scenarios/                Phase 3 training scenarios (JSON); schema notes in scenarios/README.md
ui/                       HUD, minimap, toasts, replay viewer, menus, end-of-drive report,
                          Learn section (learn.js, learnContent.js: lessons, quizzes; markingsArt.js: markings)
tools/                    optional headless test scripts (Node + Playwright)
lib/three/                vendored Three.js (MIT licence), plus the Sky addon in lib/three/addons
```

## Developer tests (optional)

`tools/` holds headless browser tests: a scripted rule scenario suite and an AI traffic health check.
See [`tools/README.md`](tools/README.md).
