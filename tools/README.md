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

- **`test_rules.js`** drives the player car with an autopilot (`harness.js`) through 24 scripted
  situations. These include red light, speeding, STOP sign, give way, roundabout lane choice, zebra
  crossings, yellow box, lane changes without mirror checks and seatbelt. Each test checks that the
  rules engine reports exactly the expected violations, and that the clean drives report none. To run
  only some scenarios, pass their names: `node tools/test_rules.js red_light,yellow_box`.
- **`test_traffic.js`** runs the AI traffic and pedestrians on their own and reports:
  - overlapping vehicles (oriented boxes) and pose errors;
  - stuck vehicles and pedestrians who were hit.

Both scripts default to `http://localhost:8000/`. Set `SIM_URL` to use another address. They exit with
status 1 on failure. In the browser console, `window.__sim` exposes the running simulation for
debugging.
