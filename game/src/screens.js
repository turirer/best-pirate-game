// Full-screen overlays: the title, the port (trade and shipyard), pause and the
// sinking. Each draw returns the buttons it painted so the loop can answer clicks;
// keyboard shortcuts for the same actions live in main.js.
import { FONT, FONT_SMALL, GOODS, PALETTE, UPGRADES, VIEW } from './settings.js';

function dim(ctx, alpha) {
  ctx.fillStyle = `rgba(6, 14, 20, ${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(18, 30, 40, 0.94)';
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
}

function button(ctx, buttons, id, x, y, w, h, label, enabled = true) {
  ctx.fillStyle = enabled ? '#274b5e' : 'rgba(40,50,58,0.6)';
  ctx.strokeStyle = enabled ? PALETTE.panelEdge : 'rgba(160,150,130,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = enabled ? PALETTE.ink : PALETTE.inkDim;
  ctx.font = `600 13px ${FONT_SMALL}`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 4.5);
  ctx.textAlign = 'left';
  if (enabled) buttons.push({ id, x, y, w, h });
}

export function drawTitle(ctx, best) {
  const buttons = [];
  dim(ctx, 0.45);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `700 64px ${FONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 10;
  ctx.fillText('GALE & GUNPOWDER', VIEW.width / 2, 170);
  ctx.shadowBlur = 0;
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `italic 20px ${FONT}`;
  ctx.fillText('Sail the Widow\'s Gale. Trade, plunder, and mind the wind.', VIEW.width / 2, 206);
  ctx.font = `15px ${FONT_SMALL}`;
  ctx.fillStyle = PALETTE.inkDim;
  const lines = [
    'A / D or ← / → — rudder        W / S — make or shorten sail',
    'Q — port broadside        E — starboard broadside',
    'F — dock at a port ⚓ / dig for treasure        P — pause        R — restart        M — mute',
    'Wind matters: head-to-wind you crawl, on the beam you fly.',
    'Buy low, sell high. A full hold is a slow ship. More crew, faster guns.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 268 + i * 26));
  if (best > 0) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(`Best fame: ${best}`, VIEW.width / 2, 430);
  }
  button(ctx, buttons, 'sail', VIEW.width / 2 - 110, 470, 220, 48, '⚓  SET SAIL');
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `13px ${FONT_SMALL}`;
  ctx.fillText('or press Enter', VIEW.width / 2, 545);
  ctx.textAlign = 'left';
  return buttons;
}

export function drawPort(ctx, state, world, note) {
  const buttons = [];
  const isle = state.docked;
  const p = state.player;
  dim(ctx, 0.55);
  const px = 150;
  const py = 56;
  const pw = VIEW.width - 300;
  const ph = VIEW.height - 112;
  panel(ctx, px, py, pw, ph);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(`⚓ ${isle.name}`, px + 28, py + 44);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `15px ${FONT_SMALL}`;
  ctx.fillText(`Gold ${p.gold}   ·   Hold ${world.cargoTotal()}/${p.cargoCap}   ·   Hull ${Math.ceil(p.hull)}/${p.maxHull}   ·   Crew ${p.crew}`, px + 28, py + 70);

  // Market table.
  const prices = world.portPrices(isle);
  ctx.font = `600 13px ${FONT_SMALL}`;
  ctx.fillStyle = PALETTE.inkDim;
  ctx.fillText('GOODS', px + 28, py + 102);
  ctx.fillText('BUY', px + 180, py + 102);
  ctx.fillText('SELL', px + 240, py + 102);
  ctx.fillText('HOLD', px + 300, py + 102);
  GOODS.forEach((good, i) => {
    const y = py + 110 + i * 42;
    const pr = prices[good.id];
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText(good.name, px + 28, y + 19);
    ctx.font = `14px ${FONT_SMALL}`;
    ctx.fillStyle = PALETTE.inkDim;
    ctx.fillText(`${pr.buy}g`, px + 180, y + 19);
    ctx.fillText(`${pr.sell}g`, px + 240, y + 19);
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(`${p.cargo[good.id]}`, px + 300, y + 19);
    button(ctx, buttons, `buy:${good.id}:1`, px + 350, y, 58, 28, 'Buy 1', p.gold >= pr.buy && world.cargoTotal() < p.cargoCap);
    button(ctx, buttons, `buy:${good.id}:5`, px + 414, y, 58, 28, 'Buy 5', p.gold >= pr.buy * 5 && world.cargoTotal() + 5 <= p.cargoCap);
    button(ctx, buttons, `sell:${good.id}:1`, px + 478, y, 58, 28, 'Sell 1', p.cargo[good.id] >= 1);
    button(ctx, buttons, `sell:${good.id}:5`, px + 542, y, 58, 28, 'Sell 5', p.cargo[good.id] >= 5);
  });

  // Shipyard.
  const sy = py + 110 + GOODS.length * 42 + 16;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText('SHIPYARD', px + 28, sy);
  const missing = Math.ceil(p.maxHull - p.hull);
  const rows = [
    ['repair', `Repair hull (${missing} pts)`, `${missing * UPGRADES.repairPerPoint}g`, missing > 0 && p.gold > 0],
    ['crew', `Hire crew (${p.crew}/${UPGRADES.crewMax})`, `${UPGRADES.crewPrice}g`, p.crew < UPGRADES.crewMax && p.gold >= UPGRADES.crewPrice],
    ['cannon', `Cannons (${p.cannons}/side, max ${UPGRADES.cannonMax})`, `${UPGRADES.cannonPrice}g`, p.cannons < UPGRADES.cannonMax && p.gold >= UPGRADES.cannonPrice],
    ['sails', `Sails (tier ${p.sailTier}/2)`, p.sailTier < 2 ? `${UPGRADES.sailPrices[p.sailTier + 1]}g` : '—', p.sailTier < 2 && p.gold >= UPGRADES.sailPrices[p.sailTier + 1]],
    ['hull', `Hull plating (tier ${p.hullTier}/2)`, p.hullTier < 2 ? `${UPGRADES.hullPrices[p.hullTier + 1]}g` : '—', p.hullTier < 2 && p.gold >= UPGRADES.hullPrices[p.hullTier + 1]],
  ];
  rows.forEach(([id, label, price, enabled], i) => {
    const y = sy + 12 + i * 34;
    ctx.fillStyle = PALETTE.ink;
    ctx.font = `14px ${FONT_SMALL}`;
    ctx.fillText(label, px + 28, y + 17);
    button(ctx, buttons, `up:${id}`, px + 330, y, 120, 26, price, enabled);
  });

  if (note) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `italic 15px ${FONT}`;
    ctx.fillText(note, px + 28, py + ph - 30);
  }
  button(ctx, buttons, 'leave', px + pw - 196, py + ph - 58, 170, 38, '⛵ SET SAIL (F)');
  return buttons;
}

export function drawPaused(ctx) {
  const buttons = [];
  dim(ctx, 0.55);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `700 44px ${FONT}`;
  ctx.fillText('Becalmed', VIEW.width / 2, 250);
  ctx.font = `15px ${FONT_SMALL}`;
  ctx.fillStyle = PALETTE.inkDim;
  ctx.fillText('A/D rudder · W/S sails · Q/E broadsides · F dock & dig · M mute', VIEW.width / 2, 300);
  button(ctx, buttons, 'resume', VIEW.width / 2 - 100, 340, 200, 44, 'RESUME (P)');
  button(ctx, buttons, 'restart', VIEW.width / 2 - 100, 398, 200, 44, 'RESTART (R)');
  ctx.textAlign = 'left';
  return buttons;
}

export function drawOver(ctx, state, best) {
  const buttons = [];
  const p = state.player;
  dim(ctx, 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.danger;
  ctx.font = `700 46px ${FONT}`;
  ctx.fillText('THE WIDOW\'S GALE HAS GONE DOWN', VIEW.width / 2, 230);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `19px ${FONT}`;
  ctx.fillText(`Fame ${p.fame}   ·   Ships sunk ${state.sunk}   ·   Gold aboard ${p.gold}`, VIEW.width / 2, 285);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(`Best fame: ${best}`, VIEW.width / 2, 320);
  button(ctx, buttons, 'again', VIEW.width / 2 - 110, 370, 220, 48, '⚓  SAIL AGAIN');
  ctx.fillStyle = PALETTE.inkDim;
  ctx.font = `13px ${FONT_SMALL}`;
  ctx.fillText('or press Enter', VIEW.width / 2, 445);
  ctx.textAlign = 'left';
  return buttons;
}
