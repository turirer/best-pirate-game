// Keyboard and mouse input. Held keys give the rudder; one-shot presses (sails, guns,
// dock, pause, restart, mute, confirm) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice. Mouse
// clicks are queued in canvas coordinates for the screens' buttons.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SAIL_UP = 4;
export const ACTION_SAIL_DOWN = 8;
export const ACTION_FIRE_PORT = 16;
export const ACTION_FIRE_STARBOARD = 32;
export const ACTION_INTERACT = 64;
export const ACTION_RESTART = 128;
export const ACTION_MUTE = 256;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const ONESHOT = new Map([
  ['Enter', ACTION_CONFIRM],
  ['Space', ACTION_CONFIRM],
  ['KeyP', ACTION_PAUSE],
  ['Escape', ACTION_PAUSE],
  ['KeyW', ACTION_SAIL_UP],
  ['ArrowUp', ACTION_SAIL_UP],
  ['KeyS', ACTION_SAIL_DOWN],
  ['ArrowDown', ACTION_SAIL_DOWN],
  ['KeyQ', ACTION_FIRE_PORT],
  ['KeyE', ACTION_FIRE_STARBOARD],
  ['KeyF', ACTION_INTERACT],
  ['KeyR', ACTION_RESTART],
  ['KeyM', ACTION_MUTE],
]);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let actions = 0;
  const clicks = [];
  const mouse = { x: 0, y: 0 };

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (ONESHOT.has(event.code)) {
      if (!event.repeat) actions |= ONESHOT.get(event.code);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
  });

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }
  canvas.addEventListener('pointermove', (event) => {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
    clicks.push(p);
    actions |= ACTION_CONFIRM;
  });

  return {
    /** -1 for port rudder, 1 for starboard, 0 for neither or both. */
    rudder() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Clicks since the last call, in canvas coordinates. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    mouse() {
      return mouse;
    },
  };
}
