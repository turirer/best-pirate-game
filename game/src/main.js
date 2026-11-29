// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the art, HUD and screens
// paint what is there. The game moves between five screens: title, play, port, paused
// and game over.
//
// ?seed=N fixes the sea. ?shot=battle|port|storm|title (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP, VIEW, WORLD } from './settings.js';
import { createRandom } from './rng.js';
import {
  EVENT_DOCK, EVENT_ENEMY_FIRE, EVENT_FIRE, EVENT_HIT_PLAYER, EVENT_LOOT,
  EVENT_OVER, EVENT_SUNK, EVENT_TREASURE, createWorld, wrapAngle,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_FIRE_PORT, ACTION_FIRE_STARBOARD, ACTION_INTERACT,
  ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SAIL_DOWN, ACTION_SAIL_UP,
  createInput,
} from './input.js';
import { createArt } from './art.js';
import { createHud } from './hud.js';
import { drawOver, drawPaused, drawPort, drawTitle } from './screens.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
const world = createWorld(createRandom(seed));
const art = createArt(ctx);
const hud = createHud(ctx);
const audio = createAudio();
const state = world.state;

let screen = 'title';
let best = readBest();
let portNote = '';
let buttons = [];
let shake = 0;
let time = 0;
let ambientTimer = 6;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best fame then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

function camera() {
  const p = state.player;
  const lookX = Math.cos(p.heading) * p.speed * 0.35;
  const lookY = Math.sin(p.heading) * p.speed * 0.35;
  return {
    x: Math.max(0, Math.min(WORLD.width - VIEW.width, p.x + lookX - VIEW.width / 2)) + (shake > 0 ? (Math.random() - 0.5) * shake : 0),
    y: Math.max(0, Math.min(WORLD.height - VIEW.height, p.y + lookY - VIEW.height / 2)) + (shake > 0 ? (Math.random() - 0.5) * shake : 0),
  };
}

function currentPrompt() {
  if (screen !== 'play') return '';
  const p = state.player;
  const port = world.nearestPort();
  if (port) return p.speed < 45 ? `F — Dock at ${port.name}` : `Slow down to dock at ${port.name}`;
  if (state.treasure && !state.treasure.found) {
    const d = Math.hypot(p.x - state.treasure.x, p.y - state.treasure.y);
    if (d < 240) return 'F — Dig here!';
    return `Treasure on ${state.treasure.isle} — see the chart`;
  }
  return '';
}

function drawFrame() {
  art.draw(state, camera(), time, { arcs: screen === 'play' || screen === 'paused' });
  if (screen === 'play' || screen === 'paused') hud.draw(state, world, currentPrompt());
  buttons = [];
  if (screen === 'title') buttons = drawTitle(ctx, best);
  else if (screen === 'port') buttons = drawPort(ctx, state, world, portNote);
  else if (screen === 'paused') buttons = drawPaused(ctx);
  else if (screen === 'over') buttons = drawOver(ctx, state, best);
}

function startGame() {
  world.reset();
  screen = 'play';
  portNote = '';
  announce('Sailing. Mind the wind.');
}

function endGame() {
  screen = 'over';
  if (state.player.fame > best) {
    best = state.player.fame;
    saveBest(best);
  }
  announce(`Sunk. Fame ${state.player.fame}. Best ${best}.`);
}

function handleButton(id) {
  audio.unlock();
  if (id === 'sail' || id === 'again' || id === 'restart') { startGame(); return; }
  if (id === 'resume') { screen = 'play'; return; }
  if (id === 'leave') { state.docked = null; screen = 'play'; announce('Under way.'); return; }
  if (screen !== 'port' || !state.docked) return;
  const [kind, a, b] = id.split(':');
  if (kind === 'buy' || kind === 'sell') {
    const result = world.trade(state.docked, a, Number.parseInt(b, 10), kind === 'buy');
    portNote = result.message;
    if (result.ok) audio.coin();
  } else if (kind === 'up') {
    const result = world.upgrade(a);
    portNote = result.message;
    if (result.ok) audio.upgrade();
  }
}

function handleClicks(clicks) {
  for (const click of clicks) {
    for (const btn of buttons) {
      if (click.x >= btn.x && click.x <= btn.x + btn.w && click.y >= btn.y && click.y <= btn.y + btn.h) {
        handleButton(btn.id);
        break;
      }
    }
  }
}

function titleControls() {
  // The title backdrop sails herself toward Tortuga Verde and back.
  const p = state.player;
  const target = Math.floor(time / 14) % 2 === 0 ? [3300, 1300] : [1400, 2700];
  const want = Math.atan2(target[1] - p.y, target[0] - p.x);
  const diff = wrapAngle(want - p.heading);
  return {
    rudder: Math.max(-1, Math.min(1, diff * 1.5)),
    sailUp: p.sail < 2, sailDown: false, firePort: false, fireStarboard: false, interact: false,
  };
}

function runShot(name) {
  const scene = stageShot(name, world);
  screen = scene.screen;
  best = scene.best;
  portNote = scene.note;
  let painted = 0;
  function paint() {
    time += STEP;
    drawFrame();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let pendingActions = 0;
  let last = performance.now();

  function stepOnce(actions) {
    if (screen === 'title') {
      world.step(STEP, titleControls());
      if (state.over) world.reset();
      return;
    }
    const controls = {
      rudder: input.rudder(),
      sailUp: Boolean(actions & ACTION_SAIL_UP),
      sailDown: Boolean(actions & ACTION_SAIL_DOWN),
      firePort: Boolean(actions & ACTION_FIRE_PORT),
      fireStarboard: Boolean(actions & ACTION_FIRE_STARBOARD),
      interact: Boolean(actions & ACTION_INTERACT),
    };
    const events = world.step(STEP, controls);
    if (events & EVENT_FIRE) { audio.cannon(); shake = Math.max(shake, 3); }
    if (events & EVENT_ENEMY_FIRE) {
      let nearest = 2000;
      for (const ship of state.ships) {
        nearest = Math.min(nearest, Math.hypot(ship.x - state.player.x, ship.y - state.player.y));
      }
      audio.enemyCannon(nearest);
    }
    if (events & EVENT_HIT_PLAYER) {
      audio.hit();
      shake = Math.max(shake, 7);
      announce(`Hit! Hull ${Math.ceil(Math.max(0, state.player.hull))}.`);
    }
    if (events & EVENT_SUNK) audio.sunk();
    if (events & EVENT_LOOT) audio.coin();
    if (events & EVENT_TREASURE) audio.dig();
    if (events & EVENT_DOCK) {
      audio.dock();
      screen = 'port';
      portNote = '';
      announce(`Docked at ${state.docked.name}.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Muted.' : 'Sound on.');
    }
    if (screen === 'title') {
      if (actions & ACTION_CONFIRM) startGame();
    } else if (screen === 'play') {
      if (actions & ACTION_PAUSE) { screen = 'paused'; announce('Paused.'); }
      else if (actions & ACTION_RESTART) startGame();
    } else if (screen === 'port') {
      if (actions & (ACTION_INTERACT | ACTION_PAUSE)) {
        state.docked = null;
        screen = 'play';
        announce('Under way.');
      }
    } else if (screen === 'paused') {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) { screen = 'play'; announce('Sailing.'); }
      else if (actions & ACTION_RESTART) startGame();
    } else if (screen === 'over') {
      if (actions & ACTION_CONFIRM) startGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    time += dt;
    shake = Math.max(0, shake - dt * 26);
    const actions = input.takeActions();
    if (actions) audio.unlock();
    // One-shot presses (fire, dock, dig) must reach a simulation step even when
    // this frame is too short to run one, so they accumulate until a step eats
    // them. Steps only run if the screen was already sailing at frame start:
    // the F that leaves a port must not dock again in the same frame.
    const wasSailing = screen === 'title' || screen === 'play';
    handleActions(actions);
    handleClicks(input.takeClicks());
    pendingActions |= actions;
    if (wasSailing && (screen === 'title' || screen === 'play')) {
      accumulator += dt;
      let first = true;
      while (accumulator >= STEP && (screen === 'title' || screen === 'play')) {
        stepOnce(first ? pendingActions : 0);
        if (first) pendingActions = 0;
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      pendingActions = 0;
    }
    // Ambient creaks and gulls while sailing.
    ambientTimer -= dt;
    if (ambientTimer <= 0) {
      ambientTimer = 5 + Math.random() * 9;
      if (screen === 'play') {
        if (Math.random() < 0.5) audio.creak();
        else audio.gull();
      }
    }
    audio.tick(dt, screen === 'play');
    drawFrame();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      announce('Paused.');
    }
  });

  announce('Gale and Gunpowder. Press Enter or click Set Sail.');
  requestAnimationFrame(frame);
}

// A small read-only window for the screenshot driver and play checks.
window.__gale = {
  world,
  state() {
    const p = state.player;
    return {
      screen,
      x: Math.round(p.x), y: Math.round(p.y),
      speed: Math.round(p.speed), hull: Math.round(p.hull),
      gold: p.gold, fame: p.fame, cargo: world.cargoTotal(),
      ships: state.ships.length,
      balls: state.balls.filter((b) => b.active).length,
      docked: state.docked ? state.docked.name : null,
      over: state.over,
    };
  },
};

if (shot) runShot(shot);
else runGame();
