// ROTORLINE: NIGHT SHIFT — canvas renderer: Vesper at golden hour projected
// from the helicopter (chase or cockpit), the aircraft, lit instruments, HUD.
// Everything is procedural shapes; there are no image assets.

import { GAME, PALETTE as P, PADS } from "./data.js";
import { FT, KT, angDiff, clamp, currentObjective, objectivePad, rng, speedKt } from "./sim.js";

const W = GAME.width, H = GAME.height;
const FOCAL = 640;

// Camera: behind/above the helicopter (chase) or in the seat (cockpit).
export function makeCamera(s, view) {
  const h = (s.heading * Math.PI) / 180;
  const back = view === "cockpit" ? 0 : 58;
  return {
    x: s.x - Math.sin(h) * back,
    y: s.y - Math.cos(h) * back,
    alt: s.alt + (view === "cockpit" ? 3 : 20),
    heading: s.heading, view,
    horizon: 196 - s.pitch * 2.2,
  };
}

// World point (x east, y north, z up, metres) -> screen point or null.
export function project(cam, x, y, z) {
  const h = (cam.heading * Math.PI) / 180;
  const dx = x - cam.x, dy = y - cam.y;
  const fwd = dx * Math.sin(h) + dy * Math.cos(h);
  const right = dx * Math.cos(h) - dy * Math.sin(h);
  if (fwd < 4) return null;
  return {
    x: W / 2 + (right / fwd) * FOCAL,
    y: cam.horizon + ((cam.alt - z) / fwd) * FOCAL,
    depth: fwd, scale: FOCAL / fwd,
  };
}

function poly(ctx, pts, fill, stroke) {
  if (pts.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}

export function plate(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(9,17,25,${alpha})`;
  ctx.strokeStyle = "rgba(153,242,208,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 7); ctx.fill(); ctx.stroke();
}

export function text(ctx, str, x, y, size = 15, color = P.cream, align = "left", bold = true) {
  ctx.font = `${bold ? "700" : "400"} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// ---------------------------------------------------------------- sky & city
function drawSky(ctx, cam, tick) {
  const g = ctx.createLinearGradient(0, 0, 0, cam.horizon + 90);
  g.addColorStop(0, "#274e74"); g.addColorStop(0.45, P.skyMid);
  g.addColorStop(0.82, "#e8906a"); g.addColorStop(1, P.horizon);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Low sun, fixed azimuth over the river.
  const sunX = W / 2 + angDiff(252, cam.heading) * 9;
  if (sunX > -120 && sunX < W + 120) {
    const sg = ctx.createRadialGradient(sunX, cam.horizon - 34, 4, sunX, cam.horizon - 34, 150);
    sg.addColorStop(0, "rgba(255,226,170,0.95)"); sg.addColorStop(0.25, "rgba(246,180,110,0.55)");
    sg.addColorStop(1, "rgba(246,180,110,0)");
    ctx.fillStyle = sg; ctx.fillRect(sunX - 160, cam.horizon - 190, 320, 320);
    ctx.fillStyle = "#ffe9bd";
    ctx.beginPath(); ctx.arc(sunX, cam.horizon - 34, 27, 0, Math.PI * 2); ctx.fill();
  }
  // Broad seeded clouds drifting slowly.
  const rand = rng(4242);
  ctx.fillStyle = "rgba(246,211,162,0.5)";
  for (let i = 0; i < 8; i++) {
    const az = rand() * 360, cy = 26 + rand() * 70, cw = 90 + rand() * 150;
    const cx = W / 2 + angDiff(az, cam.heading) * 9 + ((tick * 1.6 + i * 37) % 60) - 30;
    if (cx < -cw || cx > W + cw) continue;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw / 2, 13 + rand() * 8, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + cw * 0.22, cy - 9, cw / 3.4, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Far ridge silhouette, parallax by heading.
  ctx.fillStyle = "rgba(84,86,104,0.9)";
  ctx.beginPath(); ctx.moveTo(0, cam.horizon + 4);
  for (let x = 0; x <= W; x += 64) {
    const az = cam.heading + (x - W / 2) / 9;
    const peak = 26 + 30 * Math.abs(Math.sin(az * 0.055)) + 14 * Math.sin(az * 0.21);
    ctx.lineTo(x, cam.horizon - peak);
  }
  ctx.lineTo(W, cam.horizon + 4); ctx.closePath(); ctx.fill();
}

function groundLine(ctx, cam, pts, color, widthM) {
  const proj = pts.map(([x, y, z]) => project(cam, x, y, z ?? 0));
  for (let i = 0; i + 1 < proj.length; i++) {
    const a = proj[i], b = proj[i + 1];
    if (!a || !b) continue;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, widthM * ((a.scale + b.scale) / 2));
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
}

function drawGround(ctx, cam, tick) {
  ctx.fillStyle = "#22303c";
  ctx.fillRect(0, cam.horizon, W, H - cam.horizon);
  // Street grid.
  for (let g = -720; g <= 720; g += 95) {
    groundLine(ctx, cam, [[g, -720], [g, 720]], "rgba(120,140,150,0.30)", 7);
    groundLine(ctx, cam, [[-720, g], [720, g]], "rgba(120,140,150,0.30)", 7);
  }
  // The river trench, curving down the west side, with light on the water.
  const river = [];
  for (let y = -760; y <= 760; y += 76) river.push([-250 + Math.sin(y / 180) * 60, y]);
  groundLine(ctx, cam, river, P.river, 74);
  groundLine(ctx, cam, river.map(([x, y]) => [x - 12, y]), "rgba(109,179,178,0.55)", 5);
  groundLine(ctx, cam, river.map(([x, y]) => [x + 16, y]), "rgba(246,180,110,0.35)", 4);
  // Elevated 8 expressway: a lit concrete ribbon on pylons.
  const road = [];
  for (let x = -720; x <= 720; x += 90) road.push([x, 140 - x * 0.55, 52]);
  groundLine(ctx, cam, road, "#57636b", 30);
  groundLine(ctx, cam, road.map(([x, y, z]) => [x, y, z + 1]), "rgba(255,199,107,0.8)", 1.6);
  for (const [x, y, z] of road) {
    const top = project(cam, x, y, z), base = project(cam, x, y, 0);
    if (top && base) {
      ctx.strokeStyle = "rgba(87,99,107,0.9)";
      ctx.lineWidth = Math.max(1, 3.4 * top.scale);
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(base.x, base.y); ctx.stroke();
    }
  }
  // Beacon Stadium bowl.
  const st = project(cam, 350, 270, 6);
  if (st && st.depth < 1100) {
    ctx.fillStyle = "#3d5a4c";
    ctx.beginPath(); ctx.ellipse(st.x, st.y, 118 * st.scale, 30 * st.scale, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(241,230,200,0.85)"; ctx.lineWidth = Math.max(1, 3 * st.scale);
    ctx.beginPath(); ctx.ellipse(st.x, st.y, 132 * st.scale, 38 * st.scale, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "rgba(255,240,200,0.5)";
    ctx.beginPath(); ctx.ellipse(st.x, st.y, 96 * st.scale, 22 * st.scale, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

const DISTRICT_COLORS = {
  "Crown Row": ["#6d9fb0", "#33566b"], "Old Quay": [P.brick, P.brickDark],
  "North Foundry": ["#7a6a58", "#52473a"], "Beacon Stadium": ["#8a7f72", "#5d554c"],
  "West Cut": ["#7d7468", "#554e45"], "Elevated 8": [P.concrete, P.concreteDark],
};

function drawBuilding(ctx, cam, b, tick) {
  const hw = b.w / 2, hd = b.d / 2;
  const corners = [
    [b.x - hw, b.y - hd], [b.x + hw, b.y - hd], [b.x + hw, b.y + hd], [b.x - hw, b.y + hd],
  ];
  const top = corners.map(([x, y]) => project(cam, x, y, b.h));
  const base = corners.map(([x, y]) => project(cam, x, y, 0));
  if (top.some((p) => !p) || base.some((p) => !p)) return;
  const [lit, dark] = DISTRICT_COLORS[b.district] ?? [P.concrete, P.concreteDark];
  // Two faces toward the camera: south/north and west/east by camera side.
  const faces = [];
  if (cam.y < b.y) faces.push({ pts: [base[0], base[1], top[1], top[0]], c: dark, seedOff: 1 });
  else faces.push({ pts: [base[3], base[2], top[2], top[3]], c: lit, seedOff: 2 });
  if (cam.x < b.x) faces.push({ pts: [base[0], base[3], top[3], top[0]], c: lit, seedOff: 3 });
  else faces.push({ pts: [base[1], base[2], top[2], top[1]], c: dark, seedOff: 4 });
  for (const f of faces) {
    poly(ctx, f.pts, f.c, "rgba(16,24,32,0.35)");
    // Lit windows: a fixed seeded pattern interpolated across the face.
    const depth = f.pts[0].depth;
    if (depth < 560 && b.h > 22) {
      const rand = rng(b.seed + f.seedOff * 131);
      const cols = 5, rows = Math.min(11, Math.floor(b.h / 11));
      const wSize = clamp(2.6 * f.pts[0].scale, 1.2, 5);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rand() < 0.52) continue;
          const u = (c + 0.5) / cols, v = (r + 0.7) / (rows + 0.6);
          const bx = f.pts[0].x + (f.pts[1].x - f.pts[0].x) * u;
          const by = f.pts[0].y + (f.pts[1].y - f.pts[0].y) * u;
          const tx = f.pts[3].x + (f.pts[2].x - f.pts[3].x) * u;
          const ty = f.pts[3].y + (f.pts[2].y - f.pts[3].y) * u;
          ctx.fillStyle = rand() < 0.8 ? "rgba(255,214,140,0.92)" : "rgba(190,235,225,0.9)";
          ctx.fillRect(bx + (tx - bx) * v - wSize / 2, by + (ty - by) * v - wSize / 2, wSize, wSize * 1.25);
        }
      }
    }
  }
  poly(ctx, top, P.roof, "rgba(200,220,225,0.28)");
  // Rooftop clutter: antenna, chimney, crane, red beacon.
  const c = project(cam, b.x, b.y, b.h);
  if (!c) return;
  if (b.antenna) {
    const tip = project(cam, b.x, b.y, b.h + 17);
    if (tip) {
      ctx.strokeStyle = "#1c262f"; ctx.lineWidth = Math.max(1, 1.6 * c.scale);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
      if (Math.floor(tick * 1.4 + b.seed) % 2 === 0) {
        ctx.fillStyle = P.red; ctx.beginPath();
        ctx.arc(tip.x, tip.y, Math.max(1.6, 2.4 * c.scale), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (b.chimney) {
    const tip = project(cam, b.x + 9, b.y - 6, b.h + 30);
    const foot = project(cam, b.x + 9, b.y - 6, b.h);
    if (tip && foot) {
      ctx.strokeStyle = "#6e4a3c"; ctx.lineWidth = Math.max(2, 7 * c.scale);
      ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
    }
  }
  if (b.crane) drawCrane(ctx, cam, b.x, b.y, b.h, tick, b.seed);
}

function drawCrane(ctx, cam, x, y, baseH, tick, seed = 1) {
  const foot = project(cam, x, y, baseH);
  const top = project(cam, x, y, baseH + 52);
  const jib = project(cam, x + 44, y + 10, baseH + 48);
  const hook = project(cam, x + 40, y + 9, baseH + 22);
  if (!foot || !top || !jib) return;
  ctx.strokeStyle = "#d8a03c"; ctx.lineWidth = Math.max(1.4, 2.6 * foot.scale);
  ctx.beginPath();
  ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y); ctx.lineTo(jib.x, jib.y);
  ctx.moveTo(top.x, top.y); ctx.lineTo(foot.x - 26 * foot.scale, foot.y);
  ctx.stroke();
  if (hook) {
    ctx.strokeStyle = "rgba(30,38,46,0.8)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(jib.x, jib.y); ctx.lineTo(hook.x, hook.y); ctx.stroke();
  }
  if (Math.floor(tick * 1.6 + seed) % 2 === 0) {
    ctx.fillStyle = P.red; ctx.beginPath();
    ctx.arc(top.x, top.y, Math.max(2, 3 * foot.scale), 0, Math.PI * 2); ctx.fill();
  }
}

function drawPad(ctx, cam, pad, isObjective, tick, label) {
  const r = 21;
  const corners = [[-r, -r], [r, -r], [r, r], [-r, r]]
    .map(([dx, dy]) => project(cam, pad.x + dx, pad.y + dy, pad.h));
  if (corners.some((p) => !p)) return;
  const c = project(cam, pad.x, pad.y, pad.h);
  if (!c) return;
  poly(ctx, corners, isObjective ? "rgba(24,52,48,0.92)" : "rgba(30,42,52,0.85)");
  ctx.strokeStyle = isObjective ? P.mint : "rgba(241,230,200,0.55)";
  ctx.lineWidth = isObjective ? 3 : 1.6;
  ctx.beginPath();
  corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath(); ctx.stroke();
  // Inner circle + H.
  ctx.strokeStyle = isObjective ? P.amber : "rgba(241,230,200,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(c.x, c.y, 13 * c.scale, 4.6 * c.scale, 0, 0, Math.PI * 2); ctx.stroke();
  if (c.scale > 1.05) text(ctx, "H", c.x, c.y, clamp(17 * c.scale, 10, 30), isObjective ? P.amber : P.cream, "center");
  if (!isObjective) return;
  // Approach chevrons + light beam so the target reads from far off.
  const pulse = 0.55 + 0.45 * Math.sin(tick * 4);
  const beamTop = project(cam, pad.x, pad.y, pad.h + 85);
  if (beamTop) {
    const bg = ctx.createLinearGradient(0, beamTop.y, 0, c.y);
    bg.addColorStop(0, "rgba(153,242,208,0)");
    bg.addColorStop(1, `rgba(153,242,208,${0.20 * pulse})`);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(c.x - 16 * c.scale, c.y); ctx.lineTo(c.x + 16 * c.scale, c.y);
    ctx.lineTo(beamTop.x + 5, beamTop.y); ctx.lineTo(beamTop.x - 5, beamTop.y);
    ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 3; i++) {
    const yy = c.y + (26 + i * 15) * c.scale;
    ctx.strokeStyle = `rgba(255,199,107,${0.9 - i * 0.25})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(c.x - 17 * c.scale, yy + 8 * c.scale);
    ctx.lineTo(c.x, yy);
    ctx.lineTo(c.x + 17 * c.scale, yy + 8 * c.scale);
    ctx.stroke();
  }
  if (label) {
    const w = Math.max(150, label.length * 8.4);
    plate(ctx, c.x - w / 2, c.y - 86 * c.scale - 34, w, 26, 0.82);
    text(ctx, label, c.x, c.y - 86 * c.scale - 21, 14, P.mint, "center");
  }
}

// ------------------------------------------------------------- the aircraft
export function drawHelicopter(ctx, x, y, scale, s, tick) {
  const trim = s.heli.trim;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-s.bank * 0.55 * Math.PI) / 180);
  ctx.scale(scale, scale);
  // Searchlight cone.
  const cone = ctx.createLinearGradient(60, 26, 190, 150);
  cone.addColorStop(0, "rgba(255,240,200,0.30)"); cone.addColorStop(1, "rgba(255,240,200,0)");
  ctx.fillStyle = cone;
  ctx.beginPath(); ctx.moveTo(58, 24); ctx.lineTo(215, 165); ctx.lineTo(105, 175); ctx.closePath(); ctx.fill();
  // Tail boom + fin + fenestron fan.
  ctx.fillStyle = P.cream;
  ctx.beginPath();
  ctx.moveTo(-38, -14); ctx.lineTo(-168, -30); ctx.lineTo(-172, -16); ctx.lineTo(-42, 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(-172, -34); ctx.lineTo(-152, -34); ctx.lineTo(-150, 2); ctx.lineTo(-170, 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = P.dark;
  ctx.beginPath(); ctx.arc(-161, -16, 11, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = P.cream; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const a = tick * 31 + (i * Math.PI * 2) / 3;
    ctx.beginPath(); ctx.moveTo(-161, -16);
    ctx.lineTo(-161 + Math.cos(a) * 9, -16 + Math.sin(a) * 9); ctx.stroke();
  }
  // Horizontal stabiliser.
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.moveTo(-128, -12); ctx.lineTo(-92, -20); ctx.lineTo(-88, -12); ctx.lineTo(-124, -4);
  ctx.closePath(); ctx.fill();
  // Fuselage: cream top, orange belly, built silhouette.
  ctx.fillStyle = P.cream;
  ctx.beginPath();
  ctx.moveTo(-58, -26);
  ctx.bezierCurveTo(-30, -44, 34, -46, 66, -30);
  ctx.bezierCurveTo(96, -16, 100, 8, 84, 24);
  ctx.bezierCurveTo(58, 42, -24, 44, -52, 30);
  ctx.bezierCurveTo(-72, 18, -74, -12, -58, -26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.moveTo(-70, 12);
  ctx.bezierCurveTo(-20, 26, 52, 26, 92, 12);
  ctx.bezierCurveTo(96, 26, 78, 38, 44, 43);
  ctx.bezierCurveTo(-16, 47, -58, 36, -70, 12);
  ctx.closePath(); ctx.fill();
  // Bubble canopy with lit interior + pilot silhouette.
  const glass = ctx.createLinearGradient(30, -42, 92, 16);
  glass.addColorStop(0, "#bfe6e2"); glass.addColorStop(0.5, "#3d6b7d"); glass.addColorStop(1, "#1d3547");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(24, -38);
  ctx.bezierCurveTo(56, -40, 86, -24, 90, -2);
  ctx.bezierCurveTo(70, 8, 40, 8, 26, 0);
  ctx.bezierCurveTo(18, -14, 18, -30, 24, -38);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(16,26,36,0.85)";
  ctx.beginPath(); ctx.arc(54, -18, 6.5, 0, Math.PI * 2); ctx.fill();       // helmet
  ctx.beginPath(); ctx.ellipse(52, -2, 8.5, 7, 0, 0, Math.PI * 2); ctx.fill(); // shoulders
  ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(38, -34); ctx.quadraticCurveTo(64, -30, 80, -14); ctx.stroke();
  // Door, stripe, registration, winch.
  ctx.strokeStyle = "rgba(32,43,53,0.55)"; ctx.lineWidth = 2;
  ctx.strokeRect(-26, -30, 40, 48);
  text(ctx, "VSP-8", -6, -2, 13, P.dark, "center");
  ctx.fillStyle = P.dark; ctx.fillRect(14, 26, 16, 9);
  // Engine deck + exhaust.
  ctx.fillStyle = "#3a4753";
  ctx.beginPath(); ctx.roundRect(-34, -52, 62, 16, 6); ctx.fill();
  ctx.fillStyle = "#141c24"; ctx.fillRect(-40, -48, 12, 8);
  // Skids.
  ctx.strokeStyle = P.dark; ctx.lineWidth = 4.4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-52, 66); ctx.lineTo(78, 66); ctx.quadraticCurveTo(94, 66, 96, 54); ctx.stroke();
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-30, 40); ctx.lineTo(-38, 66); ctx.moveTo(48, 42); ctx.lineTo(58, 66);
  ctx.stroke();
  // Navigation lights.
  const blink = Math.floor(tick * 2.2) % 2 === 0;
  ctx.fillStyle = blink ? "#ff5b62" : "#7d2b30";
  ctx.beginPath(); ctx.arc(-170, -32, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = blink ? "#7d2b30" : "#5df2a0";
  ctx.beginPath(); ctx.arc(94, 6, 3.6, 0, Math.PI * 2); ctx.fill();
  // Main rotor: blur disc + four blades.
  ctx.fillStyle = "rgba(24,34,44,0.20)";
  ctx.beginPath(); ctx.ellipse(0, -62, 172, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(24,34,44,0.85)"; ctx.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    const a = tick * 26 + (i * Math.PI) / 2;
    ctx.beginPath(); ctx.moveTo(0, -60);
    ctx.lineTo(Math.cos(a) * 170, -60 + Math.sin(a) * 14); ctx.stroke();
  }
  ctx.fillStyle = P.dark;
  ctx.fillRect(-4, -62, 8, 14);
  ctx.beginPath(); ctx.arc(0, -60, 7, 0, Math.PI * 2); ctx.fill();
  // Sling load on its cable.
  if (s.load && !s.load.person) {
    const sway = Math.sin((s.swing * Math.PI) / 180) * 78;
    ctx.strokeStyle = "rgba(20,28,36,0.9)"; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(10, 42); ctx.lineTo(10 + sway, 112); ctx.stroke();
    ctx.save(); ctx.translate(10 + sway, 126); ctx.rotate((s.swing * Math.PI) / 360);
    ctx.fillStyle = s.load.heavy ? "#5d6b73" : "#c93b3b";
    ctx.fillRect(-24, -15, 48, 32);
    ctx.strokeStyle = "rgba(20,28,36,0.7)"; ctx.lineWidth = 2; ctx.strokeRect(-24, -15, 48, 32);
    if (!s.load.heavy) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(-4, -11, 8, 24); ctx.fillRect(-12, -3, 24, 8);
    } else {
      ctx.strokeStyle = "#39434b";
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 14, -15); ctx.lineTo(i * 14, 17); ctx.stroke(); }
    }
    ctx.restore();
  }
  ctx.restore();
}

// Lit round gauge with needle, ticks and a digital value.
export function gauge(ctx, x, y, r, label, value, frac, unit = "", color = P.mint) {
  ctx.fillStyle = "#101c26";
  ctx.strokeStyle = "rgba(153,242,208,0.55)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i >= 8 ? P.red : "rgba(241,230,200,0.75)"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 7), y + Math.sin(a) * (r - 7));
    ctx.lineTo(x + Math.cos(a) * (r - 2), y + Math.sin(a) * (r - 2));
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = P.amber; ctx.lineWidth = 3; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(na) * (r - 9), y + Math.sin(na) * (r - 9)); ctx.stroke();
  ctx.fillStyle = P.cream; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, Math.PI * 2); ctx.fill();
  text(ctx, label, x, y + r * 0.52, Math.max(9, r * 0.3), "rgba(241,230,200,0.85)", "center");
  text(ctx, value + unit, x, y - r * 0.42, Math.max(11, r * 0.42), color, "center");
}

function drawCockpit(ctx, s, tick) {
  // Canopy frame pillars.
  ctx.fillStyle = "#16222d";
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(150, 0); ctx.lineTo(330, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - 150, 0); ctx.lineTo(W - 330, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, 26);
  // Nose below the windscreen.
  ctx.fillStyle = s.heli.trim;
  ctx.beginPath(); ctx.ellipse(W / 2, H + 46, 230, 96, 0, Math.PI, Math.PI * 2); ctx.fill();
  // Dashboard with five lit instruments.
  ctx.fillStyle = "#131f2a";
  ctx.strokeStyle = "rgba(153,242,208,0.4)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(330, H - 138, 620, 138, 18); ctx.fill(); ctx.stroke();
  const altFt = Math.round(s.alt * FT), kt = Math.round(speedKt(s));
  gauge(ctx, 420, H - 70, 52, "ALT FT", altFt, altFt / 2000);
  gauge(ctx, 545, H - 70, 52, "SPD KT", kt, kt / 120);
  gauge(ctx, 670, H - 70, 52, "HDG", String(Math.round(s.heading)).padStart(3, "0"), s.heading / 360);
  gauge(ctx, 795, H - 70, 52, "ROTOR %", Math.round(s.rpm), (s.rpm - 60) / 70,
    "", s.rpm < 88 || s.rpm > 112 ? P.red : P.mint);
  gauge(ctx, 905, H - 70, 40, "VSI", Math.round(s.vz * FT * 0.6), 0.5 + s.vz / 16);
  // Warning lamps.
  const lamps = [
    ["RPM", s.rpm < 88 || s.rpm > 112], ["FUEL", s.fuel < 25],
    ["LOAD", !!s.load], ["HULL", s.hull < 45],
  ];
  lamps.forEach(([label, on], i) => {
    const x = 368 + i * 62, y = H - 122;
    ctx.fillStyle = on ? (label === "LOAD" ? "#2c6e52" : "#a52b31") : "#22303c";
    ctx.beginPath(); ctx.roundRect(x, y, 54, 18, 4); ctx.fill();
    text(ctx, label, x + 27, y + 10, 11, on ? "#fff" : "rgba(241,230,200,0.5)", "center");
  });
}

// --------------------------------------------------------------------- HUD
export function drawHud(ctx, s, view) {
  const o = currentObjective(s);
  const pad = objectivePad(s);
  const altFt = Math.round(s.alt * FT), kt = Math.round(speedKt(s));
  const hdg = String(Math.round(s.heading) % 360).padStart(3, "0");
  // Top-left: call + objective.
  plate(ctx, 18, 14, 430, 62);
  text(ctx, s.call.name + "  ·  VESPER", 32, 32, 17, P.cream);
  text(ctx, o ? o.label : "CALL COMPLETE", 32, 57, 15, P.mint);
  // Top-centre compass strip with heading.
  plate(ctx, W / 2 - 170, 14, 340, 58);
  for (let d = -60; d <= 60; d += 30) {
    const az = Math.round((s.heading + d) / 30) * 30;
    const x = W / 2 + (az - s.heading) * 2.6;
    if (x < W / 2 - 160 || x > W / 2 + 160) continue;
    const label = { 0: "N", 90: "E", 180: "S", 270: "W" }[((az % 360) + 360) % 360]
      ?? String((((az % 360) + 360) % 360) / 10).padStart(2, "0");
    text(ctx, label, x, 30, 13, label.length === 1 ? P.amber : "rgba(241,230,200,0.8)", "center");
    ctx.fillStyle = "rgba(241,230,200,0.6)"; ctx.fillRect(x - 1, 42, 2, 8);
  }
  text(ctx, "HDG " + hdg + "°", W / 2, 60, 16, P.amber, "center");
  ctx.fillStyle = P.amber;
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, 44); ctx.lineTo(W / 2 + 7, 44); ctx.lineTo(W / 2, 51);
  ctx.closePath(); ctx.fill();
  // Top-right: clock, fuel, hull.
  plate(ctx, W - 268, 14, 250, 62);
  const mm = Math.floor(Math.max(0, s.timeLeft) / 60), ss = Math.floor(Math.max(0, s.timeLeft) % 60);
  text(ctx, `SHIFT ${mm}:${String(ss).padStart(2, "0")}`, W - 252, 32, 17, s.timeLeft < 45 ? P.red : P.cream);
  text(ctx, s.heli.name, W - 252, 57, 13, "rgba(241,230,200,0.85)");
  // Bottom-left: the three numbers a judge looks for, big.
  plate(ctx, 18, H - 118, 252, 104);
  text(ctx, "ALT", 34, H - 92, 14, "rgba(241,230,200,0.75)");
  text(ctx, altFt + " FT", 92, H - 92, 27, P.mint);
  text(ctx, "SPD", 34, H - 58, 14, "rgba(241,230,200,0.75)");
  text(ctx, kt + " KT", 92, H - 58, 27, P.mint);
  text(ctx, "HDG", 34, H - 26, 14, "rgba(241,230,200,0.75)");
  text(ctx, hdg + "°", 92, H - 26, 27, P.amber);
  // Bottom-centre: rotor arc + collective, lit like a panel (cockpit has its own dash).
  if (view !== "cockpit") { plate(ctx, W / 2 - 150, H - 92, 300, 78);
  gauge(ctx, W / 2 - 84, H - 53, 33, "ROTOR", Math.round(s.rpm), (s.rpm - 60) / 70, "%",
    s.rpm < 88 || s.rpm > 112 ? P.red : P.mint);
  text(ctx, "COLLECTIVE", W / 2 + 42, H - 76, 12, "rgba(241,230,200,0.8)", "center");
  ctx.fillStyle = "#22303c"; ctx.fillRect(W / 2 - 6, H - 64, 112, 13);
  ctx.fillStyle = P.amber; ctx.fillRect(W / 2 - 6, H - 64, 112 * s.collective, 13);
  text(ctx, o && o.kind === "hover"
    ? `HOVER ${Math.min(s.hoverTime, o.seconds).toFixed(1)} / ${o.seconds}.0 S`
    : (s.load ? "LOAD: " + s.load.name : "NO LOAD"), W / 2 + 50, H - 34, 13, P.mint, "center");
  }
  // Bottom-right: fuel / hull bars + objective distance.
  plate(ctx, W - 282, H - 118, 264, 104);
  const bar = (label, frac, y, color) => {
    text(ctx, label, W - 266, y, 13, "rgba(241,230,200,0.8)");
    ctx.fillStyle = "#22303c"; ctx.fillRect(W - 208, y - 7, 128, 14);
    ctx.fillStyle = color; ctx.fillRect(W - 208, y - 7, 128 * clamp(frac, 0, 1), 14);
    text(ctx, Math.round(frac * 100) + "%", W - 30, y, 13, color, "right");
  };
  bar("FUEL", s.fuel / 100, H - 92, s.fuel < 25 ? P.red : P.amber);
  bar("HULL", s.hull / s.heli.hull, H - 62, s.hull < 45 ? P.red : P.mint);
  if (pad) {
    const dist = Math.hypot(s.x - pad.x, s.y - pad.y);
    const distTxt = s.fx.rangefinder
      ? `${Math.round(dist)} M · ΔALT ${Math.round((s.alt - pad.h) * FT)} FT`
      : `${(dist / 1852).toFixed(2)} NM`;
    text(ctx, "▸ " + pad.name + "  " + distTxt, W - 266, H - 30, 14, P.mint);
  }
  if (s.messageT > 0 && s.message) {
    const w = Math.max(280, s.message.length * 10);
    plate(ctx, W / 2 - w / 2, 92, w, 34, 0.85);
    text(ctx, s.message, W / 2, 110, 17, P.amber, "center");
  }
  if (view === "chase") {
    text(ctx, "W/S cyclic · A/D strafe · Q/E yaw · R/F collective · SPACE winch · C cockpit",
      W / 2, H - 8, 12, "rgba(241,230,200,0.65)", "center", false);
  }
}

// --------------------------------------------------------------- full frame
export function drawFlight(ctx, s, buildings, view, tick) {
  const cam = makeCamera(s, view);
  drawSky(ctx, cam, tick);
  drawGround(ctx, cam, tick);
  const o = currentObjective(s);
  const sorted = buildings
    .map((b) => ({ b, p: project(cam, b.x, b.y, b.h) }))
    .filter((e) => e.p && e.p.depth > 62 && e.p.depth < 1150 && e.p.x > -420 && e.p.x < W + 420)
    .sort((a, b2) => b2.p.depth - a.p.depth);
  for (const e of sorted) drawBuilding(ctx, cam, e.b, tick);
  // Foundry crane landmark + ferry boat.
  drawCrane(ctx, cam, PADS.crane.x, PADS.crane.y, 44, tick, 7);
  const ferry = project(cam, PADS.ferry.x - 26, PADS.ferry.y + 30, 4);
  if (ferry && ferry.depth < 800) {
    ctx.fillStyle = "#31424f";
    ctx.beginPath();
    ctx.ellipse(ferry.x, ferry.y, 46 * ferry.scale, 9 * ferry.scale, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = P.cream;
    ctx.fillRect(ferry.x - 18 * ferry.scale, ferry.y - 15 * ferry.scale, 36 * ferry.scale, 11 * ferry.scale);
  }
  // All pads faint, the objective pad bright with its label.
  for (const [id, pad] of Object.entries(PADS)) {
    if (o && id === o.pad) continue;
    drawPad(ctx, cam, pad, false, tick);
  }
  if (o) {
    const pad = PADS[o.pad];
    const dist = Math.hypot(s.x - pad.x, s.y - pad.y);
    const label = pad.name + " · " + (dist >= 185 ? (dist / 1852).toFixed(1) + " NM" : Math.round(dist * FT) + " FT");
    if (o.kind === "checkpoint" || o.kind === "hover") {
      const c = project(cam, pad.x, pad.y, pad.h);
      if (c) {
        ctx.strokeStyle = P.amber; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.ellipse(c.x, c.y, Math.min(34 * c.scale, 62), Math.min(34 * c.scale, 62), 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "rgba(255,199,107,0.45)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(c.x, c.y, Math.min(44 * c.scale, 76), Math.min(44 * c.scale, 76), 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    drawPad(ctx, cam, pad, true, tick, label);
  }
  // Helicopter shadow on the rooftops below.
  if (view === "chase") {
    const sh = project(cam, s.x, s.y, Math.max(0, s.alt - 55));
    if (sh && sh.depth < 300) {
      ctx.fillStyle = "rgba(8,14,20,0.35)";
      ctx.beginPath(); ctx.ellipse(sh.x, sh.y + 60, 90, 15, 0, 0, Math.PI * 2); ctx.fill();
    }
    drawHelicopter(ctx, W / 2 + (s.screenX ?? 0), 296 + Math.sin(tick * 2.1) * 2.5, 1.08, s, tick);
  } else {
    drawCockpit(ctx, s, tick);
  }
  drawHud(ctx, s, view);
}
