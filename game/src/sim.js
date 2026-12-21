// ROTORLINE: NIGHT SHIFT — deterministic simulation: Vesper's seeded city,
// arcade helicopter flight, call objectives, scoring and achievements.
// No DOM here, so tests/autopilot-test.mjs can fly every call headlessly.

import { CALLS, HELICOPTERS, PADS, REFIT_SLOTS, gradeFor, starsFor } from "./data.js";

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrapDeg = (d) => ((d % 360) + 360) % 360;
export const angDiff = (a, b) => ((a - b + 540) % 360) - 180;
export const FT = 3.28084;          // metres -> feet for the HUD
export const KT = 1.94384;          // m/s -> knots for the HUD

// Small seeded PRNG (mulberry32) so Vesper is the same city every shift.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// District of a point, by where it sits in Vesper.
export function districtAt(x, y) {
  if (x > 240 && y > 90) return "Beacon Stadium";
  if (x > 150 && y < -140) return "North Foundry";
  if (x > -40 && x < 230 && y < -140) return "Crown Row";
  if (x < -230) return y > 150 ? "West Cut" : "Old Quay";
  if (Math.abs(y - (140 - x * 0.55)) < 70) return "Elevated 8";
  return x < 0 ? "Old Quay" : "Crown Row";
}

// The seeded city: a grid of blocks with district-flavoured heights.
// Pads sit on their own rooftops, so blocks under a pad are skipped.
export function buildCity(seed = 20261221) {
  const rand = rng(seed);
  const buildings = [];
  const padList = Object.values(PADS);
  for (let gx = -6; gx <= 6; gx++) {
    for (let gy = -6; gy <= 6; gy++) {
      const x = gx * 95 + (rand() - 0.5) * 14;
      const y = gy * 95 + (rand() - 0.5) * 14;
      if (padList.some((p) => Math.hypot(p.x - x, p.y - y) < 98)) continue;
      if (Math.abs(x + 250 - Math.sin(y / 180) * 60) < 46) continue; // river trench
      const d = districtAt(x, y);
      let h;
      if (d === "Crown Row") h = 70 + rand() * 75;
      else if (d === "North Foundry") h = 26 + rand() * 44;
      else if (d === "Beacon Stadium") h = 18 + rand() * 30;
      else if (d === "Old Quay") h = 24 + rand() * 34;
      else h = 20 + rand() * 40;
      buildings.push({
        x, y, w: 52 + rand() * 22, d: 52 + rand() * 22, h: Math.round(h),
        district: d, seed: Math.floor(rand() * 1e9),
        antenna: rand() < 0.22, crane: d === "North Foundry" && rand() < 0.3,
        chimney: d === "North Foundry" && rand() < 0.35,
      });
    }
  }
  // Rooftop blocks that carry the pads themselves.
  for (const [id, p] of Object.entries(PADS)) {
    if (id === "crane" || p.h < 14) continue;
    buildings.push({
      x: p.x, y: p.y, w: 64, d: 64, h: p.h - 2, district: p.district,
      seed: 7000 + p.x, antenna: false, crane: false, chimney: false, padBlock: id,
    });
  }
  return buildings;
}

export function refitFx(refits) {
  const fx = { climb: 1, burn: 1, lift: 1, stability: 1, landing: 1, padBox: 1, damping: 1, rangefinder: 0 };
  for (const slot of REFIT_SLOTS) {
    const opt = slot.options.find((o) => o.id === refits?.[slot.id]) ?? slot.options[0];
    for (const [k, v] of Object.entries(opt.fx)) fx[k] = k === "rangefinder" ? v : fx[k] * v;
  }
  return fx;
}

export function newFlight(callIndex, heliId = "morrow", refits = {}) {
  const call = CALLS[callIndex];
  const heli = HELICOPTERS.find((h) => h.id === heliId) ?? HELICOPTERS[0];
  const start = PADS.hangar;
  return {
    callIndex, call, heli, fx: refitFx(refits),
    x: start.x, y: start.y - 90, alt: start.h + 46, vx: 0, vy: 0, vz: 0,
    heading: 72, bank: 0, pitch: 0, collective: 0.55, rpm: 100,
    fuel: 100, hull: heli.hull, load: null, swing: 0, swingVel: 0,
    objIndex: 0, hoverTime: 0, time: 0, timeLeft: call.time,
    landedPad: null, done: false, failed: null, message: "", messageT: 0,
    stats: { collisions: 0, maxSwing: 0, maxSpeedKt: 0, rpmGreen: true,
             bestLandingKt: 999, hoverDriftKt: 999, hardLandings: 0 },
    events: [],
  };
}

export function currentObjective(s) {
  return s.call.objectives[s.objIndex] ?? null;
}
export function objectivePad(s) {
  const o = currentObjective(s);
  return o ? PADS[o.pad] : null;
}
export function speedKt(s) { return Math.hypot(s.vx, s.vy) * KT; }

function say(s, text) { s.message = text; s.messageT = 3.2; s.events.push(text); }

function completeObjective(s) {
  const o = currentObjective(s);
  say(s, "✓ " + o.label);
  s.objIndex++;
  s.hoverTime = 0;
  if (s.objIndex >= s.call.objectives.length) {
    s.done = true;
    say(s, "CALL COMPLETE — " + s.call.name);
  }
}

// One fixed simulation step. input: {fwd, strafe, yaw, collective, boost, action}
// each -1..1 (action/boost boolean). Returns nothing; mutates state.
export function stepFlight(s, input, dt, buildings) {
  if (s.done || s.failed) return;
  s.time += dt;
  s.timeLeft -= dt;
  if (s.messageT > 0) s.messageT -= dt;
  const heli = s.heli, fx = s.fx;
  const hRad = (s.heading * Math.PI) / 180;
  const fwdX = Math.sin(hRad), fwdY = Math.cos(hRad);
  const rightX = Math.cos(hRad), rightY = -Math.sin(hRad);

  // Yaw and attitude.
  s.heading = wrapDeg(s.heading + input.yaw * 55 * dt * (0.6 + 0.4 * heli.stability));
  s.pitch += (input.fwd * 18 - s.pitch) * Math.min(1, dt * 3.2);
  s.bank += (input.strafe * 14 - s.bank) * Math.min(1, dt * 3.2);

  // Rotor RPM: collective and boost load the rotor; easing off recovers it.
  const loadFactor = s.load ? (s.load.heavy ? 0.72 : 0.85) : 1;
  const rpmTarget = 100 - Math.max(0, s.collective - 0.62) * 30
    + (input.boost ? 7 : 0) - (s.load?.heavy ? 4 : 0);
  s.rpm += (clamp(rpmTarget, 62, 128) - s.rpm) * Math.min(1, dt * 1.6);
  if (s.rpm < 88 || s.rpm > 112) s.stats.rpmGreen = false;
  const liftPower = clamp((s.rpm - 55) / 45, 0.35, 1.15);

  // Collective -> vertical speed, with ground effect below 10 m over a pad.
  s.collective = clamp(s.collective + input.collective * dt * 0.9, 0, 1);
  const maxClimb = 6.1 * heli.climb * fx.climb * loadFactor * (s.load ? fx.lift : 1);
  let vzTarget = (s.collective - 0.5) * 2 * maxClimb * liftPower;
  if (input.boost) vzTarget += 1.6;
  s.vz += (vzTarget - s.vz) * Math.min(1, dt * 2.4);

  // Cyclic -> horizontal acceleration, damped; wind pushes gently.
  const accel = 8.5 * heli.stability * fx.stability;
  const windRad = (s.call.wind[1] * Math.PI) / 180;
  const windX = Math.sin(windRad) * s.call.wind[0] * 0.22;
  const windY = Math.cos(windRad) * s.call.wind[0] * 0.22;
  s.vx += (fwdX * input.fwd + rightX * input.strafe) * accel * dt + windX * dt;
  s.vy += (fwdY * input.fwd + rightY * input.strafe) * accel * dt + windY * dt;
  const damp = Math.exp(-dt * 0.32 * fx.damping * (speedKt(s) < 14 ? heli.stability : 1));
  s.vx *= damp; s.vy *= damp;
  const maxSpeed = 54 * heli.cruise * (input.boost ? 1.12 : 1);
  const sp = Math.hypot(s.vx, s.vy);
  if (sp > maxSpeed) { s.vx *= maxSpeed / sp; s.vy *= maxSpeed / sp; }
  s.stats.maxSpeedKt = Math.max(s.stats.maxSpeedKt, speedKt(s));

  s.x = clamp(s.x + s.vx * dt, -760, 760);
  s.y = clamp(s.y + s.vy * dt, -760, 760);
  s.alt += s.vz * dt;

  // Sling-load pendulum: swing follows acceleration, damped.
  if (s.load && !s.load.person) {
    const drive = (input.fwd * 9 + input.strafe * 5);
    s.swingVel += (-s.swing * 1.7 - s.swingVel * 0.55 + drive * 0.35) * dt;
    s.swing = clamp(s.swing + s.swingVel * dt * 4, -42, 42);
    s.stats.maxSwing = Math.max(s.stats.maxSwing, Math.abs(s.swing));
  } else { s.swing *= Math.exp(-dt * 2); }

  // Fuel and hull.
  s.fuel -= dt * 0.16 * fx.burn * (0.7 + s.collective * 0.7 + (input.boost ? 0.5 : 0));
  if (s.fuel <= 0) { s.fuel = 0; s.failed = "OUT OF FUEL — forced landing in the street."; }
  if (s.timeLeft <= 0) s.failed = "SHIFT CLOCK RAN OUT on this call.";

  // Ground, pads and buildings.
  s.landedPad = null;
  let floor = 2, floorPad = null;
  for (const [id, p] of Object.entries(PADS)) {
    if (Math.hypot(s.x - p.x, s.y - p.y) < 30 * fx.padBox && p.h > floor) {
      floor = p.h; floorPad = id;
    }
  }
  if (s.alt <= floor + 1.2 && s.vz <= 0.5 && s.collective < 0.66) {
    const horizKt = speedKt(s);
    if (floorPad && horizKt < 16 && s.vz > -4.2 * fx.landing) {
      if (s.alt > floor) s.stats.bestLandingKt = Math.min(s.stats.bestLandingKt, horizKt);
      s.alt = floor; s.vz = 0; s.landedPad = floorPad;
      s.vx *= Math.exp(-dt * 3); s.vy *= Math.exp(-dt * 3);
    } else if (s.alt < floor) {
      s.alt = floor + 6; s.vz = Math.abs(s.vz) * 0.4 + 1;
      damage(s, floorPad ? 9 : 16, floorPad ? "HARD TOUCHDOWN" : "STREET CONTACT");
      if (floorPad) s.stats.hardLandings++;
    }
  }
  if (buildings && !s.landedPad) {
    for (const b of buildings) {
      if (b.padBlock) continue;
      if (Math.abs(s.x - b.x) < b.w / 2 + 4 && Math.abs(s.y - b.y) < b.d / 2 + 4 && s.alt < b.h) {
        // Shove out along the shallower axis and take damage once per contact.
        const px = b.w / 2 + 5 - Math.abs(s.x - b.x);
        const py = b.d / 2 + 5 - Math.abs(s.y - b.y);
        if (px < py) { s.x += Math.sign(s.x - b.x || 1) * px; s.vx *= -0.25; }
        else { s.y += Math.sign(s.y - b.y || 1) * py; s.vy *= -0.25; }
        if (s.time - (s.lastHit ?? -9) > 1.2) { damage(s, 11, "BUILDING CONTACT"); s.lastHit = s.time; }
        break;
      }
    }
  }
  if (s.hull <= 0) s.failed = "HULL GONE — the shift ends early tonight.";

  updateObjective(s, input, dt);
}

function damage(s, amount, why) {
  s.hull -= amount;
  s.stats.collisions++;
  say(s, "⚠ " + why + " — hull " + Math.max(0, Math.round(s.hull)) + "%");
}

function updateObjective(s, input, dt) {
  const o = currentObjective(s);
  if (!o || s.done || s.failed) return;
  const p = PADS[o.pad];
  const dist = Math.hypot(s.x - p.x, s.y - p.y);
  const kt = speedKt(s);
  if (o.kind === "land") {
    if (s.landedPad === o.pad) completeObjective(s);
  } else if (o.kind === "takeoff") {
    if (dist < 90 && s.alt > p.h + 24) completeObjective(s);
  } else if (o.kind === "checkpoint") {
    if (dist < 48 && Math.abs(s.alt - p.h) < 42) completeObjective(s);
  } else if (o.kind === "hover") {
    const steady = dist < 34 && Math.abs(s.alt - p.h) < 16 && kt < 12;
    if (steady) {
      s.hoverTime += dt;
      s.stats.hoverDriftKt = Math.min(s.stats.hoverDriftKt, kt);
      if (s.hoverTime >= o.seconds) completeObjective(s);
    } else s.hoverTime = Math.max(0, s.hoverTime - dt * 0.7);
  } else if (o.kind === "pickup") {
    if (input.action && dist < 36 && s.alt < p.h + 30 && kt < 16) {
      s.load = { name: o.load, person: !!o.person, heavy: !!o.heavy };
      s.swing = 0; s.swingVel = 0;
      completeObjective(s);
    }
  } else if (o.kind === "deliver") {
    if (input.action && s.load && dist < 38 && s.alt < p.h + 34 && kt < 16) {
      s.load = null;
      completeObjective(s);
    }
  }
}

// Score breakdown for a finished (or failed) call.
export function scoreCall(s) {
  const optional = optionalMet(s);
  const parts = {
    objective: s.done ? 1000 : s.objIndex * 300,
    landing: s.stats.hardLandings === 0 ? 500 : Math.max(0, 500 - s.stats.hardLandings * 220),
    stability: Math.max(0, 300 - s.stats.collisions * 120 - Math.max(0, s.stats.maxSwing - 15) * 6),
    fuel: Math.round(clamp(s.fuel, 0, 100) * 2),
    optional: optional ? 250 : 0,
    collisions: -150 * s.stats.collisions,
  };
  const total = s.done ? Math.max(0, Object.values(parts).reduce((a, b) => a + b, 0)) : 0;
  return { parts, total, grade: gradeFor(total), stars: starsFor(total), optional };
}

export function optionalMet(s) {
  switch (s.call.id) {
    case "rooftop-check": return s.stats.hardLandings === 0 && s.stats.bestLandingKt < 10;
    case "crane-light": return s.stats.hoverDriftKt < 12;
    case "red-bag": return s.stats.maxSwing < 18;
    case "expressway-8": return s.stats.maxSpeedKt <= 95;
    case "stadium-lift": return s.stats.rpmGreen;
    case "glasshouse": return s.fuel >= 35;
    case "night-cable": return s.stats.maxSwing < 25;
    case "last-call": return s.fuel >= 20 && s.stats.hardLandings === 0;
    default: return false;
  }
}

// Achievements earned by this flight, given the set already owned.
export function achievementsFor(s, owned = new Set(), finishedCalls = new Set()) {
  const got = [];
  const add = (id, ok) => { if (ok && !owned.has(id)) got.push(id); };
  if (!s.done) return got;
  const sc = scoreCall(s);
  add("first-touchdown", s.call.id === "rooftop-check");
  add("no-bounce", s.stats.bestLandingKt < 4);
  add("steady-hands", s.stats.hoverDriftKt < 3);
  add("crane-whisperer", s.call.id === "crane-light" && sc.optional);
  add("parcel-perfect", s.call.id === "red-bag" && s.stats.maxSwing < 12);
  add("lane-ghost", s.call.id === "expressway-8" && s.stats.collisions === 0);
  add("field-medic", s.call.id === "stadium-lift");
  add("green-all-night", s.stats.rpmGreen);
  add("glass-threader", s.call.id === "glasshouse" && s.stats.collisions === 0);
  add("no-pendulum", s.call.id === "night-cable" && s.stats.maxSwing < 10);
  add("clock-out-clean", s.call.id === "last-call" && (sc.grade === "A" || sc.grade === "S"));
  add("eight-calls", finishedCalls.size >= 8);
  return got;
}

// A calm autopilot used by the headless test (and the ?autopilot=1 demo):
// steer to the objective, cruise high, descend slow, act when in the box.
export function autopilotInput(s) {
  const o = currentObjective(s);
  if (!o) return { fwd: 0, strafe: 0, yaw: 0, collective: 0, boost: false, action: false };
  const p = PADS[o.pad];
  const dx = p.x - s.x, dy = p.y - s.y;
  const dist = Math.hypot(dx, dy);
  const wantHeading = wrapDeg((Math.atan2(dx, dy) * 180) / Math.PI);
  const yaw = clamp(angDiff(wantHeading, s.heading) / 40, -1, 1);

  let targetAlt;
  if (o.kind === "land") targetAlt = dist > 70 ? Math.max(p.h + 70, 188) : p.h + clamp(dist * 0.4, 0, 30) - (dist < 26 ? 3 : 0);
  else if (o.kind === "takeoff") targetAlt = p.h + 46;
  else if (o.kind === "hover" || o.kind === "checkpoint") targetAlt = dist > 90 ? Math.max(p.h + 60, 185) : p.h + 4;
  else targetAlt = dist > 70 ? Math.max(p.h + 75, 188) : p.h + clamp(dist * 0.35, 12, 30); // pickup / deliver

  const collective = clamp((targetAlt - s.alt) / 38 - s.vz * 0.14, -0.75, 0.75);

  // Velocity control in world frame, converted to cyclic in heading frame.
  const cruise = o.kind === "checkpoint" ? 34 : 30;
  const wantSpeed = clamp(dist * 0.22, 0, cruise);
  const wvx = dist > 1 ? (dx / dist) * wantSpeed : 0;
  const wvy = dist > 1 ? (dy / dist) * wantSpeed : 0;
  const hRad = (s.heading * Math.PI) / 180;
  const fwdX = Math.sin(hRad), fwdY = Math.cos(hRad);
  const rightX = Math.cos(hRad), rightY = -Math.sin(hRad);
  const evx = wvx - s.vx, evy = wvy - s.vy;
  const fwd = clamp((evx * fwdX + evy * fwdY) / 7, -1, 1);
  const strafe = clamp((evx * rightX + evy * rightY) / 7, -1, 1);

  const inBox = dist < 30 && Math.abs(s.alt - p.h) < 30 && speedKt(s) < 14;
  const action = (o.kind === "pickup" || o.kind === "deliver") && inBox;
  return { fwd, strafe, yaw, collective, boost: false, action };
}
