// Headless proof that every call is completable: the autopilot in sim.js
// flies all 8 rooftop calls through the real flight model and objectives.
// Run: node tests/autopilot-test.mjs
import { CALLS } from "../game/src/data.js";
import { autopilotInput, buildCity, newFlight, scoreCall, stepFlight } from "../game/src/sim.js";

const buildings = buildCity();
let failures = 0;
for (let i = 0; i < CALLS.length; i++) {
  const s = newFlight(i);
  let t = 0;
  while (!s.done && !s.failed && t < 900) {
    stepFlight(s, autopilotInput(s), 1 / 60, buildings);
    t += 1 / 60;
  }
  const sc = scoreCall(s);
  console.log(
    `${CALLS[i].name}: done=${s.done} failed=${s.failed ?? "-"} ` +
    `time=${t.toFixed(0)}s fuel=${s.fuel.toFixed(0)}% hull=${Math.round(s.hull)} ` +
    `collisions=${s.stats.collisions} score=${sc.total} grade=${sc.grade}`,
  );
  if (!s.done) failures++;
}
if (failures) { console.error(`${failures} call(s) not completed`); process.exit(1); }
console.log("All 8 calls completed by autopilot.");
