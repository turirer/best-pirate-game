// The screenshot scenes behind ?shot=battle|port|storm|title. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot, so the frame is what a real moment of the game looks like and the same
// seed always gives the same frame.
import { GUN, STEP } from './settings.js';
import { EVENT_FIRE, makeShip, wrapAngle } from './world.js';

function sailToward(state, tx, ty) {
  const p = state.player;
  const want = Math.atan2(ty - p.y, tx - p.x);
  const diff = wrapAngle(want - p.heading);
  return Math.max(-1, Math.min(1, diff * 1.8));
}

function idleControls(rudder) {
  return { rudder, sailUp: false, sailDown: false, firePort: false, fireStarboard: false, interact: false };
}

function dressPlayer(state) {
  const p = state.player;
  p.gold = 340;
  p.fame = 120;
  p.crew = 9;
  p.cannons = 4;
  p.cargo.rum = 6;
  p.cargo.spice = 4;
  p.cargo.timber = 3;
}

/** A broadside duel off Tortuga Verde: balls in the air, smoke rolling, HUD up. */
function stageBattle(world) {
  const state = world.state;
  world.reset();
  dressPlayer(state);
  const p = state.player;
  p.x = 2950;
  p.y = 1750;
  p.heading = 0;
  p.sail = 2;
  p.speed = 120;
  state.wind.from = Math.PI;
  state.wind.targetFrom = Math.PI;
  state.wind.strength = 0.9;
  state.ships.length = 0;
  const navy = makeShip('navy', 2930, 1985, 0);
  navy.sail = 2;
  navy.speed = 118;
  navy.state = 'chase';
  navy.prey = p;
  state.ships.push(navy);
  const merchant = makeShip('merchant', 3450, 2080, Math.PI * 0.9);
  merchant.sail = 2;
  merchant.speed = 70;
  merchant.tx = 900;
  merchant.ty = 1100;
  state.ships.push(merchant);
  const pirate = makeShip('pirate', 2500, 1450, 0.6);
  pirate.sail = 2;
  pirate.speed = 90;
  pirate.tx = 4300;
  pirate.ty = 2900;
  state.ships.push(pirate);
  let fired = false;
  let afterFire = -1;
  for (let i = 0; i < 60 * 6; i += 1) {
    const controls = idleControls(sailToward(state, 6000, 1750));
    const d = Math.hypot(navy.x - p.x, navy.y - p.y);
    const rel = wrapAngle(Math.atan2(navy.y - p.y, navy.x - p.x) - p.heading);
    if (!fired && d < GUN.range * 0.95 && Math.abs(Math.abs(rel) - Math.PI / 2) < GUN.arc) {
      if (rel > 0) controls.fireStarboard = true;
      else controls.firePort = true;
    }
    const events = world.step(STEP, controls);
    if (events & EVENT_FIRE) {
      fired = true;
      if (afterFire < 0) afterFire = 0;
    }
    if (afterFire >= 0) {
      afterFire += 1;
      if (afterFire >= 13) break; // freeze with the balls mid-flight
    }
  }
  return { screen: 'play', best: 0, note: '' };
}

/** Docked at Port Mercy with a hold to trade and a hull to mend. */
function stagePort(world) {
  const state = world.state;
  world.reset();
  dressPlayer(state);
  const p = state.player;
  p.gold = 260;
  p.hull = 72;
  p.cargo.rum = 8;
  p.cargo.timber = 5;
  p.cargo.spice = 2;
  state.docked = state.islands[0];
  return { screen: 'port', best: 0, note: 'Bought 5 Rum for 60 gold.' };
}

/** Running before a storm cell, rain slanting, a pirate astern. */
function stageStorm(world) {
  const state = world.state;
  world.reset();
  dressPlayer(state);
  const p = state.player;
  p.x = 4600;
  p.y = 2400;
  p.heading = -0.7;
  p.sail = 2;
  p.speed = 130;
  state.wind.from = 2.4;
  state.wind.targetFrom = 2.4;
  state.wind.strength = 1;
  state.storm.x = p.x + 120;
  state.storm.y = p.y - 60;
  state.storm.vx = 0;
  state.storm.vy = 0;
  state.ships.length = 0;
  const pirate = makeShip('pirate', 4280, 2620, -0.7);
  pirate.sail = 2;
  pirate.speed = 120;
  pirate.state = 'chase';
  pirate.prey = p;
  state.ships.push(pirate);
  for (let i = 0; i < 60 * 3; i += 1) {
    world.step(STEP, idleControls(sailToward(state, 5600, 1500)));
  }
  return { screen: 'play', best: 0, note: '' };
}

/** The title over a live sea. */
function stageTitle(world) {
  const state = world.state;
  world.reset();
  const p = state.player;
  p.sail = 2;
  for (let i = 0; i < 60 * 4; i += 1) {
    world.step(STEP, idleControls(sailToward(state, 3300, 1300)));
  }
  return { screen: 'title', best: 850, note: '' };
}

/**
 * Set `world` to the named scene (battle, port, storm or title; any other name is
 * battle) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  if (name === 'port') return stagePort(world);
  if (name === 'storm') return stageStorm(world);
  if (name === 'title') return stageTitle(world);
  return stageBattle(world);
}
