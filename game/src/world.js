// The sea and everything on it: ships under sail, wind, cannon fire, islands and their
// ports, trade, treasure, storms and reefs. No drawing and no browser in here: step()
// advances one fixed step from the caller's controls and returns what happened as bit
// flags, so the caller can react (sound, screens) without the world knowing about them.
// All randomness comes from the injected generator, so a seed always gives the same sea.
import { FAME, GOODS, GUN, ISLANDS, POOLS, SAILS, SHIP, START, UPGRADES, WORLD } from './settings.js';
import { intRange, pick, range } from './rng.js';

export const EVENT_FIRE = 1;
export const EVENT_HIT_PLAYER = 2;
export const EVENT_SUNK = 4;
export const EVENT_LOOT = 8;
export const EVENT_DOCK = 16;
export const EVENT_TREASURE = 32;
export const EVENT_OVER = 64;
export const EVENT_ENEMY_FIRE = 128;

const TAU = Math.PI * 2;
const PORT_RADIUS = 90;
const SHIP_TARGET = 6;

/** Wrap an angle to [-PI, PI]. */
export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/**
 * How much of her speed a ship keeps on this heading: head to wind she barely moves,
 * on a beam reach she flies, running before it she is nearly as fast.
 * windFrom is the direction the wind blows FROM, in radians.
 */
export function windFactor(heading, windFrom) {
  const cos = Math.cos(heading - windFrom);
  return 0.15 + 0.85 * Math.sqrt((1 - cos) / 2);
}

export function makeShip(kind, x, y, heading) {
  const spec = SHIP[kind];
  return {
    kind, x, y, heading, speed: 0, sail: 2,
    hull: spec.hull, maxHull: spec.hull, cannons: spec.cannons,
    reloadL: 0, reloadR: 0, crew: kind === 'merchant' ? 5 : 8,
    state: 'sail', tx: x, ty: y, think: 0, bobPhase: 0,
    sinking: 0, active: true, fireFlashL: 0, fireFlashR: 0, hitFlash: 0, prey: null,
  };
}

export function createWorld(random) {
  const islands = ISLANDS.map((isle) => ({
    ...isle,
    prices: null,
    palms: [],
  }));
  for (const isle of islands) {
    const count = intRange(random, 5, 11);
    for (let i = 0; i < count; i += 1) {
      const a = random() * TAU;
      const d = random() * isle.r * 0.55;
      isle.palms.push({ x: isle.x + Math.cos(a) * d, y: isle.y + Math.sin(a) * d, s: range(random, 0.7, 1.3) });
    }
    if (isle.port) {
      isle.prices = {};
      for (const good of GOODS) {
        const factor = range(random, 0.6, 1.7);
        isle.prices[good.id] = { factor, drift: 1 };
      }
    }
  }

  const reefs = [];
  for (let i = 0; i < 26; i += 1) {
    const x = range(random, 300, WORLD.width - 300);
    const y = range(random, 300, WORLD.height - 300);
    if (islands.some((isle) => dist2(x, y, isle.x, isle.y) < (isle.r + 220) ** 2)) continue;
    reefs.push({ x, y, r: range(random, 40, 90), seed: random() * TAU });
  }

  const player = {
    kind: 'player', x: 900, y: 1450, heading: -Math.PI / 2, speed: 0, sail: 1,
    hull: SHIP.player.hull, maxHull: SHIP.player.hull, cannons: SHIP.player.cannons,
    reloadL: 0, reloadR: 0, crew: START.crew, gold: START.gold,
    cargo: {}, cargoCap: START.cargoCap, sailTier: 0, hullTier: 0,
    fame: 0, wanted: 0, bobPhase: 0, sinking: 0, active: true,
    fireFlashL: 0, fireFlashR: 0, hitFlash: 0, prey: null,
  };
  for (const good of GOODS) player.cargo[good.id] = 0;

  const ships = [];
  const balls = [];
  for (let i = 0; i < POOLS.balls; i += 1) balls.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, from: null });
  const particles = [];
  for (let i = 0; i < POOLS.particles; i += 1) particles.push({ active: false, kind: 'smoke', x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 4 });
  const loot = [];
  for (let i = 0; i < POOLS.loot; i += 1) loot.push({ active: false, x: 0, y: 0, gold: 0, good: null, qty: 0, bob: 0 });

  const state = {
    player, ships, balls, particles, loot, islands, reefs,
    wind: { from: range(random, 0, TAU), strength: 0.7, targetFrom: 0, timer: 20 },
    storm: { x: WORLD.width * 0.7, y: WORLD.height * 0.3, r: 520, vx: -6, vy: 3 },
    treasure: null,
    docked: null,
    messages: [],
    elapsed: 0,
    over: false,
    sunk: 0,
    spawnTimer: 2,
    priceTimer: 15,
    wantedTimer: 30,
  };
  state.wind.targetFrom = state.wind.from;

  function say(text, seconds = 4) {
    state.messages.push({ text, until: state.elapsed + seconds });
    if (state.messages.length > 3) state.messages.shift();
  }

  function puff(kind, x, y, vx, vy, life, size) {
    for (const p of particles) {
      if (p.active) continue;
      p.active = true; p.kind = kind; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.life = life; p.maxLife = life; p.size = size;
      return;
    }
  }

  function cargoTotal() {
    let total = 0;
    for (const good of GOODS) total += player.cargo[good.id];
    return total;
  }

  function reloadTime(ship) {
    const crewFactor = ship.kind === 'player' ? Math.max(0.55, 1.25 - ship.crew * 0.035) : 1;
    return GUN.reload * crewFactor;
  }

  function targetSpeed(ship) {
    const spec = SHIP[ship.kind];
    let speed = spec.speed * SAILS[ship.sail] * windFactor(ship.heading, state.wind.from) * (0.55 + 0.45 * state.wind.strength);
    if (ship.kind === 'player') {
      speed *= 1 + 0.12 * ship.sailTier;
      speed *= 1 - 0.25 * (cargoTotal() / ship.cargoCap);
    }
    if (ship.hull < ship.maxHull * 0.35) speed *= 0.75;
    return speed;
  }

  function sailShip(ship, dt, rudder) {
    const spec = SHIP[ship.kind];
    const target = targetSpeed(ship);
    const accel = target > ship.speed ? 26 : 40;
    ship.speed += Math.max(-accel * dt, Math.min(accel * dt, target - ship.speed));
    const turn = spec.turn * (0.35 + 0.65 * Math.min(1, ship.speed / spec.speed)) * (ship.sail > 0 ? 1 : 0.4);
    ship.heading = wrapAngle(ship.heading + rudder * turn * dt);
    // The swell pushes gently inside the storm cell, never enough to take the helm away.
    let pushX = 0;
    let pushY = 0;
    const dStorm = Math.sqrt(dist2(ship.x, ship.y, state.storm.x, state.storm.y));
    if (dStorm < state.storm.r) {
      const swirl = (1 - dStorm / state.storm.r) * 14;
      pushX = Math.cos(state.wind.from + Math.PI / 2) * swirl;
      pushY = Math.sin(state.wind.from + Math.PI / 2) * swirl;
    }
    ship.x += (Math.cos(ship.heading) * ship.speed + pushX) * dt;
    ship.y += (Math.sin(ship.heading) * ship.speed + pushY) * dt;
    ship.bobPhase += dt * (1.1 + ship.speed * 0.008);
    // Wake foam.
    if (ship.speed > 30 && random() < 0.5) {
      puff('wake', ship.x - Math.cos(ship.heading) * spec.radius, ship.y - Math.sin(ship.heading) * spec.radius,
        range(random, -6, 6), range(random, -6, 6), range(random, 0.8, 1.6), range(random, 3, 7));
    }
    // World edge: the chart ends.
    const margin = 60;
    ship.x = Math.max(margin, Math.min(WORLD.width - margin, ship.x));
    ship.y = Math.max(margin, Math.min(WORLD.height - margin, ship.y));
    // Islands and reefs push back.
    for (const isle of islands) {
      const d2 = dist2(ship.x, ship.y, isle.x, isle.y);
      const min = isle.r * 0.92 + spec.radius * 0.6;
      if (d2 < min * min && d2 > 0.01) {
        const d = Math.sqrt(d2);
        ship.x = isle.x + ((ship.x - isle.x) / d) * min;
        ship.y = isle.y + ((ship.y - isle.y) / d) * min;
        ship.speed *= 0.55;
      }
    }
    for (const reef of reefs) {
      const d2 = dist2(ship.x, ship.y, reef.x, reef.y);
      const min = reef.r * 0.7 + spec.radius * 0.5;
      if (d2 < min * min && d2 > 0.01) {
        const d = Math.sqrt(d2);
        ship.x = reef.x + ((ship.x - reef.x) / d) * min;
        ship.y = reef.y + ((ship.y - reef.y) / d) * min;
        if (ship.speed > 55) {
          ship.hull -= 3;
          ship.hitFlash = 0.25;
          if (ship.kind === 'player') say('Reef! The hull scrapes rock.');
        }
        ship.speed *= 0.4;
      }
    }
  }

  function fireBroadside(ship, side) {
    // side: -1 port (left), +1 starboard (right), relative to heading.
    const ready = side < 0 ? ship.reloadL <= 0 : ship.reloadR <= 0;
    if (!ready || ship.sinking > 0) return false;
    if (side < 0) { ship.reloadL = reloadTime(ship); ship.fireFlashL = 0.18; }
    else { ship.reloadR = reloadTime(ship); ship.fireFlashR = 0.18; }
    const dir = ship.heading + side * (Math.PI / 2);
    const spec = SHIP[ship.kind];
    for (let i = 0; i < ship.cannons; i += 1) {
      for (const ball of balls) {
        if (ball.active) continue;
        const along = (i - (ship.cannons - 1) / 2) * 9;
        const spread = (random() - 0.5) * 2 * GUN.spread;
        const a = dir + spread;
        ball.active = true;
        ball.x = ship.x + Math.cos(ship.heading) * along + Math.cos(dir) * spec.radius * 0.7;
        ball.y = ship.y + Math.sin(ship.heading) * along + Math.sin(dir) * spec.radius * 0.7;
        ball.vx = Math.cos(a) * GUN.ballSpeed + Math.cos(ship.heading) * ship.speed * 0.45;
        ball.vy = Math.sin(a) * GUN.ballSpeed + Math.sin(ship.heading) * ship.speed * 0.45;
        ball.life = GUN.range / GUN.ballSpeed;
        ball.from = ship;
        break;
      }
    }
    // Powder smoke rolls off the side.
    for (let i = 0; i < 7; i += 1) {
      puff('smoke', ship.x + Math.cos(dir) * spec.radius, ship.y + Math.sin(dir) * spec.radius,
        Math.cos(dir) * range(random, 12, 30) + range(random, -8, 8),
        Math.sin(dir) * range(random, 12, 30) + range(random, -8, 8),
        range(random, 0.9, 1.8), range(random, 6, 13));
    }
    return true;
  }

  function dropLoot(ship) {
    for (const item of loot) {
      if (item.active) continue;
      item.active = true;
      item.x = ship.x + range(random, -30, 30);
      item.y = ship.y + range(random, -30, 30);
      item.gold = intRange(random, 20, ship.kind === 'merchant' ? 90 : 60);
      item.good = ship.kind === 'merchant' ? pick(random, GOODS).id : null;
      item.qty = item.good ? intRange(random, 3, 9) : 0;
      item.bob = random() * TAU;
      return;
    }
  }

  function sinkShip(ship) {
    ship.sinking = 3.2;
    ship.speed = 0;
    dropLoot(ship);
    dropLoot(ship);
    if (ship.kind !== 'player') {
      state.sunk += 1;
      player.fame += FAME[ship.kind] ?? 10;
      if (ship.kind === 'merchant' || ship.kind === 'navy') player.wanted = Math.min(5, player.wanted + 1);
      if (!state.treasure && ship.kind !== 'merchant' && random() < 0.45) {
        const spots = islands.filter((isle) => !isle.port);
        const isle = pick(random, spots);
        const a = random() * TAU;
        state.treasure = {
          x: isle.x + Math.cos(a) * isle.r * 0.8,
          y: isle.y + Math.sin(a) * isle.r * 0.8,
          isle: isle.name,
          gold: intRange(random, 150, 420),
          found: false,
        };
        say(`A treasure map! X marks ${isle.name}.`, 6);
      } else {
        say(ship.kind === 'navy' ? 'Navy cutter sunk!' : ship.kind === 'pirate' ? 'Rival pirate sunk!' : 'Merchantman sunk.');
      }
    }
    for (let i = 0; i < 16; i += 1) {
      puff('debris', ship.x + range(random, -24, 24), ship.y + range(random, -24, 24),
        range(random, -20, 20), range(random, -20, 20), range(random, 1, 2.4), range(random, 3, 8));
    }
  }

  function spawnShip() {
    const edge = intRange(random, 0, 3);
    let x = 200;
    let y = 200;
    if (edge === 0) { x = range(random, 200, WORLD.width - 200); y = 160; }
    else if (edge === 1) { x = range(random, 200, WORLD.width - 200); y = WORLD.height - 160; }
    else if (edge === 2) { x = 160; y = range(random, 200, WORLD.height - 200); }
    else { x = WORLD.width - 160; y = range(random, 200, WORLD.height - 200); }
    if (dist2(x, y, player.x, player.y) < 900 * 900) return;
    const roll = random();
    let kind = 'merchant';
    if (roll < 0.3 + player.wanted * 0.06) kind = 'navy';
    else if (roll < 0.62) kind = 'pirate';
    const ship = makeShip(kind, x, y, random() * TAU);
    ship.bobPhase = random() * TAU;
    const port = pick(random, islands.filter((isle) => isle.port));
    ship.tx = port.x;
    ship.ty = port.y;
    ships.push(ship);
  }

  /** Steer an AI ship toward (tx, ty), bending around land. Returns rudder -1..1. */
  function steerToward(ship, tx, ty) {
    let want = Math.atan2(ty - ship.y, tx - ship.x);
    // Bend away from islands and reefs dead ahead.
    for (const isle of islands) {
      const d = Math.sqrt(dist2(ship.x, ship.y, isle.x, isle.y));
      if (d < isle.r + 190) {
        const away = Math.atan2(ship.y - isle.y, ship.x - isle.x);
        want = away + (wrapAngle(want - away) > 0 ? 0.9 : -0.9);
      }
    }
    for (const reef of reefs) {
      const d = Math.sqrt(dist2(ship.x, ship.y, reef.x, reef.y));
      if (d < reef.r + 130) {
        const away = Math.atan2(ship.y - reef.y, ship.x - reef.x);
        want = away + (wrapAngle(want - away) > 0 ? 1 : -1);
      }
    }
    const diff = wrapAngle(want - ship.heading);
    return Math.max(-1, Math.min(1, diff * 1.6));
  }

  function aiStep(ship, dt) {
    ship.think -= dt;
    const dPlayer = Math.sqrt(dist2(ship.x, ship.y, player.x, player.y));
    let rudder = 0;
    let fired = false;
    if (ship.think <= 0) {
      ship.think = 0.4;
      if (ship.kind === 'merchant') {
        const threat = ships.some((s) => s.kind === 'pirate' && s.active && dist2(ship.x, ship.y, s.x, s.y) < 520 * 520)
          || (player.wanted > 0 && dPlayer < 480);
        ship.state = threat ? 'flee' : 'sail';
        if (ship.state === 'sail' && dist2(ship.x, ship.y, ship.tx, ship.ty) < 260 * 260) {
          const port = pick(random, islands.filter((isle) => isle.port));
          ship.tx = port.x;
          ship.ty = port.y;
        }
      } else if (ship.kind === 'pirate') {
        let prey = null;
        let best = 900 * 900;
        for (const s of ships) {
          if (s.kind !== 'merchant' || !s.active) continue;
          const d = dist2(ship.x, ship.y, s.x, s.y);
          if (d < best) { best = d; prey = s; }
        }
        if (prey) { ship.state = 'chase'; ship.prey = prey; }
        else if (dPlayer < 700) { ship.state = 'chase'; ship.prey = player; }
        else ship.state = 'sail';
      } else if (ship.kind === 'navy') {
        if ((player.wanted > 0 || player.fame > 250) && dPlayer < 1400) { ship.state = 'chase'; ship.prey = player; }
        else {
          ship.state = 'sail';
          if (dist2(ship.x, ship.y, ship.tx, ship.ty) < 300 * 300) {
            ship.tx = range(random, 400, WORLD.width - 400);
            ship.ty = range(random, 400, WORLD.height - 400);
          }
        }
      }
    }
    if (ship.state === 'flee') {
      rudder = steerToward(ship, ship.x + (ship.x - player.x), ship.y + (ship.y - player.y));
      ship.sail = 2;
    } else if (ship.state === 'chase' && ship.prey && ship.prey.active) {
      const prey = ship.prey;
      // Aim for a point ahead of the prey so the broadside bears.
      const px = prey.x + Math.cos(prey.heading) * prey.speed * 1.2;
      const py = prey.y + Math.sin(prey.heading) * prey.speed * 1.2;
      rudder = steerToward(ship, px, py);
      ship.sail = 2;
      const d = Math.sqrt(dist2(ship.x, ship.y, prey.x, prey.y));
      if (d < GUN.range * 0.92) {
        const bearing = Math.atan2(prey.y - ship.y, prey.x - ship.x);
        const rel = wrapAngle(bearing - ship.heading);
        if (Math.abs(Math.abs(rel) - Math.PI / 2) < GUN.arc) {
          fired = fireBroadside(ship, rel > 0 ? 1 : -1);
        }
      }
    } else {
      rudder = steerToward(ship, ship.tx, ship.ty);
      ship.sail = ship.kind === 'merchant' ? 1 : 2;
    }
    sailShip(ship, dt, rudder);
    return fired;
  }

  function reset() {
    player.x = 900;
    player.y = 1450;
    player.heading = -Math.PI / 2;
    player.speed = 0;
    player.sail = 1;
    player.hull = SHIP.player.hull;
    player.maxHull = SHIP.player.hull;
    player.cannons = SHIP.player.cannons;
    player.crew = START.crew;
    player.gold = START.gold;
    player.sailTier = 0;
    player.hullTier = 0;
    player.fame = 0;
    player.wanted = 0;
    player.sinking = 0;
    player.active = true;
    player.reloadL = 0;
    player.reloadR = 0;
    for (const good of GOODS) player.cargo[good.id] = 0;
    ships.length = 0;
    for (const ball of balls) ball.active = false;
    for (const p of particles) p.active = false;
    for (const item of loot) item.active = false;
    state.treasure = null;
    state.docked = null;
    state.messages = [];
    state.elapsed = 0;
    state.over = false;
    state.sunk = 0;
    state.spawnTimer = 1;
    for (let i = 0; i < 4; i += 1) spawnShip();
  }

  function step(dt, controls) {
    let events = 0;
    if (state.over) return events;
    state.elapsed += dt;

    // Wind veers slowly; strength breathes.
    state.wind.timer -= dt;
    if (state.wind.timer <= 0) {
      state.wind.timer = range(random, 18, 40);
      state.wind.targetFrom = wrapAngle(state.wind.from + range(random, -1.1, 1.1));
      state.wind.strength = range(random, 0.45, 1);
    }
    state.wind.from = wrapAngle(state.wind.from + wrapAngle(state.wind.targetFrom - state.wind.from) * Math.min(1, dt * 0.08));

    // The storm cell drifts and wraps around the chart.
    state.storm.x += state.storm.vx * dt;
    state.storm.y += state.storm.vy * dt;
    if (state.storm.x < -600) state.storm.x = WORLD.width + 500;
    if (state.storm.y > WORLD.height + 600) state.storm.y = -500;

    // Prices drift.
    state.priceTimer -= dt;
    if (state.priceTimer <= 0) {
      state.priceTimer = 20;
      for (const isle of islands) {
        if (!isle.port) continue;
        for (const good of GOODS) {
          const p = isle.prices[good.id];
          p.drift = Math.max(0.55, Math.min(1.9, p.drift * range(random, 0.94, 1.06)));
        }
      }
    }

    // Wanted cools off.
    state.wantedTimer -= dt;
    if (state.wantedTimer <= 0) {
      state.wantedTimer = 30;
      if (player.wanted > 0) player.wanted -= 1;
    }

    // Player controls.
    if (controls.sailUp) player.sail = Math.min(2, player.sail + 1);
    if (controls.sailDown) player.sail = Math.max(0, player.sail - 1);
    sailShip(player, dt, controls.rudder);
    if (controls.firePort && fireBroadside(player, -1)) events |= EVENT_FIRE;
    if (controls.fireStarboard && fireBroadside(player, 1)) events |= EVENT_FIRE;
    if (controls.interact) {
      const port = nearestPort();
      if (port && player.speed < 45) {
        state.docked = port;
        events |= EVENT_DOCK;
      } else if (state.treasure && !state.treasure.found
        && dist2(player.x, player.y, state.treasure.x, state.treasure.y) < 240 * 240) {
        state.treasure.found = true;
        player.gold += state.treasure.gold;
        player.fame += FAME.treasure;
        say(`Treasure! ${state.treasure.gold} gold dug up on ${state.treasure.isle}.`, 6);
        state.treasure = null;
        events |= EVENT_TREASURE;
      }
    }

    // AI ships.
    for (let i = ships.length - 1; i >= 0; i -= 1) {
      const ship = ships[i];
      if (ship.sinking > 0) {
        ship.sinking -= dt;
        if (random() < 0.4) puff('splash', ship.x + range(random, -20, 20), ship.y + range(random, -20, 20), 0, 0, 0.7, range(random, 5, 10));
        if (ship.sinking <= 0) ships.splice(i, 1);
        continue;
      }
      if (aiStep(ship, dt)) events |= EVENT_ENEMY_FIRE;
    }

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      state.spawnTimer = 4;
      if (ships.filter((s) => s.sinking <= 0).length < SHIP_TARGET) spawnShip();
    }

    // Cannonballs.
    for (const ball of balls) {
      if (!ball.active) continue;
      ball.life -= dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      if (ball.life <= 0) {
        ball.active = false;
        puff('splash', ball.x, ball.y, 0, 0, 0.6, range(random, 4, 8));
        continue;
      }
      let hit = false;
      const targets = ball.from === player ? ships : [player, ...ships];
      for (const ship of targets) {
        if (ship === ball.from || ship.sinking > 0 || !ship.active) continue;
        const spec = SHIP[ship.kind];
        if (dist2(ball.x, ball.y, ship.x, ship.y) < (spec.radius * 0.85) ** 2) {
          ship.hull -= GUN.damage * range(random, 0.7, 1.3);
          ship.hitFlash = 0.3;
          hit = true;
          for (let i = 0; i < 5; i += 1) {
            puff('spark', ball.x, ball.y, range(random, -40, 40), range(random, -40, 40), range(random, 0.3, 0.7), range(random, 2, 5));
          }
          if (ship === player) events |= EVENT_HIT_PLAYER;
          if (ship.hull <= 0 && ship.sinking <= 0) {
            sinkShip(ship);
            events |= EVENT_SUNK;
            if (ship === player) {
              state.over = true;
              events |= EVENT_OVER;
            }
          }
          break;
        }
      }
      if (!hit) {
        for (const isle of islands) {
          if (dist2(ball.x, ball.y, isle.x, isle.y) < (isle.r * 0.9) ** 2) {
            hit = true;
            puff('debris', ball.x, ball.y, range(random, -15, 15), range(random, -15, 15), 0.8, 5);
            break;
          }
        }
      }
      if (hit) ball.active = false;
    }

    // Reloads and flashes.
    for (const ship of [player, ...ships]) {
      ship.reloadL = Math.max(0, ship.reloadL - dt);
      ship.reloadR = Math.max(0, ship.reloadR - dt);
      ship.fireFlashL = Math.max(0, ship.fireFlashL - dt);
      ship.fireFlashR = Math.max(0, ship.fireFlashR - dt);
      ship.hitFlash = Math.max(0, ship.hitFlash - dt);
    }

    // Loot pickup.
    for (const item of loot) {
      if (!item.active) continue;
      item.bob += dt * 2;
      if (dist2(player.x, player.y, item.x, item.y) < 46 * 46) {
        item.active = false;
        player.gold += item.gold;
        let note = `+${item.gold} gold`;
        if (item.good && cargoTotal() < player.cargoCap) {
          const take = Math.min(item.qty, player.cargoCap - cargoTotal());
          player.cargo[item.good] += take;
          note += `, +${take} ${GOODS.find((g) => g.id === item.good).name}`;
        }
        say(`Salvaged: ${note}.`);
        events |= EVENT_LOOT;
      }
    }

    // Particles.
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'smoke') { p.vx *= 0.98; p.vy *= 0.98; p.size += dt * 6; }
    }

    // Messages expire.
    state.messages = state.messages.filter((m) => m.until > state.elapsed);
    return events;
  }

  function nearestPort() {
    for (const isle of islands) {
      if (!isle.port) continue;
      if (dist2(player.x, player.y, isle.x, isle.y) < (isle.r + PORT_RADIUS) ** 2) return isle;
    }
    return null;
  }

  /** Buy/sell prices at a port right now. */
  function portPrices(isle) {
    const out = {};
    for (const good of GOODS) {
      const p = isle.prices[good.id];
      const mid = good.base * p.factor * p.drift;
      out[good.id] = { buy: Math.max(1, Math.round(mid * 1.12)), sell: Math.max(1, Math.round(mid * 0.88)) };
    }
    return out;
  }

  function trade(isle, goodId, qty, buying) {
    const prices = portPrices(isle)[goodId];
    if (buying) {
      const cost = prices.buy * qty;
      if (player.gold < cost) return { ok: false, message: 'Not enough gold.' };
      if (cargoTotal() + qty > player.cargoCap) return { ok: false, message: 'The hold is full.' };
      player.gold -= cost;
      player.cargo[goodId] += qty;
      return { ok: true, message: `Bought ${qty} for ${cost} gold.` };
    }
    if (player.cargo[goodId] < qty) return { ok: false, message: 'Not enough in the hold.' };
    const gain = prices.sell * qty;
    player.gold += gain;
    player.cargo[goodId] -= qty;
    player.fame += Math.round(gain * 0.02);
    return { ok: true, message: `Sold ${qty} for ${gain} gold.` };
  }

  function upgrade(kind) {
    if (kind === 'repair') {
      const missing = Math.ceil(player.maxHull - player.hull);
      if (missing <= 0) return { ok: false, message: 'The hull is sound already.' };
      const cost = Math.min(player.gold, missing * UPGRADES.repairPerPoint);
      if (cost <= 0) return { ok: false, message: 'Not enough gold.' };
      player.gold -= cost;
      player.hull += cost / UPGRADES.repairPerPoint;
      return { ok: true, message: `Repaired for ${cost} gold.` };
    }
    if (kind === 'crew') {
      if (player.crew >= UPGRADES.crewMax) return { ok: false, message: 'The crew is full.' };
      if (player.gold < UPGRADES.crewPrice) return { ok: false, message: 'Not enough gold.' };
      player.gold -= UPGRADES.crewPrice;
      player.crew += 1;
      return { ok: true, message: 'A hand signs on. Reloads quicken.' };
    }
    if (kind === 'cannon') {
      if (player.cannons >= UPGRADES.cannonMax) return { ok: false, message: 'No room for more guns.' };
      if (player.gold < UPGRADES.cannonPrice) return { ok: false, message: 'Not enough gold.' };
      player.gold -= UPGRADES.cannonPrice;
      player.cannons += 1;
      return { ok: true, message: 'Another gun per side.' };
    }
    if (kind === 'sails') {
      const next = player.sailTier + 1;
      if (next >= UPGRADES.sailPrices.length) return { ok: false, message: 'The finest canvas already.' };
      const price = UPGRADES.sailPrices[next];
      if (player.gold < price) return { ok: false, message: 'Not enough gold.' };
      player.gold -= price;
      player.sailTier = next;
      return { ok: true, message: 'New sails bent on. She flies.' };
    }
    if (kind === 'hull') {
      const next = player.hullTier + 1;
      if (next >= UPGRADES.hullPrices.length) return { ok: false, message: 'Oak and iron, already.' };
      const price = UPGRADES.hullPrices[next];
      if (player.gold < price) return { ok: false, message: 'Not enough gold.' };
      player.gold -= price;
      player.hullTier = next;
      player.maxHull = SHIP.player.hull + UPGRADES.hullBonus[next];
      player.hull += UPGRADES.hullBonus[next] - UPGRADES.hullBonus[next - 1];
      return { ok: true, message: 'Hull replanked and braced.' };
    }
    return { ok: false, message: '' };
  }

  reset();
  return { state, reset, step, nearestPort, portPrices, trade, upgrade, cargoTotal };
}
