// ROTORLINE: NIGHT SHIFT — entry point: screens (title, briefing, hangar,
// shift log, flight, debrief), keyboard/mouse input, save, procedural audio,
// and the four fixed screenshot scenes (?shot=1..4). ?autopilot=1&call=N
// flies a call by itself, which the headless test also uses via sim.js.

import { ACHIEVEMENTS, CALLS, GAME, HELICOPTERS, PADS, PALETTE as P, REFIT_SLOTS } from "./data.js";
import {
  achievementsFor, autopilotInput, buildCity, newFlight, scoreCall, stepFlight,
} from "./sim.js";
import { drawFlight, drawHelicopter, plate, text } from "./render.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusEl = document.getElementById("status");
canvas.width = GAME.width;
canvas.height = GAME.height;

const buildings = buildCity();
const params = new URLSearchParams(location.search);

// ------------------------------------------------------------------- save
const freshSave = () => ({
  unlocked: 0, best: {}, heli: "morrow",
  refits: { engine: "eng-std", rotor: "rot-gen", skids: "skd-std", avionics: "avi-basic" },
  achievements: [],
});
let save = freshSave();
try {
  const raw = localStorage.getItem(GAME.saveKey);
  if (raw) save = { ...freshSave(), ...JSON.parse(raw) };
} catch { /* in-memory save for this session */ }
function writeSave() {
  try { localStorage.setItem(GAME.saveKey, JSON.stringify(save)); } catch { /* session only */ }
}
const totalStars = () => Object.values(save.best).reduce((a, b) => a + (b.stars ?? 0), 0);

// ------------------------------------------------------------------ audio
let audio = null, muted = false;
function ensureAudio() {
  if (audio || muted) return;
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ac.createOscillator(); osc.type = "sawtooth"; osc.frequency.value = 55;
    const gain = ac.createGain(); gain.gain.value = 0.0;
    const filter = ac.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 320;
    osc.connect(filter).connect(gain).connect(ac.destination); osc.start();
    audio = { ac, osc, gain };
  } catch { audio = null; }
}
function beep(freq, dur = 0.14, type = "sine", vol = 0.08) {
  if (!audio || muted) return;
  const { ac } = audio;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
}
const chime = () => { beep(660, 0.16); setTimeout(() => beep(880, 0.2), 110); };

// ------------------------------------------------------------------ state
let screen = "title";           // title | briefing | hangar | log | flight | debrief
let selectedCall = Math.min(save.unlocked, CALLS.length - 1);
let flight = null, view = "chase", paused = false, endTimer = 0, lastResult = null;
let tick = 0, buttons = [];
const keys = new Set();

// Scenic backdrop flight for menu screens: parked over the river at dusk.
function backdropFlight() {
  const s = newFlight(0, save.heli, save.refits);
  Object.assign(s, { x: -300, y: -190, alt: 118, heading: 64, rpm: 101, collective: 0.58 });
  s.vx = 9; s.vy = 5;
  return s;
}
let backdrop = backdropFlight();

function startCall(i) {
  selectedCall = i;
  flight = newFlight(i, save.heli, save.refits);
  view = "chase"; paused = false; endTimer = 0; lastResult = null;
  screen = "flight";
  statusEl.textContent = CALLS[i].name + ": " + CALLS[i].brief;
  ensureAudio();
}

function finishFlight() {
  const s = flight;
  const sc = scoreCall(s);
  let newAchievements = [];
  if (s.done) {
    const prev = save.best[s.call.id];
    if (!prev || sc.total > prev.score) {
      save.best[s.call.id] = { score: sc.total, grade: sc.grade, stars: sc.stars };
    }
    save.unlocked = Math.max(save.unlocked, Math.min(CALLS.length - 1, s.callIndex + 1));
    const finished = new Set(Object.keys(save.best));
    newAchievements = achievementsFor(s, new Set(save.achievements), finished);
    save.achievements.push(...newAchievements);
    writeSave();
    chime();
  }
  lastResult = { score: sc, newAchievements };
  screen = "debrief";
  statusEl.textContent = s.done
    ? `Call complete. Grade ${sc.grade}, ${sc.total} points.`
    : "Call failed. " + (s.failed ?? "");
}

// --------------------------------------------------------- screenshot scenes
// Four frozen, fixed-seed compositions (?shot=1..4): real renders of this
// game's own code, HUD values set by the scene, nothing composited.
function shotScene(n) {
  const place = (s, padId, heading, dist, altAbove, kt) => {
    const pad = PADS[padId], h = (heading * Math.PI) / 180;
    s.x = pad.x - Math.sin(h) * dist;
    s.y = pad.y - Math.cos(h) * dist;
    s.alt = pad.h + altAbove;
    s.heading = heading;
    const ms = kt / 1.94384;
    s.vx = Math.sin(h) * ms; s.vy = Math.cos(h) * ms;
    s.rpm = 101; s.collective = 0.6; s.fuel = 76; s.messageT = 0;
    return s;
  };
  const offset = (s, metres) => { // shift sideways so the pad sits beside the aircraft
    const h = (s.heading * Math.PI) / 180;
    s.x += Math.cos(h) * metres; s.y += -Math.sin(h) * metres;
  };
  if (n === 1) { // Old Quay approach, chase + lit panel, pad ahead-right
    flight = place(newFlight(0), "oldQuay", 72, 265, 27, 38);
    offset(flight, -105);
    view = "chase";
  } else if (n === 2) { // Red Bag delivery, sling crate over the river
    flight = place(newFlight(2), "westDeck", 184, 250, 40, 12);
    flight.screenX = -235;
    flight.objIndex = 1;
    flight.load = { name: "MEDICAL CRATE", person: false, heavy: false };
    flight.swing = 14; view = "chase";
  } else if (n === 3) { // Crane Light hover, cockpit instruments lit
    flight = place(newFlight(1), "crane", 311, 255, 8, 4);
    flight.hoverTime = 2.6; view = "cockpit";
  } else { // Last Call pickup run over the expressway at dusk
    flight = place(newFlight(7), "westPick", 246, 310, 32, 54);
    offset(flight, -115);
    flight.fuel = 42; flight.bank = -8; view = "chase";
  }
  screen = "flight";
  tick = 12.34;
}

// ------------------------------------------------------------------ input
addEventListener("keydown", (e) => {
  if (["Space", "Tab", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  ensureAudio();
  if (e.code === "KeyM") { muted = !muted; if (audio) audio.gain.gain.value = 0; }
  if (screen === "flight") {
    if (e.code === "KeyC") view = view === "chase" ? "cockpit" : "chase";
    if (e.code === "Escape") paused = !paused;
    if (e.code === "Tab") screen = "briefing";
  } else if (e.code === "Escape") screen = "title";
  if (e.code === "Enter" && screen === "title") screen = "briefing";
});
addEventListener("keyup", (e) => keys.delete(e.code));

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) / r.width) * GAME.width,
    y: ((e.clientY - r.top) / r.height) * GAME.height,
  };
}
canvas.addEventListener("click", (e) => {
  ensureAudio();
  const { x, y } = canvasPos(e);
  const b = buttons.find((btn) => !btn.disabled
    && x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h);
  if (b) { beep(520, 0.08, "triangle", 0.05); b.action(); }
});

function pilotInput() {
  const k = (code) => (keys.has(code) ? 1 : 0);
  return {
    fwd: k("KeyW") + k("ArrowUp") - k("KeyS") - k("ArrowDown"),
    strafe: k("KeyD") + k("ArrowRight") - k("KeyA") - k("ArrowLeft"),
    yaw: k("KeyE") - k("KeyQ"),
    collective: k("KeyR") - k("KeyF"),
    boost: keys.has("ShiftLeft") || keys.has("ShiftRight"),
    action: keys.has("Space"),
  };
}

// ------------------------------------------------------------------ menus
function button(x, y, w, h, label, action, opts = {}) {
  buttons.push({ x, y, w, h, label, action, disabled: !!opts.disabled });
  plate(ctx, x, y, w, h, opts.disabled ? 0.45 : 0.86);
  if (opts.selected) {
    ctx.strokeStyle = P.amber; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 7); ctx.stroke();
  }
  text(ctx, label, x + w / 2, y + (opts.sub ? h / 2 - 10 : h / 2), opts.size ?? 16,
    opts.disabled ? "rgba(241,230,200,0.4)" : (opts.color ?? P.cream), "center");
  if (opts.sub) {
    text(ctx, opts.sub, x + w / 2, y + h / 2 + 13, 12,
      opts.disabled ? "rgba(241,230,200,0.35)" : "rgba(241,230,200,0.75)", "center", false);
  }
}

function drawTitle() {
  drawFlight(ctx, backdrop, buildings, "chase", tick);
  plate(ctx, 64, 52, 560, 196, 0.82);
  text(ctx, "ROTORLINE", 92, 98, 54, P.cream);
  text(ctx, "NIGHT SHIFT", 92, 146, 40, P.amber);
  text(ctx, "8 rooftop calls over Vesper · sling loads · hover checks", 92, 188, 16, P.mint, "left", false);
  text(ctx, "4 helicopters · 12 refits · 12 achievements · shift log", 92, 214, 16, P.mint, "left", false);
  button(92, 282, 240, 52, "▶  START SHIFT", () => { screen = "briefing"; }, { size: 19, color: P.mint });
  button(348, 282, 170, 52, "HANGAR", () => { screen = "hangar"; });
  button(92, 348, 240, 46, "SHIFT LOG", () => { screen = "log"; });
  button(348, 348, 170, 46, "CONTROLS", () => { screen = "controls"; });
  plate(ctx, 830, 330, 386, 118, 0.8);
  text(ctx, `★ ${totalStars()} shift stars · ${save.achievements.length}/12 achievements`, 850, 358, 16, P.amber);
  text(ctx, "W/S cyclic · A/D strafe · Q/E yaw", 850, 388, 14, P.cream, "left", false);
  text(ctx, "R/F collective · SPACE winch · C camera", 850, 412, 14, P.cream, "left", false);
}

function drawBriefing() {
  drawFlight(ctx, backdrop, buildings, "chase", tick);
  plate(ctx, 44, 30, 760, 420, 0.88);
  text(ctx, "TONIGHT'S CALLS — VESPER", 68, 58, 24, P.cream);
  CALLS.forEach((call, i) => {
    const y = 86 + i * 44, locked = i > save.unlocked;
    const best = save.best[call.id];
    button(68, y, 712, 38,
      `${call.name}${best ? `   ·   best ${best.grade} ${best.score}  ${"★".repeat(best.stars)}` : ""}`,
      () => { selectedCall = i; },
      { disabled: locked, selected: i === selectedCall, size: 15,
        sub: locked ? "finish the previous call to unlock" : call.brief });
  });
  const call = CALLS[selectedCall];
  plate(ctx, 828, 30, 408, 420, 0.88);
  text(ctx, call.name, 852, 62, 21, P.amber);
  wrap(call.brief, 852, 96, 360, 16, P.cream);
  text(ctx, "OBJECTIVES", 852, 168, 14, P.mint);
  call.objectives.forEach((o, i) => text(ctx, "▸ " + o.label, 852, 194 + i * 24, 14, P.cream, "left", false));
  text(ctx, "OPTIONAL: " + call.optional, 852, 292, 13, P.amber, "left", false);
  text(ctx, `Wind ${call.wind[0]} kt from ${String(call.wind[1]).padStart(3, "0")}° · ${Math.floor(call.time / 60)} min on the clock`,
    852, 320, 13, "rgba(241,230,200,0.85)", "left", false);
  wrap("“" + call.note + "”", 852, 348, 360, 14, P.mint);
  button(852, 384, 360, 48, "▶  FLY THIS CALL", () => startCall(selectedCall), { size: 18, color: P.mint });
  button(44, 432, 150, 36, "← TITLE", () => { screen = "title"; });
}

function wrap(str, x, y, maxW, size, color) {
  ctx.font = `400 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = str.split(" ");
  let line = "", yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      text(ctx, line.trim(), x, yy, size, color, "left", false);
      line = ""; yy += size + 6;
    }
    line += w + " ";
  }
  if (line.trim()) text(ctx, line.trim(), x, yy, size, color, "left", false);
  return yy;
}

function drawHangar() {
  drawFlight(ctx, backdrop, buildings, "chase", tick);
  plate(ctx, 44, 26, 1192, 428, 0.9);
  text(ctx, "HANGAR — 4 HELICOPTERS · 12 REFITS", 68, 54, 24, P.cream);
  text(ctx, `★ ${totalStars()} stars banked`, 1212, 54, 16, P.amber, "right");
  HELICOPTERS.forEach((heli, i) => {
    const x = 68 + i * 292, locked = totalStars() < heli.stars;
    button(x, 78, 276, 92, heli.name, () => { save.heli = heli.id; writeSave(); backdrop = backdropFlight(); },
      { disabled: locked, selected: save.heli === heli.id, size: 17,
        sub: locked ? `unlocks at ${heli.stars} ★` : heli.role });
    const demo = { ...backdrop, heli };
    drawHelicopter(ctx, x + 138, 228, 0.52, demo, tick);
    text(ctx, `cruise ${Math.round(heli.cruise * 100)} · climb ${Math.round(heli.climb * 100)} · hover ${Math.round(heli.stability * 100)} · lift ${Math.round(heli.lift * 100)}`,
      x + 138, 278, 12, "rgba(241,230,200,0.8)", "center", false);
  });
  REFIT_SLOTS.forEach((slot, si) => {
    const x = 68 + si * 292;
    text(ctx, slot.name, x + 138, 308, 15, P.mint, "center");
    slot.options.forEach((opt, oi) => {
      const need = oi * 3, locked = totalStars() < need;
      button(x, 326 + oi * 40, 276, 34, opt.name,
        () => { save.refits[slot.id] = opt.id; writeSave(); },
        { disabled: locked, selected: save.refits[slot.id] === opt.id, size: 14,
          sub: locked ? `unlocks at ${need} ★` : opt.desc });
    });
  });
  button(44, 432, 150, 36, "← TITLE", () => { screen = "title"; });
}

function drawLog() {
  drawFlight(ctx, backdrop, buildings, "chase", tick);
  plate(ctx, 44, 26, 1192, 428, 0.9);
  text(ctx, "SHIFT LOG", 68, 54, 24, P.cream);
  text(ctx, `★ ${totalStars()} stars · ${Object.keys(save.best).length}/8 calls finished`, 1212, 54, 16, P.amber, "right");
  CALLS.forEach((call, i) => {
    const best = save.best[call.id], y = 92 + i * 40;
    text(ctx, call.name, 68, y, 16, best ? P.cream : "rgba(241,230,200,0.45)");
    text(ctx, best ? `${best.grade} · ${best.score} pts · ${"★".repeat(best.stars)}${"☆".repeat(3 - best.stars)}`
      : (i > save.unlocked ? "locked" : "not flown yet"),
      560, y, 15, best ? P.amber : "rgba(241,230,200,0.45)", "right");
  });
  text(ctx, "ACHIEVEMENTS", 640, 92, 16, P.mint);
  ACHIEVEMENTS.forEach((a, i) => {
    const got = save.achievements.includes(a.id);
    const x = 640 + (i % 2) * 300, y = 122 + Math.floor(i / 2) * 46;
    text(ctx, (got ? "★ " : "☆ ") + a.name, x, y, 14, got ? P.amber : "rgba(241,230,200,0.5)");
    text(ctx, a.desc, x + 20, y + 17, 11, "rgba(241,230,200,0.6)", "left", false);
  });
  button(640, 404, 240, 38, "RESET SHIFT", () => { save = freshSave(); writeSave(); backdrop = backdropFlight(); });
  button(44, 432, 150, 36, "← TITLE", () => { screen = "title"; });
}

function drawControls() {
  drawFlight(ctx, backdrop, buildings, "chase", tick);
  plate(ctx, 340, 60, 600, 360, 0.9);
  text(ctx, "CONTROLS", 640, 96, 26, P.cream, "center");
  const rows = [
    ["W / S", "cyclic forward / back"], ["A / D", "cyclic left / right"],
    ["Q / E", "yaw left / right"], ["R / F", "collective up / down"],
    ["SHIFT", "power boost (extra fuel)"], ["SPACE", "winch / release the load"],
    ["C", "chase / cockpit camera"], ["TAB", "briefing"], ["ESC", "pause"], ["M", "mute"],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, 470, 140 + i * 27, 15, P.amber, "right");
    text(ctx, v, 496, 140 + i * 27, 15, P.cream, "left", false);
  });
  button(540, 404, 200, 40, "← TITLE", () => { screen = "title"; });
}

function drawDebrief() {
  drawFlight(ctx, flight, buildings, view, tick);
  const s = flight, sc = lastResult.score;
  plate(ctx, 390, 44, 500, 392, 0.92);
  text(ctx, s.done ? "CALL COMPLETE" : "CALL FAILED", 640, 82, 28, s.done ? P.mint : P.red, "center");
  text(ctx, s.call.name, 640, 114, 16, P.cream, "center");
  if (!s.done) wrap(s.failed ?? "", 450, 150, 380, 15, P.cream);
  const rows = [
    ["Objective", sc.parts.objective], ["Landing quality", sc.parts.landing],
    ["Stable flight", sc.parts.stability], ["Fuel remaining", sc.parts.fuel],
    ["Optional challenge", sc.parts.optional], ["Collisions", sc.parts.collisions],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, 450, 168 + i * 26, 15, "rgba(241,230,200,0.85)", "left", false);
    text(ctx, String(v), 830, 168 + i * 26, 15, v < 0 ? P.red : P.cream, "right");
  });
  text(ctx, `GRADE ${sc.grade}   ${"★".repeat(sc.stars)}${"☆".repeat(3 - sc.stars)}   ${sc.total} PTS`,
    640, 340, 24, P.amber, "center");
  if (lastResult.newAchievements.length) {
    const names = lastResult.newAchievements
      .map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.name).join(" · ");
    text(ctx, "★ " + names, 640, 368, 14, P.mint, "center");
  }
  const next = Math.min(CALLS.length - 1, s.callIndex + 1);
  button(430, 388, 190, 40, "↻ RETRY", () => startCall(s.callIndex));
  button(640, 388, 190, 40, s.done && next !== s.callIndex ? "NEXT CALL ▶" : "CALLS",
    () => { if (s.done && next !== s.callIndex) startCall(next); else screen = "briefing"; },
    { color: P.mint });
}

// ------------------------------------------------------------------- loop
const shot = Number(params.get("shot"));
if (shot >= 1 && shot <= 4) shotScene(shot);
else if (params.get("autopilot")) startCall(clampCall(Number(params.get("call") ?? 1) - 1));
function clampCall(i) { return Math.max(0, Math.min(CALLS.length - 1, i || 0)); }

let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dtReal = Math.min(0.1, (now - last) / 1000);
  last = now;
  buttons = [];
  if (shot >= 1 && shot <= 4) { drawFlight(ctx, flight, buildings, view, tick); return; }
  tick += dtReal;
  if (screen === "flight" && flight && !paused) {
    acc += dtReal;
    const before = flight.events.length;
    while (acc >= 1 / 60) {
      const input = params.get("autopilot") ? autopilotInput(flight) : pilotInput();
      stepFlight(flight, input, 1 / 60, buildings);
      acc -= 1 / 60;
      if (flight.done || flight.failed) break;
    }
    if (flight.events.length > before) {
      const ev = flight.events[flight.events.length - 1];
      statusEl.textContent = ev;
      if (ev.startsWith("✓")) chime(); else beep(180, 0.2, "square", 0.05);
    }
    if (audio && !muted) {
      audio.osc.frequency.value = 42 + flight.rpm * 0.28;
      audio.gain.gain.value = 0.028 + flight.collective * 0.02;
    }
    if (flight.done || flight.failed) {
      endTimer += dtReal;
      if (endTimer > 1.4) finishFlight();
    }
  } else if (audio) audio.gain.gain.value = 0.012;

  if (screen === "title") drawTitle();
  else if (screen === "briefing") drawBriefing();
  else if (screen === "hangar") drawHangar();
  else if (screen === "log") drawLog();
  else if (screen === "controls") drawControls();
  else if (screen === "debrief") drawDebrief();
  else if (screen === "flight") {
    drawFlight(ctx, flight, buildings, view, tick);
    if (paused) {
      plate(ctx, 490, 170, 300, 140, 0.92);
      text(ctx, "PAUSED", 640, 206, 28, P.cream, "center");
      button(540, 232, 200, 40, "RESUME", () => { paused = false; });
      button(540, 280, 200, 40, "ABANDON CALL", () => { screen = "briefing"; paused = false; });
    }
  }
}
requestAnimationFrame(frame);

// Test hook: lets the headless check read state without touching internals.
window.__rotorline = {
  version: 1,
  get screen() { return screen; },
  get flight() { return flight; },
  startCall,
  counts: { calls: CALLS.length, helicopters: HELICOPTERS.length,
    refits: REFIT_SLOTS.reduce((a, s) => a + s.options.length, 0),
    achievements: ACHIEVEMENTS.length },
};
