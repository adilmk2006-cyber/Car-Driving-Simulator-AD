# Developer tests (optional)

Headless browser tests for the simulator. They are not needed to play.

Requirements: Node.js 18+ and Playwright with a Chromium browser.

```bash
npm i playwright
```

```bash
npx playwright install chromium
```

Start the game server in the project folder (see the main README), then run the tests from the project
folder:

```bash
node tools/test_rules.js
```

```bash
SECS=600 node tools/test_traffic.js
```

```bash
node tools/test_physics.mjs
```

```bash
node tools/test_world_physics.js
```

- **`test_rules.js`** drives the player car with an autopilot (`harness.js`) through 45 scripted
  situations. They include:
  - red light, speeding, STOP sign, give way, yellow box, seatbelt;
  - roundabout lane choice and inner-lane exits (handbook §2.2.3);
  - zebra crossings, lane changes without mirror checks;
  - the left-hand rule, No Entry, banned turns, speed humps, stopping near junctions;
  - overtaking, horn use, pulling out of the car park, and an ambulance behind you.

  Each test checks that the rules engine reports the expected violations, and that the clean drives
  report none. To run only some scenarios, pass their names:
  `node tools/test_rules.js red_light,yellow_box`. Set `VERBOSE=1` to print every message.
- **`test_physics.mjs`** (no browser needed) checks the car physics on its own: acceleration, braking
  distances, turning circle, grip, reverse and handbrake, auto-hold at a red light, random-input
  robustness, and that the same drive gives the same result at 20, 30, 45 (uneven), 60 and 144 fps.
- **`test_world_physics.js`** checks the car inside the running game: crashes into a wall, a post and a
  stopped car at 20 and 60 fps (nothing is driven through, the crash is reported), kerb drag, the same
  route at 15 to 144 fps, and that a 10 fps computer still runs in real time.
- **`test_traffic.js`** runs the AI traffic and pedestrians on their own (`EMERGENCY=1` also sends an
  ambulance through every 45 s) and reports:
  - overlapping vehicles (oriented boxes) and pose errors;
  - stuck vehicles and pedestrians who were hit.

Both scripts default to `http://localhost:8000/`. Set `SIM_URL` to use another address. They exit with
status 1 on failure. In the browser console, `window.__sim` exposes the running simulation for
debugging.
