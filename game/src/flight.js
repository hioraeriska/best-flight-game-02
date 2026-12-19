// Flight model and mission rules for Azura Skies. Pure logic, unit-testable in Node.
import { MISSIONS, WORLD, terrainHeight } from './world.js';

export function createFlight(missionIndex = 0) {
  const mission = MISSIONS[missionIndex];
  return {
    missionIndex, mission,
    x: mission.start.x, y: mission.start.y, z: mission.start.z,
    heading: mission.start.heading, pitch: 0.02, bank: 0,
    speed: mission.start.speed, throttle: 0.62,
    fuel: mission.fuel, damage: 0, score: 0,
    ringIndex: 0, elapsed: 0, gearDown: mission.id === 'landing',
    camera: 'chase', state: 'flying', message: mission.goal, messageTimer: 5,
    verticalSpeed: 0, stalled: false, landed: false, shake: 0,
  };
}

export function headingDegrees(flight) {
  return ((flight.heading * 180 / Math.PI) % 360 + 360) % 360;
}

export function altitudeFeet(flight) { return Math.max(0, Math.round(flight.y * 3.281)); }
export function speedKnots(flight) { return Math.round(flight.speed * 1.944); }

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function stepFlight(flight, input, dt) {
  if (flight.state !== 'flying') return flight;
  dt = Math.min(dt, 0.05);
  flight.elapsed += dt;
  flight.messageTimer = Math.max(0, flight.messageTimer - dt);
  flight.shake = Math.max(0, flight.shake - dt * 2.2);

  if (input.throttleUp) flight.throttle = clamp(flight.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) flight.throttle = clamp(flight.throttle - dt * 0.65, 0, 1);
  if (typeof input.throttleSet === 'number') flight.throttle = clamp(input.throttleSet, 0, 1);

  const authority = clamp(flight.speed / 85, 0.35, 1.25);
  const targetBank = clamp((input.roll || 0), -1, 1) * 0.92;
  flight.bank += (targetBank - flight.bank) * Math.min(1, dt * 3.4);
  flight.heading += Math.sin(flight.bank) * dt * 0.62 * authority;

  const targetPitch = clamp((input.pitch || 0), -1, 1) * 0.42;
  flight.pitch += (targetPitch - flight.pitch) * Math.min(1, dt * 2.6);

  const thrust = flight.throttle * 46;
  const drag = 0.0038 * flight.speed * flight.speed + (flight.gearDown ? 2.4 : 0) + (input.brake ? 16 : 0);
  const gravityAlongPath = -Math.sin(flight.pitch) * 22;
  flight.speed = clamp(flight.speed + (thrust - drag + gravityAlongPath) * dt, 18, 178);

  flight.stalled = flight.speed < 46 && flight.y > terrainHeight(flight.x, flight.z) + 35;
  const liftSink = flight.stalled ? -13 : 0;
  flight.verticalSpeed = Math.sin(flight.pitch) * flight.speed * 0.82 + liftSink;
  if (flight.stalled) flight.pitch -= dt * 0.35;

  flight.x += Math.sin(flight.heading) * Math.cos(flight.pitch) * flight.speed * dt;
  flight.z += Math.cos(flight.heading) * Math.cos(flight.pitch) * flight.speed * dt;
  flight.y += flight.verticalSpeed * dt;
  flight.y = Math.min(flight.y, 2400);

  flight.fuel = Math.max(0, flight.fuel - dt * (0.22 + flight.throttle * 0.85));
  if (flight.fuel <= 0) {
    flight.throttle = 0;
    flight.message = 'FUEL EMPTY — glide to the runway or ditch gently';
    flight.messageTimer = 2;
  }

  checkRing(flight);
  checkGround(flight, dt);

  if (flight.elapsed > flight.mission.time && flight.state === 'flying') {
    flight.state = 'lost';
    flight.message = 'TIME EXPIRED — the harbour lights close the course';
  }
  return flight;
}

function checkRing(flight) {
  const ring = flight.mission.rings[flight.ringIndex];
  if (!ring) return;
  const d = Math.hypot(flight.x - ring[0], flight.y - ring[1], flight.z - ring[2]);
  if (d < 150) {
    flight.ringIndex += 1;
    const centreBonus = Math.max(0, Math.round(420 - d * 2.4));
    flight.score += 1000 + centreBonus;
    flight.fuel = Math.min(100, flight.fuel + 4);
    if (flight.ringIndex >= flight.mission.rings.length) {
      if (flight.mission.id === 'landing') {
        flight.message = 'ALL RINGS CLEAR — gear down, flare over runway 36';
        flight.messageTimer = 6;
      } else {
        finishMission(flight, true, 'COURSE COMPLETE — Azura salutes your flying');
      }
    } else {
      flight.message = `RING ${flight.ringIndex}/${flight.mission.rings.length}  +${1000 + centreBonus}`;
      flight.messageTimer = 2.6;
    }
  }
}

function checkGround(flight, dt) {
  const ground = Math.max(0, terrainHeight(flight.x, flight.z));
  const clearance = flight.y - ground;
  if (clearance > 7) return;

  const r = WORLD.runway;
  const dx = flight.x - r.x, dz = flight.z - r.z;
  const along = dx * Math.sin(r.heading) + dz * Math.cos(r.heading);
  const side = dx * Math.cos(r.heading) - dz * Math.sin(r.heading);
  const onRunway = Math.abs(along) < r.length / 2 && Math.abs(side) < r.width / 2 + 12;
  const headingError = Math.abs(((flight.heading - r.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  const gentle = flight.verticalSpeed > -9 && Math.abs(flight.bank) < 0.28;

  if (onRunway && flight.gearDown && gentle && headingError < 0.45 && flight.speed < 112) {
    flight.y = r.elevation + 7;
    flight.pitch *= 0.6; flight.bank *= 0.6;
    flight.verticalSpeed = 0;
    flight.speed = Math.max(0, flight.speed - dt * 26);
    flight.landed = true;
    if (flight.mission.id === 'landing' && flight.ringIndex >= flight.mission.rings.length) {
      if (flight.speed < 18) {
        flight.score += 2500 + Math.round(flight.fuel * 18);
        finishMission(flight, true, 'TOUCHDOWN — smooth landing on runway 36');
      } else {
        flight.message = 'TOUCHDOWN — brake to a stop to finish';
        flight.messageTimer = 2;
      }
    } else if (flight.speed < 12) {
      flight.message = 'LANDED — refuelled +35. Throttle up to take off again';
      flight.messageTimer = 3;
      flight.fuel = Math.min(100, flight.fuel + 35);
      flight.damage = Math.max(0, flight.damage - 12);
    }
    return;
  }

  const impact = Math.abs(flight.verticalSpeed) + Math.max(0, flight.speed - 70) * 0.35;
  flight.damage += impact * 2.4 + (flight.gearDown ? 0 : 18);
  flight.shake = 1;
  flight.y = ground + 12;
  flight.pitch = Math.abs(flight.pitch) * 0.4;
  flight.speed *= 0.55;
  if (flight.damage >= 100 || impact > 34) {
    flight.damage = Math.min(100, flight.damage);
    flight.state = 'lost';
    flight.message = onRunway && !flight.gearDown
      ? 'BELLY LANDING — gear was up. Press G next approach'
      : 'CRASHED — terrain wins this round';
  } else {
    flight.message = `HARD CONTACT — damage ${Math.round(flight.damage)}%`;
    flight.messageTimer = 2.6;
  }
}

function finishMission(flight, won, message) {
  flight.state = won ? 'won' : 'lost';
  flight.message = message;
  if (won) {
    flight.score += Math.max(0, Math.round((flight.mission.time - flight.elapsed) * 6));
    flight.score += Math.round(flight.fuel * 12) + Math.max(0, 100 - Math.round(flight.damage)) * 8;
  }
}

export function nextRingDistance(flight) {
  const ring = flight.mission.rings[flight.ringIndex];
  if (!ring) return null;
  return Math.hypot(flight.x - ring[0], flight.y - ring[1], flight.z - ring[2]);
}

export function ringBearingDegrees(flight) {
  const ring = flight.mission.rings[flight.ringIndex];
  if (!ring) return headingDegrees(flight);
  const bearing = Math.atan2(ring[0] - flight.x, ring[2] - flight.z) * 180 / Math.PI;
  return ((bearing % 360) + 360) % 360;
}
