// Glass-cockpit HUD: tapes, compass, minimap, mission card and warning lamps.
import { altitudeFeet, headingDegrees, nextRingDistance, ringBearingDegrees, speedKnots } from './flight.js';
import { WORLD, terrainHeight } from './world.js';
import { roundRect } from './render.js';

function panel(ctx, x, y, w, h, alpha = 0.58) {
  ctx.fillStyle = `rgba(6,18,32,${alpha})`;
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(125,211,252,0.65)';
  ctx.lineWidth = 1.6; ctx.stroke();
}

function tape(ctx, x, y, w, h, value, label, unit, step, colour) {
  panel(ctx, x, y, w, h, 0.52);
  ctx.save();
  roundRect(ctx, x, y, w, h, 12); ctx.clip();
  ctx.textAlign = 'center';
  const centre = y + h / 2;
  const first = Math.floor((value - step * 3) / step) * step;
  for (let v = first; v <= value + step * 3; v += step) {
    if (v < 0) continue;
    const yy = centre - (v - value) / step * (h / 6.4);
    ctx.strokeStyle = 'rgba(226,242,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + w - 18, yy); ctx.lineTo(x + w - 6, yy); ctx.stroke();
    ctx.fillStyle = 'rgba(226,242,255,0.92)';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(String(v), x + w / 2 - 8, yy + 5);
  }
  ctx.restore();
  ctx.fillStyle = colour;
  roundRect(ctx, x - 4, centre - 19, w + 8, 38, 8); ctx.fill();
  ctx.fillStyle = '#071423';
  ctx.font = '900 23px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(value), x + w / 2, centre + 8);
  ctx.fillStyle = '#a5f3fc';
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.fillText(`${label} ${unit}`, x + w / 2, y - 8);
}

function compass(ctx, w, flight) {
  const cw = Math.min(520, w * 0.44), x = w / 2 - cw / 2, y = 16;
  panel(ctx, x, y, cw, 46, 0.5);
  const hdg = headingDegrees(flight);
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save();
  roundRect(ctx, x, y, cw, 46, 12); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const bearing = ((Math.round((hdg + d) / 15) * 15) % 360 + 360) % 360;
    let delta = bearing - hdg;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const xx = w / 2 + delta * (cw / 130);
    ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(xx, y + 30); ctx.lineTo(xx, y + 40); ctx.stroke();
    ctx.fillStyle = names[bearing] ? '#ffd34d' : '#e0f2fe';
    ctx.font = names[bearing] ? '900 18px system-ui, sans-serif' : '700 13px system-ui, sans-serif';
    ctx.fillText(names[bearing] || String(Math.round(bearing / 10) % 36).padStart(2, '0'), xx, y + 24);
  }
  // Gold bug for the next ring bearing.
  let bug = ringBearingDegrees(flight) - hdg;
  if (bug > 180) bug -= 360;
  if (bug < -180) bug += 360;
  if (Math.abs(bug) < 62) {
    const bx = w / 2 + bug * (cw / 130);
    ctx.fillStyle = '#ffb000';
    ctx.beginPath();
    ctx.moveTo(bx, y + 44); ctx.lineTo(bx - 8, y + 32); ctx.lineTo(bx + 8, y + 32);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(w / 2, y + 50); ctx.lineTo(w / 2 - 9, y + 38); ctx.lineTo(w / 2 + 9, y + 38);
  ctx.closePath(); ctx.fill();
  ctx.font = '900 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`HDG ${String(Math.round(hdg)).padStart(3, '0')}°`, w / 2, y + 70);
}

function bar(ctx, x, y, w, label, frac, colour, text) {
  ctx.fillStyle = '#dbeafe';
  ctx.font = '900 12px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(15,35,55,0.85)';
  roundRect(ctx, x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { roundRect(ctx, x, y, Math.max(10, w * Math.min(1, frac)), 13, 6); ctx.fill(); }
  ctx.strokeStyle = 'rgba(191,230,255,0.7)'; ctx.lineWidth = 1.2;
  roundRect(ctx, x, y, w, 13, 6); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(text, x + w, y - 5);
}

function minimap(ctx, x, y, size, flight, time) {
  panel(ctx, x, y, size, size, 0.62);
  const cx = x + size / 2, cy = y + size / 2, scale = size / 12500;
  ctx.save();
  roundRect(ctx, x, y, size, size, 12); ctx.clip();
  ctx.fillStyle = '#0b5f96'; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#3f9e57';
  ctx.beginPath(); ctx.ellipse(cx, cy, 5200 * scale, 5200 * scale, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a8f7a';
  ctx.beginPath(); ctx.ellipse(cx - 300 * scale, cy - 500 * scale, 1900 * scale, 1500 * scale, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f0d48a';
  ctx.beginPath(); ctx.ellipse(cx, cy, 5050 * scale, 5050 * scale, 0, 0, Math.PI * 2);
  ctx.strokeStyle = '#f0d48a'; ctx.lineWidth = 3; ctx.stroke();
  const toMap = (wx, wz) => [cx + wx * scale, cy - wz * scale];
  // City, runway, lighthouse.
  let [mx, my] = toMap(WORLD.cityCentre.x, WORLD.cityCentre.z);
  ctx.fillStyle = '#fbbf24';
  for (let i = 0; i < 16; i++) ctx.fillRect(mx - 12 + (i % 4) * 7, my - 10 + Math.floor(i / 4) * 7, 4, 4);
  const [rx, ry] = toMap(WORLD.runway.x, WORLD.runway.z);
  ctx.save(); ctx.translate(rx, ry); ctx.rotate(-WORLD.runway.heading);
  ctx.fillStyle = '#e2e8f0'; ctx.fillRect(-3, -26, 6, 52);
  ctx.restore();
  const [lx, ly] = toMap(WORLD.lighthouse.x, WORLD.lighthouse.z);
  ctx.fillStyle = Math.sin(time * 4) > 0 ? '#fff3b0' : '#f59e0b';
  ctx.beginPath(); ctx.arc(lx, ly, 5, 0, Math.PI * 2); ctx.fill();
  // Route line through remaining rings.
  ctx.strokeStyle = 'rgba(255,209,77,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
  ctx.beginPath();
  const [px, py] = toMap(flight.x, flight.z);
  ctx.moveTo(px, py);
  flight.mission.rings.slice(flight.ringIndex).forEach((ring) => {
    const [gx, gy] = toMap(ring[0], ring[2]);
    ctx.lineTo(gx, gy);
  });
  ctx.stroke(); ctx.setLineDash([]);
  flight.mission.rings.forEach((ring, i) => {
    if (i < flight.ringIndex) return;
    const [gx, gy] = toMap(ring[0], ring[2]);
    ctx.strokeStyle = i === flight.ringIndex ? '#ffb000' : 'rgba(255,255,255,0.8)';
    ctx.lineWidth = i === flight.ringIndex ? 3.5 : 2;
    ctx.beginPath(); ctx.arc(gx, gy, i === flight.ringIndex ? 8 : 5.5, 0, Math.PI * 2); ctx.stroke();
  });
  // Aircraft arrow.
  ctx.save(); ctx.translate(px, py); ctx.rotate(flight.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0b3b66'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(9, 10); ctx.lineTo(0, 5); ctx.lineTo(-9, 10);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = '#a5f3fc';
  ctx.font = '900 12px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('AZURA ATOLL', x + 10, y + 18);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'right';
  ctx.fillText('N ↑', x + size - 10, y + 18);
}

export function drawHud(ctx, w, h, flight, time, view) {
  compass(ctx, w, flight);
  tape(ctx, 26, h * 0.345, 92, h * 0.295, speedKnots(flight), 'SPEED', 'KT', 20, '#7dd3fc');
  tape(ctx, w - 118, h * 0.345, 92, h * 0.295, altitudeFeet(flight), 'ALTITUDE', 'FT', 200, '#86efac');

  // Mission card, top-left.
  panel(ctx, 22, 18, 318, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd34d';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText(flight.mission.name, 38, 46);
  ctx.fillStyle = '#e0f2fe';
  ctx.font = '600 14.5px system-ui, sans-serif';
  wrapText(ctx, flight.mission.goal, 38, 70, 286, 19, 2);
  const dist = nextRingDistance(flight);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 16px system-ui, sans-serif';
  const ringText = flight.ringIndex < flight.mission.rings.length
    ? `RING ${flight.ringIndex + 1}/${flight.mission.rings.length} · ${Math.round(dist)} m`
    : 'FINAL APPROACH · RUNWAY 36';
  ctx.fillText(ringText, 38, 112);

  // Score / time card, top-right.
  panel(ctx, w - 252, 18, 230, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd34d';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillText('SCORE', w - 40, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(flight.score.toLocaleString('en-US'), w - 40, 78);
  const remain = Math.max(0, flight.mission.time - flight.elapsed);
  const mm = String(Math.floor(remain / 60)).padStart(2, '0');
  const ss = String(Math.floor(remain % 60)).padStart(2, '0');
  ctx.fillStyle = remain < 30 ? '#ff8080' : '#a5f3fc';
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.fillText(`TIME ${mm}:${ss}`, w - 40, 106);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#a5f3fc';
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.fillText(view === 'cockpit' ? 'COCKPIT CAM' : 'CHASE CAM', w - 234, 42);

  // Systems panel bottom-left; the cockpit dashboard already shows these.
  const sysY = h - 148;
  if (view !== 'cockpit') {
    panel(ctx, 22, sysY, 252, 126);
    bar(ctx, 38, sysY + 34, 220, 'THROTTLE', flight.throttle, '#38bdf8', `${Math.round(flight.throttle * 100)}%`);
    bar(ctx, 38, sysY + 72, 220, 'FUEL', flight.fuel / 100,
      flight.fuel < 22 ? '#ff4747' : '#ffb000', `${Math.round(flight.fuel)}%`);
    bar(ctx, 38, sysY + 110, 220, 'DAMAGE', flight.damage / 100,
      flight.damage > 55 ? '#ff3344' : '#fb923c', `${Math.round(flight.damage)}%`);
  }

  minimap(ctx, w - 196, h - 196, 174, flight, time);

  // Centre reticle + flight-path marker + target direction arrow.
  const cx = w / 2, cy = h * (view === 'cockpit' ? 0.42 : 0.40);
  ctx.strokeStyle = 'rgba(125,255,190,0.95)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 20, cy);
  ctx.moveTo(cx + 20, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 30); ctx.lineTo(cx, cy - 20);
  ctx.stroke();
  ctx.fillStyle = '#7dffbe';
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();

  let rel = ringBearingDegrees(flight) - headingDegrees(flight);
  if (rel > 180) rel -= 360;
  if (rel < -180) rel += 360;
  if (Math.abs(rel) > 14 && flight.ringIndex < flight.mission.rings.length) {
    const ax = cx + Math.sign(rel) * 120, ay = cy - 54;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.sign(rel) * Math.PI / 2);
    ctx.fillStyle = '#ffb000';
    ctx.beginPath();
    ctx.moveTo(0, -18); ctx.lineTo(13, 12); ctx.lineTo(0, 4); ctx.lineTo(-13, 12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffd34d';
    ctx.font = '900 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('NEXT RING', ax, ay + 34);
  }

  // Warnings + transient message.
  const warnings = [];
  if (flight.stalled) warnings.push(['STALL — NOSE DOWN · THROTTLE UP', '#ff3344']);
  else if (flight.fuel < 18) warnings.push(['LOW FUEL — LAND OR FINISH FAST', '#ffb000']);
  else if (flight.y - Math.max(0, terrainHeight(flight.x, flight.z)) < 90 && flight.speed > 60) {
    warnings.push(['TERRAIN — PULL UP', '#ff7a1a']);
  }
  if (warnings.length && Math.sin(time * 8) > -0.35) {
    ctx.font = '900 25px system-ui, sans-serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText(warnings[0][0]).width + 44;
    ctx.fillStyle = 'rgba(60,4,10,0.72)';
    roundRect(ctx, cx - tw / 2, h * 0.155, tw, 44, 10); ctx.fill();
    ctx.strokeStyle = warnings[0][1]; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = warnings[0][1];
    ctx.fillText(warnings[0][0], cx, h * 0.155 + 30);
  }
  if (flight.messageTimer > 0 && flight.state === 'flying') {
    ctx.font = '800 21px system-ui, sans-serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText(flight.message).width + 40;
    panel(ctx, cx - tw / 2, h * 0.215, tw, 40, 0.55);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(flight.message, cx, h * 0.215 + 27);
  }

  // Bottom centre control strip.
  ctx.font = '700 13.5px system-ui, sans-serif'; ctx.textAlign = 'center';
  const strip = 'W/S pitch · A/D bank · SHIFT/CTRL throttle · SPACE brake · C camera · G gear · P pause';
  const sw = ctx.measureText(strip).width + 34;
  panel(ctx, cx - sw / 2, h - 42, sw, 30, 0.45);
  ctx.fillStyle = '#dbeafe';
  ctx.fillText(strip, cx, h - 22);
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++; line = word;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}
