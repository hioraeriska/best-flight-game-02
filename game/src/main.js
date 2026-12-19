// Azura Skies — a complete flight game over one island: rings, tour, landing.
// Menu, three missions, chase + cockpit cameras, fuel/damage/stall, synth audio.
import { buildCity, buildClouds, buildForest, MISSIONS } from './world.js';
import { createFlight, stepFlight } from './flight.js';
import {
  drawAircraftChase, drawCityAndForest, drawClouds, drawCockpit, drawLighthouse,
  drawRings, drawRunway, drawSea, drawSky, drawTerrain, makeCamera, projector, roundRect,
} from './render.js';
import { drawHud, wrapText } from './hud.js';
import { FlightAudio } from './audio.js';
import { FlightInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const buildings = buildCity();
const trees = buildForest();
const clouds = buildClouds();
const audio = new FlightAudio();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let flight = createFlight(0);
let screen = 'menu';
let paused = false;
let view = 'chase';
let golden = false;
let lastRing = 0;
let warnedAt = 0;
let menuButtons = [];

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function startMission(index) {
  flight = createFlight(index);
  screen = 'flying';
  paused = false;
  view = 'chase';
  golden = index === 1;
  lastRing = 0;
  audio.ensureStarted();
  statusEl.textContent = `${flight.mission.name}. ${flight.mission.goal}`;
}

function applyShot(name) {
  const setups = {
    cover: () => {
      flight = createFlight(0);
      Object.assign(flight, {
        x: -95, y: 425, z: -2545, heading: 0.65, pitch: 0.03, bank: -0.16,
        speed: 104, throttle: 0.78, fuel: 86, score: 2450, elapsed: 38,
      });
      view = 'chase'; golden = false;
    },
    cockpit: () => {
      flight = createFlight(0);
      Object.assign(flight, {
        x: 500, y: 470, z: -1900, heading: 1.02, pitch: 0.02, bank: 0.10,
        speed: 98, throttle: 0.71, fuel: 78, score: 3610, elapsed: 64, ringIndex: 1,
      });
      view = 'cockpit'; golden = false;
    },
    runway: () => {
      flight = createFlight(2);
      Object.assign(flight, {
        x: -945, y: 185, z: -3380, heading: 0.30, pitch: -0.05, bank: -0.06,
        speed: 61, throttle: 0.34, fuel: 57, score: 4180, elapsed: 121,
        ringIndex: 3, gearDown: true,
      });
      view = 'chase'; golden = false;
    },
    tour: () => {
      flight = createFlight(1);
      Object.assign(flight, {
        x: 2320, y: 485, z: 1220, heading: 1.18, pitch: 0.01, bank: -0.14,
        speed: 96, throttle: 0.66, fuel: 69, score: 5320, elapsed: 148, ringIndex: 3,
      });
      view = 'chase'; golden = true;
    },
  };
  (setups[name] || setups.cover)();
  flight.messageTimer = 0;
  screen = 'flying';
}
if (shot) applyShot(shot);

const input = new FlightInput(canvas, {
  onKey(code) {
    audio.ensureStarted();
    if (screen === 'menu') {
      if (code === 'Digit1') startMission(0);
      if (code === 'Digit2') startMission(1);
      if (code === 'Digit3') startMission(2);
      if (code === 'Enter' || code === 'Space') startMission(0);
      return;
    }
    if (code === 'KeyC') view = view === 'chase' ? 'cockpit' : 'chase';
    if (code === 'KeyG' && flight.state === 'flying') {
      flight.gearDown = !flight.gearDown;
      flight.message = flight.gearDown ? 'GEAR DOWN — three greens' : 'GEAR UP — clean wing';
      flight.messageTimer = 2;
    }
    if (code === 'KeyP' || code === 'Escape') paused = !paused;
    if (code === 'KeyM') {
      flight.message = audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON';
      flight.messageTimer = 1.6;
    }
    if (code === 'KeyR' && flight.state !== 'flying') startMission(flight.missionIndex);
    if (code === 'Enter' && flight.state !== 'flying') startMission((flight.missionIndex + 1) % 3);
    if (code === 'Digit1') startMission(0);
    if (code === 'Digit2') startMission(1);
    if (code === 'Digit3') startMission(2);
  },
  onPointer(x, y) {
    audio.ensureStarted();
    if (screen === 'menu') {
      const hit = menuButtons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
      if (hit) startMission(hit.index);
    } else if (flight.state !== 'flying') {
      startMission(flight.missionIndex);
    }
  },
  onWheel(delta) {
    if (screen === 'flying' && flight.state === 'flying') {
      flight.throttle = Math.max(0, Math.min(1, flight.throttle + delta));
    }
  },
});

function renderScene(time) {
  const w = window.innerWidth, h = window.innerHeight;
  const camera = makeCamera(flight, view);
  const shakeX = flight.shake > 0 ? Math.sin(time * 47) * flight.shake * 7 : 0;
  const shakeY = flight.shake > 0 ? Math.cos(time * 53) * flight.shake * 5 : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawSky(ctx, w, h, camera.pitch, golden);
  const project = projector(camera, w, h);
  drawSea(ctx, project, camera, w, h, time);
  drawTerrain(ctx, project, camera);
  drawRunway(ctx, project, time);
  drawCityAndForest(ctx, project, camera, buildings, trees);
  drawLighthouse(ctx, project, time);
  drawRings(ctx, project, flight, time);
  drawClouds(ctx, project, clouds, time);
  if (view === 'cockpit') drawCockpit(ctx, w, h, flight, time);
  else drawAircraftChase(ctx, w, h, flight, time);
  ctx.restore();
  return { w, h };
}

function drawMenu(time) {
  // Attract mode: the cover flight, slowly banking over the harbour.
  if (!shot) {
    flight = createFlight(0);
    Object.assign(flight, {
      x: -95 + Math.sin(time * 0.11) * 260, y: 440, z: -2545 + Math.cos(time * 0.09) * 160,
      heading: 0.65 + Math.sin(time * 0.11) * 0.14, bank: Math.sin(time * 0.4) * 0.18,
      speed: 102, throttle: 0.76, score: 0,
    });
    view = 'chase'; golden = false;
  }
  const { w, h } = renderScene(time);
  ctx.fillStyle = 'rgba(4,16,34,0.34)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.font = `900 ${Math.min(84, w * 0.075)}px system-ui, sans-serif`;
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(4,32,64,0.85)';
  ctx.strokeText('AZURA SKIES', w / 2, h * 0.16);
  const titleGrad = ctx.createLinearGradient(0, h * 0.08, 0, h * 0.17);
  titleGrad.addColorStop(0, '#ffffff'); titleGrad.addColorStop(0.55, '#bfe9ff'); titleGrad.addColorStop(1, '#ffd34d');
  ctx.fillStyle = titleGrad;
  ctx.fillText('AZURA SKIES', w / 2, h * 0.16);
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillStyle = '#e0f2fe';
  ctx.strokeStyle = 'rgba(4,32,64,0.8)'; ctx.lineWidth = 5;
  const sub = 'Thread gold rings · tour the island · land runway 36';
  ctx.strokeText(sub, w / 2, h * 0.16 + 38);
  ctx.fillText(sub, w / 2, h * 0.16 + 38);

  menuButtons = [];
  const cardW = Math.min(330, (w - 90) / 3), cardH = 168;
  const totalW = cardW * 3 + 36;
  MISSIONS.forEach((mission, i) => {
    const x = w / 2 - totalW / 2 + i * (cardW + 18);
    const y = h * 0.60;
    menuButtons.push({ x, y, w: cardW, h: cardH, index: i });
    ctx.fillStyle = 'rgba(6,22,42,0.78)';
    roundRect(ctx, x, y, cardW, cardH, 16); ctx.fill();
    ctx.strokeStyle = i === 0 ? '#ffb000' : 'rgba(125,211,252,0.8)';
    ctx.lineWidth = 2.5; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd34d';
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.fillText(mission.name, x + 20, y + 38);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '600 16px system-ui, sans-serif';
    wrapText(ctx, mission.goal, x + 20, y + 68, cardW - 40, 22, 3);
    ctx.fillStyle = '#7dffbe';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.fillText(`PRESS ${i + 1} OR CLICK  ·  ${mission.rings.length} RINGS`, x + 20, y + cardH - 20);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.strokeStyle = 'rgba(4,32,64,0.85)'; ctx.lineWidth = 4;
  const help = 'W/S pitch · A/D bank · SHIFT/CTRL throttle · mouse drag steers · wheel throttle · C cockpit · G gear';
  ctx.strokeText(help, w / 2, h * 0.60 + cardH + 42);
  ctx.fillText(help, w / 2, h * 0.60 + cardH + 42);
}

function drawEndOverlay(w, h) {
  const won = flight.state === 'won';
  ctx.fillStyle = won ? 'rgba(4,40,24,0.45)' : 'rgba(50,6,12,0.48)';
  ctx.fillRect(0, 0, w, h);
  const pw = Math.min(620, w - 60), ph = 300;
  const x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  ctx.fillStyle = 'rgba(6,20,38,0.92)';
  roundRect(ctx, x, y, pw, ph, 20); ctx.fill();
  ctx.strokeStyle = won ? '#22e07a' : '#ff5a5a'; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7dffbe' : '#ff9a9a';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(won ? 'MISSION COMPLETE' : 'FLIGHT OVER', w / 2, y + 66);
  ctx.fillStyle = '#e0f2fe';
  ctx.font = '700 19px system-ui, sans-serif';
  wrapText(ctx, flight.message, x + 50, y + 106, pw - 100, 26, 2);
  ctx.fillStyle = '#ffd34d';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.fillText(`SCORE ${flight.score.toLocaleString('en-US')}`, w / 2, y + 182);
  ctx.fillStyle = '#a5f3fc';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(
    `Rings ${flight.ringIndex}/${flight.mission.rings.length} · Fuel ${Math.round(flight.fuel)}% · Damage ${Math.round(flight.damage)}%`,
    w / 2, y + 218,
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.fillText('R retry · ENTER next mission · 1/2/3 choose', w / 2, y + 262);
}

let previous = performance.now();
let announcedEnd = false;
function frame(now) {
  requestAnimationFrame(frame);
  const time = shot ? 12.5 : now / 1000;
  if (screen === 'menu') {
    drawMenu(time);
    audio.update(flight, false);
    return;
  }
  const dt = Math.min(0.05, (now - previous) / 1000);
  previous = now;
  if (!shot && !paused && flight.state === 'flying') {
    const before = flight.ringIndex;
    stepFlight(flight, input.read(), dt);
    if (flight.ringIndex > before) audio.ringChime();
    if ((flight.stalled || flight.fuel < 15) && now - warnedAt > 1600) {
      audio.warning();
      warnedAt = now;
    }
    if (flight.state === 'won' && !announcedEnd) { audio.fanfare(); announcedEnd = true; }
    if (flight.state === 'lost' && !announcedEnd) { audio.crash(); announcedEnd = true; }
    if (flight.state === 'flying') announcedEnd = false;
    statusEl.textContent = `${flight.mission.name}, ring ${Math.min(flight.ringIndex + 1, flight.mission.rings.length)} of ${flight.mission.rings.length}, score ${flight.score}`;
  }
  const { w, h } = renderScene(time);
  drawHud(ctx, w, h, flight, time, view);
  if (paused) {
    ctx.fillStyle = 'rgba(4,16,34,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', w / 2, h / 2);
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText('P or ESC to resume · 1/2/3 restart a mission', w / 2, h / 2 + 42);
  }
  if (flight.state !== 'flying') drawEndOverlay(w, h);
  audio.update(flight, flight.state === 'flying' && !paused);
}
requestAnimationFrame(frame);

window.__azuraSkies = { get flight() { return flight; }, startMission, applyShot };
